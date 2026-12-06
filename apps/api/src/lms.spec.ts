import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { JwtService } from '@nestjs/jwt';
import { LocalPrismaStore } from './prisma/local-store';
import { AuthService } from './auth/auth.service';
import { SearchService } from './search/search.service';
import { EnrollmentsService } from './enrollments/enrollments.module';
import { ProgressService } from './progress/progress.module';
import { QuizzesService } from './quizzes/quizzes.module';
import { AnalyticsService } from './analytics/analytics.module';

describe('LMS API Core Unit Tests', () => {
  let dbPath: string;
  let store: any;
  let auth: AuthService;
  let search: SearchService;
  let enrollments: EnrollmentsService;
  let progress: ProgressService;
  let quizzes: QuizzesService;
  let analytics: AnalyticsService;

  beforeEach(() => {
    process.env.USE_LOCAL_DB = 'true';
    dbPath = path.join(os.tmpdir(), `lms-test-${Date.now()}-${Math.random()}.json`);
    store = new LocalPrismaStore(dbPath);
    const jwt = new JwtService({ secret: 'test-secret' });
    auth = new AuthService(store, jwt);
    search = new SearchService(store);
    enrollments = new EnrollmentsService(store);
    progress = new ProgressService(store, enrollments);
    quizzes = new QuizzesService(store, enrollments);
    analytics = new AnalyticsService(store);
  });

  afterEach(() => {
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  });

  it('registers a user and logs in with a signed JWT', async () => {
    const reg = await auth.register({
      email: 'newlearner@lms.dev',
      password: 'Password123!',
      name: 'New Learner',
    });
    expect(reg.token).toBeTruthy();
    expect(reg.user.role).toBe('STUDENT');

    const login = await auth.login('newlearner@lms.dev', 'Password123!');
    expect(login.user.email).toBe('newlearner@lms.dev');
  });

  it('filters courses by query, level, and skill in SearchService', async () => {
    const hits = await search.searchCourses({ q: 'FastAPI', level: 'INTERMEDIATE', skill: 'FastAPI' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].id).toBe('c_fastapi_reco');
  });

  it('marks lesson complete at >= 90% view and issues certificate after passing quiz', async () => {
    const userId = 'u_student_1';
    const courseId = 'c_postgres_sql'; // 1 lesson (90s) + 1 quiz (q_postgres_sql)

    await enrollments.enroll(userId, courseId);

    // Below 90% (50s / 90s) -> not completed
    const p1 = await progress.recordProgress(userId, {
      courseId,
      lessonId: 'l_pg_1',
      secondsWatched: 50,
    });
    expect(p1.progress.completed).toBe(false);
    expect(p1.courseCompleted).toBe(false);

    // >= 90% (81s / 90s) -> lesson completed, still needs quiz
    const p2 = await progress.recordProgress(userId, {
      courseId,
      lessonId: 'l_pg_1',
      secondsWatched: 81,
    });
    expect(p2.progress.completed).toBe(true);
    expect(p2.courseCompleted).toBe(false);

    // Submit failing quiz first
    const failRes = await quizzes.submit(userId, 'q_postgres_sql', [0]);
    expect(failRes.passed).toBe(false);
    expect(failRes.courseCompleted).toBe(false);

    // Submit passing quiz -> course completes and certificate is issued
    const passRes = await quizzes.submit(userId, 'q_postgres_sql', [1]);
    expect(passRes.passed).toBe(true);
    expect(passRes.scorePct).toBe(100);
    expect(passRes.courseCompleted).toBe(true);
    expect(passRes.certificate).toBeTruthy();
    expect(passRes.certificate.code).toMatch(/^CERT-/);
  });

  it('computes funnel analytics metrics', async () => {
    const overview = await analytics.getOverview();
    expect(overview.totals.courses).toBeGreaterThanOrEqual(8);
    expect(overview.metrics).toHaveProperty('enrollConversionPct');
    expect(overview.metrics).toHaveProperty('quizPassRatePct');
  });
});
