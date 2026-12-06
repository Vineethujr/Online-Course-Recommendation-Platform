import { Body, Controller, Get, Injectable, Logger, Module, OnModuleInit, Post, Query } from '@nestjs/common';
import { IsArray, IsInt, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../infra/redis.module';

export class SkillGapDto {
  @IsArray()
  @IsString({ each: true })
  user_skills: string[];

  @IsArray()
  @IsString({ each: true })
  target_skills: string[];

  @IsOptional()
  @IsInt()
  k?: number;
}

@Injectable()
export class RecoService implements OnModuleInit {
  private readonly logger = new Logger(RecoService.name);
  private readonly recoUrl = process.env.RECO_URL || 'http://localhost:8000';

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async onModuleInit() {
    // Non-blocking initial sync so API starts even if reco starts slightly after
    setTimeout(() => {
      this.syncToReco().catch(() => {});
    }, 1500);
  }

  async syncToReco() {
    const courses = await this.prisma.course.findMany({ include: { skills: true } });
    const events = await this.prisma.interaction.findMany();

    const payload = {
      courses: courses.map((c: any) => ({
        id: c.id,
        title: c.title,
        desc: c.desc,
        level: c.level,
        tags: Array.isArray(c.tags) ? c.tags.join(' ') : c.tags || '',
        skills: (c.skills || []).map((s: any) => (typeof s === 'string' ? s : s.name)),
      })),
      events: events.map((e: any) => ({
        user_id: e.userId,
        course_id: e.courseId,
        event: e.event,
        ts: e.ts,
      })),
    };

    try {
      const res = await fetch(`${this.recoUrl}/_load`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Reco _load failed: ${res.status}`);
      return await res.json();
    } catch (err) {
      this.logger.warn(`Could not sync to Reco at ${this.recoUrl}: ${(err as Error).message}`);
      return { ok: false, offline: true };
    }
  }

  async recommendForUser(userId: string, k = 12) {
    const cacheKey = `reco:user:${userId}:${k}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    try {
      const res = await fetch(`${this.recoUrl}/recommend/user?user_id=${encodeURIComponent(userId)}&k=${k}`);
      if (res.ok) {
        const data = await res.json();
        await this.redis.set(cacheKey, JSON.stringify(data), 60);
        return data;
      }
    } catch {
      // fallback below
    }
    const courses = await this.prisma.course.findMany();
    return { items: courses.slice(0, k).map((c: any) => c.id), fallback: true };
  }

  async recommendSimilar(courseId: string, k = 12) {
    try {
      const res = await fetch(`${this.recoUrl}/recommend/similar?course_id=${encodeURIComponent(courseId)}&k=${k}`);
      if (res.ok) return await res.json();
    } catch {
      // fallback below
    }
    const courses = await this.prisma.course.findMany();
    return { items: courses.filter((c: any) => c.id !== courseId).slice(0, k).map((c: any) => c.id), fallback: true };
  }

  async recommendSkillGap(dto: SkillGapDto) {
    try {
      const res = await fetch(`${this.recoUrl}/recommend/skillgap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dto),
      });
      if (res.ok) return await res.json();
    } catch {
      // fallback below
    }
    const missing = new Set(
      dto.target_skills.filter((s) => !dto.user_skills.includes(s)),
    );
    const courses = await this.prisma.course.findMany({ include: { skills: true } });
    const matched = courses.filter((c: any) =>
      (c.skills || []).some((s: any) => missing.has(typeof s === 'string' ? s : s.name)),
    );
    return { items: matched.slice(0, dto.k || 12).map((c: any) => c.id), missing: [...missing], fallback: true };
  }
}

@Controller('reco')
export class RecoController {
  constructor(private readonly reco: RecoService) {}

  @Post('sync')
  sync() {
    return this.reco.syncToReco();
  }

  @Get('user')
  user(@Query('user_id') userId = 'u_student_1', @Query('k') k = '12') {
    return this.reco.recommendForUser(userId, Number(k));
  }

  @Get('similar')
  similar(@Query('course_id') courseId: string, @Query('k') k = '12') {
    return this.reco.recommendSimilar(courseId, Number(k));
  }

  @Post('skillgap')
  skillgap(@Body() dto: SkillGapDto) {
    return this.reco.recommendSkillGap(dto);
  }
}

@Module({
  controllers: [RecoController],
  providers: [RecoService],
  exports: [RecoService],
})
export class RecoModule {}
