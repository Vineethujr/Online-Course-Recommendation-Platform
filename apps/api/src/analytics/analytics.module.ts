import { Controller, Get, Injectable, Logger, Module, UseGuards } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { RecoModule, RecoService } from '../reco/reco.module';
import { JwtGuard, Roles, RolesGuard } from '../auth/auth.guards';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [
      totalUsers,
      totalCourses,
      totalEnrollments,
      completedEnrollments,
      totalProgress,
      completedProgress,
      totalQuizAttempts,
      passedQuizAttempts,
      interactions,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.course.count(),
      this.prisma.enrollment.count(),
      this.prisma.enrollment.count({ where: { status: 'COMPLETED' } }),
      this.prisma.progress.count(),
      this.prisma.progress.count({ where: { completed: true } }),
      this.prisma.quizAttempt.count(),
      this.prisma.quizAttempt.count({ where: { passed: true } }),
      this.prisma.interaction.findMany(),
    ]);

    const views = interactions.filter((i: any) => i.event === 'view').length;
    const enrollEvents = interactions.filter((i: any) => i.event === 'enroll').length;
    const recoImpressions = interactions.filter((i: any) => i.event === 'reco_impression').length;
    const recoClicks = interactions.filter((i: any) => i.event === 'reco_click').length;

    const pct = (num: number, den: number) => (den > 0 ? Number(((num / den) * 100).toFixed(1)) : 0);

    return {
      totals: {
        users: totalUsers,
        courses: totalCourses,
        enrollments: totalEnrollments,
        completedEnrollments,
        interactions: interactions.length,
      },
      metrics: {
        courseCtrPct: pct(enrollEvents, Math.max(views, enrollEvents)),
        enrollConversionPct: pct(totalEnrollments, Math.max(views, totalEnrollments)),
        lessonCompletionPct: pct(completedProgress, totalProgress),
        quizPassRatePct: pct(passedQuizAttempts, totalQuizAttempts),
        recoCtrPct: pct(recoClicks, recoImpressions),
        courseCompletionRatePct: pct(completedEnrollments, totalEnrollments),
      },
    };
  }
}

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reco: RecoService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async nightlyRecoSync() {
    this.logger.log('Running nightly recommender reload job...');
    await this.reco.syncToReco();
  }

  @Cron(CronExpression.EVERY_WEEK)
  async weeklyDigestStub() {
    const users = await this.prisma.user.findMany();
    this.logger.log(`Weekly email digest stub: prepared digest for ${users.length} users`);
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeStaleEvents() {
    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const res = await this.prisma.interaction.deleteMany({
      where: { ts: { lt: cutoff } },
    });
    this.logger.log(`Purged ${res.count} stale interactions older than 90 days`);
  }
}

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('ADMIN', 'INSTRUCTOR')
  overview() {
    return this.analytics.getOverview();
  }
}

@Module({
  imports: [RecoModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, JobsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
