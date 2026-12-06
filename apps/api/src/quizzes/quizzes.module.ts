import { Body, Controller, Get, Injectable, Module, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { IsArray, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { EnrollmentsModule, EnrollmentsService } from '../enrollments/enrollments.module';
import { JwtGuard, Roles, RolesGuard } from '../auth/auth.guards';

export class CreateQuizDto {
  @IsString()
  courseId: string;

  @IsOptional()
  @IsString()
  lessonId?: string;

  @IsString()
  title: string;

  @IsArray()
  items: { q: string; options: string[]; answerIndex: number }[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  passPct?: number;
}

export class SubmitQuizDto {
  @IsArray()
  @IsInt({ each: true })
  answers: number[];
}

@Injectable()
export class QuizzesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollments: EnrollmentsService,
  ) {}

  findByCourse(courseId: string) {
    return this.prisma.quiz.findMany({ where: { courseId } });
  }

  create(dto: CreateQuizDto) {
    return this.prisma.quiz.create({
      data: {
        courseId: dto.courseId,
        lessonId: dto.lessonId ?? null,
        title: dto.title,
        items: dto.items,
        passPct: dto.passPct ?? 70,
      },
    });
  }

  async submit(userId: string, quizId: string, answers: number[]) {
    const quiz = await this.prisma.quiz.findUnique({ where: { id: quizId } });
    if (!quiz) throw new NotFoundException('Quiz not found');

    const items = (quiz.items || []) as { q: string; options: string[]; answerIndex: number }[];
    let correct = 0;
    items.forEach((item, idx) => {
      if (answers[idx] === item.answerIndex) correct += 1;
    });

    const scorePct = items.length > 0 ? Math.round((correct / items.length) * 100) : 100;
    const passed = scorePct >= (quiz.passPct ?? 70);

    const attempt = await this.prisma.quizAttempt.create({
      data: {
        quizId,
        userId,
        scorePct,
        passed,
      },
    });

    const completion = passed
      ? await this.enrollments.checkAndCompleteEnrollment(userId, quiz.courseId)
      : null;

    return {
      attempt,
      correct,
      total: items.length,
      scorePct,
      passed,
      courseCompleted: completion?.completed || false,
      certificate: completion?.certificate || null,
    };
  }
}

@Controller('quizzes')
export class QuizzesController {
  constructor(private readonly quizzes: QuizzesService) {}

  @Get('course/:courseId')
  findByCourse(@Param('courseId') courseId: string) {
    return this.quizzes.findByCourse(courseId);
  }

  @Post()
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('INSTRUCTOR', 'ADMIN')
  create(@Body() dto: CreateQuizDto) {
    return this.quizzes.create(dto);
  }

  @Post(':id/submit')
  @UseGuards(JwtGuard)
  submit(@Req() req: any, @Param('id') id: string, @Body() dto: SubmitQuizDto) {
    return this.quizzes.submit(req.user.sub, id, dto.answers);
  }
}

@Module({
  imports: [EnrollmentsModule],
  controllers: [QuizzesController],
  providers: [QuizzesService],
  exports: [QuizzesService],
})
export class QuizzesModule {}
