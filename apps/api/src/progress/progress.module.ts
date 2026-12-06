import { Body, Controller, Injectable, Module, NotFoundException, Post, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { EnrollmentsModule, EnrollmentsService } from '../enrollments/enrollments.module';
import { JwtGuard } from '../auth/auth.guards';

export class UpdateProgressDto {
  @IsString()
  courseId: string;

  @IsString()
  lessonId: string;

  @IsInt()
  @Min(0)
  secondsWatched: number;

  @IsOptional()
  @IsBoolean()
  forceComplete?: boolean;
}

@Injectable()
export class ProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentsService,
  ) {}

  async recordProgress(userId: string, dto: UpdateProgressDto) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: dto.lessonId } });
    if (!lesson) throw new NotFoundException('Lesson not found');

    let enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: dto.courseId } },
    });
    if (!enrollment) {
      enrollment = await this.enrollments.enroll(userId, dto.courseId);
    }

    const threshold = Math.max(1, Math.floor(lesson.durationS * 0.9));
    const existingList = await this.prisma.progress.findMany({
      where: { enrollmentId: enrollment.id },
    });
    const prev = existingList.find((p: any) => p.lessonId === dto.lessonId);
    const maxSeconds = Math.max(prev?.secondsWatched || 0, dto.secondsWatched);
    const completed = Boolean(prev?.completed || dto.forceComplete || maxSeconds >= threshold);

    const progress = await this.prisma.progress.upsert({
      where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId: dto.lessonId } },
      update: { secondsWatched: maxSeconds, completed },
      create: {
        enrollmentId: enrollment.id,
        lessonId: dto.lessonId,
        secondsWatched: maxSeconds,
        completed,
      },
    });

    if (completed && !prev?.completed) {
      await this.prisma.interaction.create({
        data: {
          userId,
          courseId: dto.courseId,
          event: 'finish_lesson',
          meta: { lessonId: dto.lessonId },
        },
      });
    }

    const completionCheck = await this.enrollments.checkAndCompleteEnrollment(userId, dto.courseId);
    return {
      progress,
      courseCompleted: completionCheck?.completed || false,
      certificate: completionCheck?.certificate || null,
    };
  }
}

@Controller('progress')
@UseGuards(JwtGuard)
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  @Post()
  update(@Req() req: any, @Body() dto: UpdateProgressDto) {
    return this.progress.recordProgress(req.user.sub, dto);
  }
}

@Module({
  imports: [EnrollmentsModule],
  controllers: [ProgressController],
  providers: [ProgressService],
  exports: [ProgressService],
})
export class ProgressModule {}
