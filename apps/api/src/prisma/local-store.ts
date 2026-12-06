import * as fs from 'fs';
import * as path from 'path';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';

function cuid() {
  return 'c' + crypto.randomBytes(8).toString('hex');
}

export class LocalPrismaStore {
  private filePath: string;
  private state: any;

  constructor(filePath?: string) {
    this.filePath =
      filePath ||
      process.env.LOCAL_DB_PATH ||
      path.resolve(process.cwd(), '.local-db.json');
    this.loadOrSeed();
  }

  private loadOrSeed() {
    if (fs.existsSync(this.filePath)) {
      this.state = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      return;
    }
    const candidates = [
      path.resolve(process.cwd(), '../../infra/seed/seed-data.json'),
      path.resolve(process.cwd(), 'infra/seed/seed-data.json'),
      path.resolve(__dirname, '../../../../infra/seed/seed-data.json'),
    ];
    const seedPath = candidates.find((p) => fs.existsSync(p));
    const seed = seedPath
      ? JSON.parse(fs.readFileSync(seedPath, 'utf-8'))
      : { users: [], skills: [], courses: [], enrollments: [], ratings: [], interactions: [] };

    const users = (seed.users || []).map((u: any) => ({
      id: u.id,
      email: u.email,
      name: u.name ?? null,
      role: u.role || 'STUDENT',
      password: bcrypt.hashSync(u.passwordPlain || 'Student123!', 8),
      createdAt: new Date().toISOString(),
    }));

    const skills = (seed.skills || []).map((name: string, idx: number) => ({
      id: `sk_${idx + 1}`,
      name,
    }));

    const lessons: any[] = [];
    const quizzes: any[] = [];
    const courseSkills: { courseId: string; skillName: string }[] = [];

    const courses = (seed.courses || []).map((c: any) => {
      for (const s of c.skills || []) {
        courseSkills.push({ courseId: c.id, skillName: s });
      }
      for (const l of c.lessons || []) {
        lessons.push({
          id: l.id,
          courseId: c.id,
          title: l.title,
          videoUrl: l.videoUrl ?? null,
          contentMd: l.contentMd,
          order: l.order,
          durationS: l.durationS,
        });
      }
      if (c.quiz) {
        quizzes.push({
          id: c.quiz.id,
          courseId: c.id,
          lessonId: c.quiz.lessonId ?? null,
          title: c.quiz.title,
          items: c.quiz.items,
          passPct: c.quiz.passPct ?? 70,
        });
      }
      return {
        id: c.id,
        title: c.title,
        subtitle: c.subtitle ?? null,
        desc: c.desc,
        level: c.level || 'BEGINNER',
        tags: c.tags || [],
        thumbUrl: c.thumbUrl ?? null,
        authorId: c.authorId,
        createdAt: new Date().toISOString(),
      };
    });

    const enrollments = (seed.enrollments || []).map((e: any) => ({
      id: e.id || cuid(),
      userId: e.userId,
      courseId: e.courseId,
      status: e.status || 'ACTIVE',
      startedAt: new Date().toISOString(),
      completedAt: e.status === 'COMPLETED' ? new Date().toISOString() : null,
    }));

    const ratings = (seed.ratings || []).map((r: any) => ({
      id: cuid(),
      userId: r.userId,
      courseId: r.courseId,
      stars: r.stars,
      comment: r.comment ?? null,
      createdAt: new Date().toISOString(),
    }));

    const interactions = (seed.interactions || []).map((i: any) => ({
      id: cuid(),
      userId: i.userId,
      courseId: i.courseId,
      event: i.event,
      ts: new Date().toISOString(),
      meta: i.meta ?? null,
    }));

    this.state = {
      users,
      skills,
      courseSkills,
      courses,
      lessons,
      enrollments,
      progress: [],
      ratings,
      interactions,
      wishlists: [],
      quizzes,
      quizAttempts: [],
      certificates: [],
    };
    this.persist();
  }

  private persist() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2));
  }

  private hydrateCourse(course: any, include?: any) {
    if (!course) return null;
    const out: any = { ...course };
    if (!include || include.skills) {
      out.skills = this.state.courseSkills
        .filter((cs: any) => cs.courseId === course.id)
        .map((cs: any) => ({
          id: this.state.skills.find((s: any) => s.name === cs.skillName)?.id || cs.skillName,
          name: cs.skillName,
        }));
    }
    if (include?.lessons) {
      out.lessons = this.state.lessons
        .filter((l: any) => l.courseId === course.id)
        .sort((a: any, b: any) => a.order - b.order);
    }
    if (include?.ratings) {
      out.ratings = this.state.ratings
        .filter((r: any) => r.courseId === course.id)
        .map((r: any) => ({
          ...r,
          user: this.state.users.find((u: any) => u.id === r.userId)
            ? { id: r.userId, name: this.state.users.find((u: any) => u.id === r.userId)?.name }
            : undefined,
        }));
    }
    if (include?.author) {
      const a = this.state.users.find((u: any) => u.id === course.authorId);
      out.author = a ? { id: a.id, name: a.name, email: a.email } : null;
    }
    if (include?.quizzes) {
      out.quizzes = this.state.quizzes.filter((q: any) => q.courseId === course.id);
    }
    return out;
  }

  user = {
    findUnique: async ({ where }: any) => {
      if (where.id) return this.state.users.find((u: any) => u.id === where.id) || null;
      if (where.email) return this.state.users.find((u: any) => u.email === where.email) || null;
      return null;
    },
    findMany: async () => [...this.state.users],
    create: async ({ data }: any) => {
      const u = { id: data.id || cuid(), ...data, createdAt: new Date().toISOString() };
      this.state.users.push(u);
      this.persist();
      return u;
    },
    count: async () => this.state.users.length,
  };

  skill = {
    findMany: async () => [...this.state.skills],
    upsert: async ({ where, create }: any) => {
      let s = this.state.skills.find((x: any) => x.name === where.name);
      if (!s) {
        s = { id: cuid(), name: create.name };
        this.state.skills.push(s);
        this.persist();
      }
      return s;
    },
  };

  course = {
    findMany: async ({ where, include, orderBy }: any = {}) => {
      let list = [...this.state.courses];
      if (where?.id?.in) list = list.filter((c) => where.id.in.includes(c.id));
      if (where?.level) list = list.filter((c) => c.level === where.level);
      if (where?.authorId) list = list.filter((c) => c.authorId === where.authorId);
      if (orderBy?.createdAt === 'desc') {
        list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      }
      return list.map((c) => this.hydrateCourse(c, include));
    },
    findUnique: async ({ where, include }: any) => {
      const c = this.state.courses.find((x: any) => x.id === where.id);
      return this.hydrateCourse(c, include);
    },
    create: async ({ data, include }: any) => {
      const id = data.id || cuid();
      const skillNames: string[] = (data.skills?.connect || []).map((s: any) => s.name);
      for (const name of skillNames) {
        if (!this.state.skills.find((s: any) => s.name === name)) {
          this.state.skills.push({ id: cuid(), name });
        }
        this.state.courseSkills.push({ courseId: id, skillName: name });
      }
      const course = {
        id,
        title: data.title,
        subtitle: data.subtitle ?? null,
        desc: data.desc,
        level: data.level || 'BEGINNER',
        tags: data.tags || [],
        thumbUrl: data.thumbUrl ?? null,
        authorId: data.authorId,
        createdAt: new Date().toISOString(),
      };
      this.state.courses.push(course);
      this.persist();
      return this.hydrateCourse(course, include);
    },
    update: async ({ where, data, include }: any) => {
      const idx = this.state.courses.findIndex((c: any) => c.id === where.id);
      if (idx === -1) throw new Error('Course not found');
      const { skills, ...rest } = data;
      this.state.courses[idx] = { ...this.state.courses[idx], ...rest };
      if (skills?.set) {
        this.state.courseSkills = this.state.courseSkills.filter((cs: any) => cs.courseId !== where.id);
        for (const s of skills.set) {
          if (!this.state.skills.find((x: any) => x.name === s.name)) {
            this.state.skills.push({ id: cuid(), name: s.name });
          }
          this.state.courseSkills.push({ courseId: where.id, skillName: s.name });
        }
      }
      this.persist();
      return this.hydrateCourse(this.state.courses[idx], include);
    },
    count: async () => this.state.courses.length,
  };

  lesson = {
    findMany: async ({ where, orderBy }: any = {}) => {
      let list = [...this.state.lessons];
      if (where?.courseId) list = list.filter((l) => l.courseId === where.courseId);
      if (orderBy?.order === 'asc') list.sort((a, b) => a.order - b.order);
      return list;
    },
    findUnique: async ({ where }: any) =>
      this.state.lessons.find((l: any) => l.id === where.id) || null,
    create: async ({ data }: any) => {
      const l = { id: data.id || cuid(), ...data };
      this.state.lessons.push(l);
      this.persist();
      return l;
    },
  };

  enrollment = {
    findUnique: async ({ where, include }: any) => {
      let e: any = null;
      if (where.id) e = this.state.enrollments.find((x: any) => x.id === where.id);
      if (where.userId_courseId) {
        e = this.state.enrollments.find(
          (x: any) =>
            x.userId === where.userId_courseId.userId &&
            x.courseId === where.userId_courseId.courseId,
        );
      }
      if (!e) return null;
      const out = { ...e };
      if (include?.progress) {
        out.progress = this.state.progress.filter((p: any) => p.enrollmentId === e.id);
      }
      if (include?.course) {
        out.course = this.hydrateCourse(
          this.state.courses.find((c: any) => c.id === e.courseId),
          include.course.include || { skills: true, lessons: true },
        );
      }
      return out;
    },
    findMany: async ({ where, include }: any = {}) => {
      let list = [...this.state.enrollments];
      if (where?.userId) list = list.filter((e) => e.userId === where.userId);
      if (where?.courseId) list = list.filter((e) => e.courseId === where.courseId);
      if (where?.status) list = list.filter((e) => e.status === where.status);
      return list.map((e) => {
        const out = { ...e };
        if (include?.progress) {
          out.progress = this.state.progress.filter((p: any) => p.enrollmentId === e.id);
        }
        if (include?.course) {
          out.course = this.hydrateCourse(
            this.state.courses.find((c: any) => c.id === e.courseId),
            include.course.include || { skills: true, lessons: true },
          );
        }
        return out;
      });
    },
    upsert: async ({ where, create, update }: any) => {
      const idx = this.state.enrollments.findIndex(
        (x: any) =>
          x.userId === where.userId_courseId.userId &&
          x.courseId === where.userId_courseId.courseId,
      );
      if (idx >= 0) {
        this.state.enrollments[idx] = { ...this.state.enrollments[idx], ...update };
        this.persist();
        return this.state.enrollments[idx];
      }
      const created = {
        id: cuid(),
        startedAt: new Date().toISOString(),
        completedAt: null,
        status: 'ACTIVE',
        ...create,
      };
      this.state.enrollments.push(created);
      this.persist();
      return created;
    },
    update: async ({ where, data }: any) => {
      const idx = this.state.enrollments.findIndex((e: any) => e.id === where.id);
      if (idx === -1) throw new Error('Enrollment not found');
      this.state.enrollments[idx] = { ...this.state.enrollments[idx], ...data };
      this.persist();
      return this.state.enrollments[idx];
    },
    count: async ({ where }: any = {}) => {
      let list = [...this.state.enrollments];
      if (where?.status) list = list.filter((e) => e.status === where.status);
      return list.length;
    },
  };

  progress = {
    findMany: async ({ where }: any = {}) => {
      let list = [...this.state.progress];
      if (where?.enrollmentId) list = list.filter((p) => p.enrollmentId === where.enrollmentId);
      return list;
    },
    upsert: async ({ where, create, update }: any) => {
      const idx = this.state.progress.findIndex(
        (p: any) =>
          p.enrollmentId === where.enrollmentId_lessonId.enrollmentId &&
          p.lessonId === where.enrollmentId_lessonId.lessonId,
      );
      if (idx >= 0) {
        this.state.progress[idx] = {
          ...this.state.progress[idx],
          ...update,
          updatedAt: new Date().toISOString(),
        };
        this.persist();
        return this.state.progress[idx];
      }
      const created = {
        id: cuid(),
        updatedAt: new Date().toISOString(),
        ...create,
      };
      this.state.progress.push(created);
      this.persist();
      return created;
    },
    count: async ({ where }: any = {}) => {
      let list = [...this.state.progress];
      if (where?.completed !== undefined) list = list.filter((p) => p.completed === where.completed);
      return list.length;
    },
  };

  rating = {
    findMany: async ({ where, include }: any = {}) => {
      let list = [...this.state.ratings];
      if (where?.courseId) list = list.filter((r) => r.courseId === where.courseId);
      if (include?.user) {
        list = list.map((r) => {
          const u = this.state.users.find((x: any) => x.id === r.userId);
          return { ...r, user: u ? { id: u.id, name: u.name } : null };
        });
      }
      return list;
    },
    upsert: async ({ where, create, update }: any) => {
      const idx = this.state.ratings.findIndex(
        (r: any) =>
          r.userId === where.userId_courseId.userId &&
          r.courseId === where.userId_courseId.courseId,
      );
      if (idx >= 0) {
        this.state.ratings[idx] = { ...this.state.ratings[idx], ...update };
        this.persist();
        return this.state.ratings[idx];
      }
      const created = { id: cuid(), createdAt: new Date().toISOString(), ...create };
      this.state.ratings.push(created);
      this.persist();
      return created;
    },
  };

  interaction = {
    findMany: async ({ where, orderBy }: any = {}) => {
      let list = [...this.state.interactions];
      if (where?.event) list = list.filter((i) => i.event === where.event);
      if (where?.userId) list = list.filter((i) => i.userId === where.userId);
      if (orderBy?.ts === 'desc') list.sort((a, b) => (a.ts < b.ts ? 1 : -1));
      return list;
    },
    create: async ({ data }: any) => {
      const row = { id: cuid(), ts: new Date().toISOString(), ...data };
      this.state.interactions.push(row);
      this.persist();
      return row;
    },
    deleteMany: async ({ where }: any = {}) => {
      if (where?.ts?.lt) {
        const cutoff = new Date(where.ts.lt).getTime();
        const before = this.state.interactions.length;
        this.state.interactions = this.state.interactions.filter(
          (i: any) => new Date(i.ts).getTime() >= cutoff,
        );
        this.persist();
        return { count: before - this.state.interactions.length };
      }
      return { count: 0 };
    },
    count: async ({ where }: any = {}) => {
      let list = [...this.state.interactions];
      if (where?.event) list = list.filter((i) => i.event === where.event);
      return list.length;
    },
  };

  wishlist = {
    findMany: async ({ where, include }: any = {}) => {
      let list = [...this.state.wishlists];
      if (where?.userId) list = list.filter((w) => w.userId === where.userId);
      if (include?.course) {
        list = list.map((w) => ({
          ...w,
          course: this.hydrateCourse(
            this.state.courses.find((c: any) => c.id === w.courseId),
            { skills: true },
          ),
        }));
      }
      return list;
    },
    findUnique: async ({ where }: any) =>
      this.state.wishlists.find(
        (w: any) =>
          w.userId === where.userId_courseId.userId &&
          w.courseId === where.userId_courseId.courseId,
      ) || null,
    create: async ({ data }: any) => {
      const w = { id: cuid(), createdAt: new Date().toISOString(), ...data };
      this.state.wishlists.push(w);
      this.persist();
      return w;
    },
    delete: async ({ where }: any) => {
      const idx = this.state.wishlists.findIndex((w: any) => w.id === where.id);
      if (idx >= 0) {
        const [removed] = this.state.wishlists.splice(idx, 1);
        this.persist();
        return removed;
      }
      return null;
    },
  };

  quiz = {
    findMany: async ({ where }: any = {}) => {
      let list = [...this.state.quizzes];
      if (where?.courseId) list = list.filter((q) => q.courseId === where.courseId);
      return list;
    },
    findUnique: async ({ where }: any) =>
      this.state.quizzes.find((q: any) => q.id === where.id) || null,
    create: async ({ data }: any) => {
      const q = { id: data.id || cuid(), passPct: 70, ...data };
      this.state.quizzes.push(q);
      this.persist();
      return q;
    },
  };

  quizAttempt = {
    findMany: async ({ where }: any = {}) => {
      let list = [...this.state.quizAttempts];
      if (where?.userId) list = list.filter((a) => a.userId === where.userId);
      if (where?.quizId) list = list.filter((a) => a.quizId === where.quizId);
      return list;
    },
    create: async ({ data }: any) => {
      const a = { id: cuid(), ts: new Date().toISOString(), ...data };
      this.state.quizAttempts.push(a);
      this.persist();
      return a;
    },
    count: async ({ where }: any = {}) => {
      let list = [...this.state.quizAttempts];
      if (where?.passed !== undefined) list = list.filter((a) => a.passed === where.passed);
      return list.length;
    },
  };

  certificate = {
    findMany: async ({ where, include }: any = {}) => {
      let list = [...this.state.certificates];
      if (where?.userId) list = list.filter((c) => c.userId === where.userId);
      if (include?.course) {
        list = list.map((cert) => ({
          ...cert,
          course: this.hydrateCourse(
            this.state.courses.find((c: any) => c.id === cert.courseId),
            { skills: true },
          ),
        }));
      }
      return list;
    },
    findUnique: async ({ where }: any) => {
      if (where.userId_courseId) {
        return (
          this.state.certificates.find(
            (c: any) =>
              c.userId === where.userId_courseId.userId &&
              c.courseId === where.userId_courseId.courseId,
          ) || null
        );
      }
      return this.state.certificates.find((c: any) => c.id === where.id) || null;
    },
    upsert: async ({ where, create }: any) => {
      const existing = this.state.certificates.find(
        (c: any) =>
          c.userId === where.userId_courseId.userId &&
          c.courseId === where.userId_courseId.courseId,
      );
      if (existing) return existing;
      const cert = { id: cuid(), issuedAt: new Date().toISOString(), ...create };
      this.state.certificates.push(cert);
      this.persist();
      return cert;
    },
  };
}
