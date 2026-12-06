import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { SearchService } from './search.service';
import { JwtGuard, Roles, RolesGuard } from '../auth/auth.guards';

@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get('courses')
  async searchCourses(
    @Query('q') q = '',
    @Query('level') level?: string,
    @Query('skill') skill?: string,
    @Query('tag') tag?: string,
    @Query('minRating') minRating?: string,
  ) {
    return this.search.searchCourses({
      q,
      level,
      skill,
      tag,
      minRating: minRating ? Number(minRating) : undefined,
    });
  }

  @Post('reindex')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('ADMIN', 'INSTRUCTOR')
  async reindex() {
    return this.search.reindexAll();
  }
}
