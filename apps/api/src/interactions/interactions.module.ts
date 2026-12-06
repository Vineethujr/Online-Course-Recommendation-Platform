import { Body, Controller, Get, Injectable, Module, Post, Req, UseGuards } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { JwtGuard } from '../auth/auth.guards';

export class CreateInteractionDto {
  @IsString()
  courseId: string;

  @IsString()
  event: string; // view | wishlist | enroll | start_lesson | finish_lesson | rate | reco_impression | reco_click

  @IsOptional()
  meta?: any;
}

@Injectable()
export class InteractionsService {
  constructor(private readonly prisma: PrismaService) {}

  async record(userId: string, dto: CreateInteractionDto) {
    const row = await this.prisma.interaction.create({
      data: {
        userId,
        courseId: dto.courseId,
        event: dto.event,
        meta: dto.meta ?? null,
      },
    });
    this.appendDailyCsv(userId, dto.courseId, dto.event, row.ts);
    return { ok: true, id: row.id };
  }

  private appendDailyCsv(userId: string, courseId: string, event: string, ts: Date | string) {
    try {
      const dateStr = new Date(ts).toISOString().slice(0, 10);
      const dir = path.resolve(process.cwd(), 'data');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `interactions-${dateStr}.csv`);
      if (!fs.existsSync(file)) {
        fs.writeFileSync(file, 'user_id,course_id,event,ts\n');
      }
      const line = `${userId},${courseId},${event},${new Date(ts).toISOString()}\n`;
      fs.appendFileSync(file, line);
    } catch {
      // non-fatal CSV append
    }
  }

  async listRecent() {
    return this.prisma.interaction.findMany({ orderBy: { ts: 'desc' } });
  }
}

@Controller('interactions')
export class InteractionsController {
  constructor(private readonly interactions: InteractionsService) {}

  @Post()
  @UseGuards(JwtGuard)
  create(@Req() req: any, @Body() dto: CreateInteractionDto) {
    return this.interactions.record(req.user.sub, dto);
  }

  @Get()
  list() {
    return this.interactions.listRecent();
  }
}

@Module({
  controllers: [InteractionsController],
  providers: [InteractionsService],
  exports: [InteractionsService],
})
export class InteractionsModule {}
