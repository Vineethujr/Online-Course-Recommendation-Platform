import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { LocalPrismaStore } from './local-store';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private client: any;
  public readonly isLocalFallback: boolean;

  constructor() {
    this.isLocalFallback = process.env.USE_LOCAL_DB === 'true';
    if (this.isLocalFallback) {
      this.logger.warn('USE_LOCAL_DB=true: using local JSON-backed Prisma store');
      this.client = new LocalPrismaStore();
    } else {
      this.client = new PrismaClient();
    }
  }

  async onModuleInit() {
    if (!this.isLocalFallback && typeof this.client.$connect === 'function') {
      try {
        await this.client.$connect();
      } catch (err) {
        this.logger.error('PostgreSQL connection failed; falling back to LocalPrismaStore', err);
        this.client = new LocalPrismaStore();
      }
    }
  }

  async onModuleDestroy() {
    if (!this.isLocalFallback && typeof this.client.$disconnect === 'function') {
      await this.client.$disconnect();
    }
  }

  get user() { return this.client.user; }
  get course() { return this.client.course; }
  get lesson() { return this.client.lesson; }
  get enrollment() { return this.client.enrollment; }
  get progress() { return this.client.progress; }
  get rating() { return this.client.rating; }
  get skill() { return this.client.skill; }
  get interaction() { return this.client.interaction; }
  get wishlist() { return this.client.wishlist; }
  get quiz() { return this.client.quiz; }
  get quizAttempt() { return this.client.quizAttempt; }
  get certificate() { return this.client.certificate; }
}
