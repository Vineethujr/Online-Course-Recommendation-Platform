import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MeiliSearch } from 'meilisearch';
import { PrismaService } from '../prisma/prisma.service';

export interface SearchCourseDoc {
  id: string;
  title: string;
  subtitle?: string | null;
  desc: string;
  level: string;
  skills: string[];
  tags: string[];
  thumbUrl?: string | null;
  avgRating: number;
  ratingCount: number;
}

@Injectable()
export class SearchService implements OnModuleInit {
  private readonly logger = new Logger(SearchService.name);
  private meili: MeiliSearch | null = null;
  private meiliAvailable = false;

  constructor(private readonly prisma: PrismaService) {
    const host = process.env.MEILI_HOST;
    if (host && process.env.USE_LOCAL_DB !== 'true') {
      this.meili = new MeiliSearch({
        host,
        apiKey: process.env.MEILI_API_KEY || undefined,
      });
    }
  }

  async onModuleInit() {
    await this.reindexAll();
  }

  private toDoc(course: any): SearchCourseDoc {
    const ratings = course.ratings || [];
    const avgRating =
      ratings.length > 0
        ? Number((ratings.reduce((a: number, r: any) => a + r.stars, 0) / ratings.length).toFixed(2))
        : 0;
    return {
      id: course.id,
      title: course.title,
      subtitle: course.subtitle,
      desc: course.desc,
      level: course.level,
      skills: (course.skills || []).map((s: any) => (typeof s === 'string' ? s : s.name)),
      tags: course.tags || [],
      thumbUrl: course.thumbUrl,
      avgRating,
      ratingCount: ratings.length,
    };
  }

  async syncCourse(courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: { skills: true, ratings: true },
    });
    if (!course) return;
    const doc = this.toDoc(course);
    if (this.meili && this.meiliAvailable) {
      try {
        await this.meili.index('courses').addDocuments([doc]);
      } catch {
        this.meiliAvailable = false;
      }
    }
  }

  async reindexAll() {
    const courses = await this.prisma.course.findMany({
      include: { skills: true, ratings: true },
    });
    const docs = courses.map((c: any) => this.toDoc(c));
    if (!this.meili) return { indexed: docs.length, engine: 'memory' };

    try {
      const index = this.meili.index('courses');
      await index.updateFilterableAttributes(['level', 'skills', 'tags', 'avgRating']);
      await index.updateSearchableAttributes(['title', 'subtitle', 'desc', 'skills', 'tags']);
      await index.addDocuments(docs);
      this.meiliAvailable = true;
      return { indexed: docs.length, engine: 'meilisearch' };
    } catch {
      this.meiliAvailable = false;
      this.logger.warn('Meilisearch unreachable; using local search fallback');
      return { indexed: docs.length, engine: 'memory' };
    }
  }

  async searchCourses(params: {
    q?: string;
    level?: string;
    skill?: string;
    tag?: string;
    minRating?: number;
    limit?: number;
  }) {
    const q = (params.q || '').trim();
    const limit = params.limit || 24;

    if (this.meili && this.meiliAvailable) {
      try {
        const filters: string[] = [];
        if (params.level) filters.push(`level = "${params.level}"`);
        if (params.skill) filters.push(`skills = "${params.skill}"`);
        if (params.tag) filters.push(`tags = "${params.tag}"`);
        if (params.minRating !== undefined && !Number.isNaN(params.minRating)) {
          filters.push(`avgRating >= ${params.minRating}`);
        }
        const res = await this.meili.index('courses').search(q, {
          filter: filters.length > 0 ? filters : undefined,
          limit,
        });
        return res.hits;
      } catch {
        this.meiliAvailable = false;
      }
    }

    // In-memory / DB fallback with typo-tolerant token matching
    const courses = await this.prisma.course.findMany({
      include: { skills: true, ratings: true },
    });
    let docs: SearchCourseDoc[] = courses.map((c: any) => this.toDoc(c));

    if (params.level) {
      docs = docs.filter((d) => d.level.toUpperCase() === params.level!.toUpperCase());
    }
    if (params.skill) {
      const target = params.skill.toLowerCase();
      docs = docs.filter((d) => d.skills.some((s) => s.toLowerCase() === target));
    }
    if (params.tag) {
      const target = params.tag.toLowerCase();
      docs = docs.filter((d) => d.tags.some((t) => t.toLowerCase() === target));
    }
    if (params.minRating !== undefined && !Number.isNaN(params.minRating)) {
      docs = docs.filter((d) => d.avgRating >= params.minRating!);
    }
    if (q) {
      const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
      docs = docs
        .map((d) => {
          const hay = `${d.title} ${d.subtitle || ''} ${d.desc} ${d.skills.join(' ')} ${d.tags.join(' ')}`.toLowerCase();
          let score = 0;
          for (const tok of tokens) {
            if (d.title.toLowerCase().includes(tok)) score += 3;
            else if (hay.includes(tok)) score += 1;
            else if (tok.length >= 4 && hay.includes(tok.slice(0, -1))) score += 0.5;
          }
          return { doc: d, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.doc);
    }
    return docs.slice(0, limit);
  }
}
