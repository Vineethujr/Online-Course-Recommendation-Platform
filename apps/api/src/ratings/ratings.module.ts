import { Body, Controller, Get, Injectable, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { SearchService } from '../search/search.service';
import { JwtGuard } from '../auth/auth.guards';

export class UpsertRatingDto {
  @IsString()
  courseId: string;

  @IsInt()
  @Min(1)
  @Max(5)
  stars: number;

  @IsOptional()
  @IsString()
  comment?: string;
}

@Injectable()
export class RatingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchService,
  ) {}

  findByCourse(courseId: string) {
    return this.prisma.rating.findMany({
      where: { courseId },
      include: { user: true },
    });
  }

  async rate(userId: string, dto: UpsertRatingDto) {
    const rating = await this.prisma.rating.upsert({
      where: { userId_courseId: { userId, courseId: dto.courseId } },
      update: { stars: dto.stars, comment: dto.comment },
      create: {
        userId,
        courseId: dto.courseId,
        stars: dto.stars,
        comment: dto.comment,
      },
    });
    await this.prisma.interaction.create({
      data: {
        userId,
        courseId: dto.courseId,
        event: 'rate',
        meta: { stars: dto.stars },
      },
    });
    await this.search.syncCourse(dto.courseId);
    return rating;
  }
}

@Controller('ratings')
export class RatingsController {
  constructor(private readonly ratings: RatingsService) {}

  @Get('course/:courseId')
  findByCourse(@Param('courseId') courseId: string) {
    return this.ratings.findByCourse(courseId);
  }

  @Post()
  @UseGuards(JwtGuard)
  rate(@Req() req: any, @Body() dto: UpsertRatingDto) {
    return this.ratings.rate(req.user.sub, dto);
  }
}

@Module({
  controllers: [RatingsController],
  providers: [RatingsService],
  exports: [RatingsService],
})
export class RatingsModule {}
