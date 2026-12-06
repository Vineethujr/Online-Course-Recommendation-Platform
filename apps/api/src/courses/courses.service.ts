import { Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { SearchService } from '../search/search.service';
import { CreateCourseDto, UpdateCourseDto } from './dto/course.dto';

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchService,
  ) {}

  private formatCourse(c: any) {
    const ratings = c.ratings || [];
    const avgRating =
      ratings.length > 0
        ? Number((ratings.reduce((sum: number, r: any) => sum + r.stars, 0) / ratings.length).toFixed(2))
        : 0;
    return {
      ...c,
      skills: (c.skills || []).map((s: any) => (typeof s === 'string' ? s : s.name)),
      avgRating,
      ratingCount: ratings.length,
    };
  }

  async findAll() {
    const courses = await this.prisma.course.findMany({
      include: { skills: true, ratings: true, lessons: true, author: true },
      orderBy: { createdAt: 'desc' },
    });
    return courses.map((c: any) => this.formatCourse(c));
  }

  async findByIds(ids: string[]) {
    if (!ids.length) return [];
    const courses = await this.prisma.course.findMany({
      where: { id: { in: ids } },
      include: { skills: true, ratings: true, lessons: true },
    });
    const byId = new Map(courses.map((c: any) => [c.id, this.formatCourse(c)]));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  }

  async findOne(id: string) {
    const course = await this.prisma.course.findUnique({
      where: { id },
      include: { skills: true, lessons: true, ratings: { include: { user: true } }, author: true, quizzes: true },
    });
    if (!course) throw new NotFoundException('Course not found');
    return this.formatCourse(course);
  }

  async create(authorId: string, dto: CreateCourseDto) {
    const skillNames = dto.skills || [];
    for (const name of skillNames) {
      await this.prisma.skill.upsert({
        where: { name },
        update: {},
        create: { name },
      });
    }
    const created = await this.prisma.course.create({
      data: {
        title: dto.title,
        subtitle: dto.subtitle,
        desc: dto.desc,
        level: dto.level || 'BEGINNER',
        tags: dto.tags || [],
        thumbUrl:
          dto.thumbUrl ||
          'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80',
        authorId,
        skills: { connect: skillNames.map((name) => ({ name })) },
      },
      include: { skills: true, ratings: true, lessons: true },
    });
    await this.search.syncCourse(created.id);
    return this.formatCourse(created);
  }

  async update(id: string, dto: UpdateCourseDto) {
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course not found');

    const skillNames = dto.skills;
    if (skillNames) {
      for (const name of skillNames) {
        await this.prisma.skill.upsert({
          where: { name },
          update: {},
          create: { name },
        });
      }
    }

    const updated = await this.prisma.course.update({
      where: { id },
      data: {
        title: dto.title,
        subtitle: dto.subtitle,
        desc: dto.desc,
        level: dto.level,
        tags: dto.tags,
        thumbUrl: dto.thumbUrl,
        ...(skillNames ? { skills: { set: skillNames.map((name) => ({ name })) } } : {}),
      },
      include: { skills: true, ratings: true, lessons: true },
    });
    await this.search.syncCourse(updated.id);
    return this.formatCourse(updated);
  }

  async listSkills() {
    return this.prisma.skill.findMany();
  }

  getCareerPaths() {
    const candidates = [
      path.resolve(process.cwd(), '../../infra/seed/seed-data.json'),
      path.resolve(process.cwd(), 'infra/seed/seed-data.json'),
      path.resolve(__dirname, '../../../../infra/seed/seed-data.json'),
    ];
    const seedPath = candidates.find((p) => fs.existsSync(p));
    if (!seedPath) return [];
    const data = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));
    return data.careerPaths || [];
  }
}
