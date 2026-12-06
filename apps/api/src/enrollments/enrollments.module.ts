import { Body, Controller, Get, Injectable, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import { IsString } from 'class-validator';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { JwtGuard } from '../auth/auth.guards';

export class EnrollDto {
  @IsString()
  courseId: string;
}

@Injectable()
export class EnrollmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async enroll(userId: string, courseId: string) {
    const enrollment = await this.prisma.enrollment.upsert({
      where: { userId_courseId: { userId, courseId } },
      update: {},
      create: { userId, courseId, status: 'ACTIVE' },
    });

    await this.prisma.interaction.create({
      data: { userId, courseId, event: 'enroll', meta: null },
    });

    return enrollment;
  }

  async myEnrollments(userId: string) {
    const list = await this.prisma.enrollment.findMany({
      where: { userId },
      include: {
        progress: true,
        course: { include: { skills: true, lessons: true } },
      },
    });
    return list.map((e: any) => ({
      ...e,
      course: e.course
        ? {
            ...e.course,
            skills: (e.course.skills || []).map((s: any) => (typeof s === 'string' ? s : s.name)),
          }
        : null,
    }));
  }

  async getStatus(userId: string, courseId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      include: { progress: true },
    });
    const certificate = await this.prisma.certificate.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    return { enrollment, certificate };
  }

  async checkAndCompleteEnrollment(userId: string, courseId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      include: { progress: true },
    });
    if (!enrollment) return null;

    const lessons = await this.prisma.lesson.findMany({ where: { courseId } });
    const completedLessonIds = new Set(
      (enrollment.progress || []).filter((p: any) => p.completed).map((p: any) => p.lessonId),
    );
    const allLessonsDone =
      lessons.length > 0 && lessons.every((l: any) => completedLessonIds.has(l.id));

    if (!allLessonsDone) {
      return { enrollment, completed: false, certificate: null };
    }

    const quizzes = await this.prisma.quiz.findMany({ where: { courseId } });
    let allQuizzesPassed = true;
    if (quizzes.length > 0) {
      const attempts = await this.prisma.quizAttempt.findMany({ where: { userId } });
      const passedQuizIds = new Set(attempts.filter((a: any) => a.passed).map((a: any) => a.quizId));
      allQuizzesPassed = quizzes.every((q: any) => passedQuizIds.has(q.id));
    }

    if (!allQuizzesPassed) {
      return { enrollment, completed: false, certificate: null };
    }

    const updated =
      enrollment.status === 'COMPLETED'
        ? enrollment
        : await this.prisma.enrollment.update({
            where: { id: enrollment.id },
            data: { status: 'COMPLETED', completedAt: new Date() },
          });

    const code = `CERT-${courseId.toUpperCase().slice(0, 6)}-${crypto
      .createHash('sha1')
      .update(`${userId}:${courseId}`)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase()}`;

    const certificate = await this.prisma.certificate.upsert({
      where: { userId_courseId: { userId, courseId } },
      update: {},
      create: { userId, courseId, code },
    });

    return { enrollment: updated, completed: true, certificate };
  }

  async myCertificates(userId: string) {
    return this.prisma.certificate.findMany({
      where: { userId },
      include: { course: { include: { skills: true } } },
    });
  }
}

@Controller('enrollments')
@UseGuards(JwtGuard)
export class EnrollmentsController {
  constructor(private readonly enrollments: EnrollmentsService) {}

  @Post()
  enroll(@Req() req: any, @Body() dto: EnrollDto) {
    return this.enrollments.enroll(req.user.sub, dto.courseId);
  }

  @Get('my')
  my(@Req() req: any) {
    return this.enrollments.myEnrollments(req.user.sub);
  }

  @Get('certificates/my')
  certificates(@Req() req: any) {
    return this.enrollments.myCertificates(req.user.sub);
  }

  @Get(':courseId/status')
  status(@Req() req: any, @Param('courseId') courseId: string) {
    return this.enrollments.getStatus(req.user.sub, courseId);
  }
}

@Module({
  controllers: [EnrollmentsController],
  providers: [EnrollmentsService],
  exports: [EnrollmentsService],
})
export class EnrollmentsModule {}
