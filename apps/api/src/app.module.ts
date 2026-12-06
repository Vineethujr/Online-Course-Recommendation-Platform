import { Controller, Get, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './infra/redis.module';
import { AuthModule } from './auth/auth.module';
import { SearchModule } from './search/search.module';
import { CoursesModule } from './courses/courses.module';
import { LessonsModule } from './lessons/lessons.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { ProgressModule } from './progress/progress.module';
import { QuizzesModule } from './quizzes/quizzes.module';
import { RatingsModule } from './ratings/ratings.module';
import { WishlistsModule } from './wishlists/wishlists.module';
import { InteractionsModule } from './interactions/interactions.module';
import { RecoModule } from './reco/reco.module';
import { AnalyticsModule } from './analytics/analytics.module';

@Controller()
class HealthController {
  @Get('health')
  health() {
    return { ok: true, service: 'lms-api' };
  }
}

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    AuthModule,
    SearchModule,
    CoursesModule,
    LessonsModule,
    EnrollmentsModule,
    ProgressModule,
    QuizzesModule,
    RatingsModule,
    WishlistsModule,
    InteractionsModule,
    RecoModule,
    AnalyticsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
