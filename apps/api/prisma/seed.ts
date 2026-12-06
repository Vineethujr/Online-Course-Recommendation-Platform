import { PrismaClient, Role, Level, EnrollStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  const seedPath = path.resolve(__dirname, '../../../infra/seed/seed-data.json');
  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));

  for (const name of raw.skills as string[]) {
    await prisma.skill.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  for (const u of raw.users) {
    const password = await bcrypt.hash(u.passwordPlain, 10);
    await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role as Role },
      create: {
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role as Role,
        password,
      },
    });
  }

  for (const c of raw.courses) {
    await prisma.course.upsert({
      where: { id: c.id },
      update: {
        title: c.title,
        subtitle: c.subtitle,
        desc: c.desc,
        level: c.level as Level,
        tags: c.tags,
        thumbUrl: c.thumbUrl,
      },
      create: {
        id: c.id,
        title: c.title,
        subtitle: c.subtitle,
        desc: c.desc,
        level: c.level as Level,
        tags: c.tags,
        thumbUrl: c.thumbUrl,
        authorId: c.authorId,
        skills: {
          connect: (c.skills as string[]).map((name) => ({ name })),
        },
      },
    });

    for (const l of c.lessons) {
      await prisma.lesson.upsert({
        where: { id: l.id },
        update: {
          title: l.title,
          videoUrl: l.videoUrl,
          contentMd: l.contentMd,
          order: l.order,
          durationS: l.durationS,
        },
        create: {
          id: l.id,
          courseId: c.id,
          title: l.title,
          videoUrl: l.videoUrl,
          contentMd: l.contentMd,
          order: l.order,
          durationS: l.durationS,
        },
      });
    }

    if (c.quiz) {
      await prisma.quiz.upsert({
        where: { id: c.quiz.id },
        update: {
          title: c.quiz.title,
          items: c.quiz.items,
          passPct: c.quiz.passPct,
        },
        create: {
          id: c.quiz.id,
          courseId: c.id,
          lessonId: c.quiz.lessonId ?? null,
          title: c.quiz.title,
          items: c.quiz.items,
          passPct: c.quiz.passPct,
        },
      });
    }
  }

  for (const e of raw.enrollments) {
    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId: e.userId, courseId: e.courseId } },
      update: { status: e.status as EnrollStatus },
      create: {
        id: e.id,
        userId: e.userId,
        courseId: e.courseId,
        status: e.status as EnrollStatus,
        completedAt: e.status === 'COMPLETED' ? new Date() : null,
      },
    });
  }

  for (const r of raw.ratings) {
    await prisma.rating.upsert({
      where: { userId_courseId: { userId: r.userId, courseId: r.courseId } },
      update: { stars: r.stars, comment: r.comment },
      create: {
        userId: r.userId,
        courseId: r.courseId,
        stars: r.stars,
        comment: r.comment,
      },
    });
  }

  const existingInteractions = await prisma.interaction.count();
  if (existingInteractions === 0) {
    await prisma.interaction.createMany({
      data: raw.interactions.map((i: any) => ({
        userId: i.userId,
        courseId: i.courseId,
        event: i.event,
        meta: i.meta ?? null,
      })),
    });
  }

  console.log('Database seeded successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
