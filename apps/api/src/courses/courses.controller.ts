import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CoursesService } from './courses.service';
import { CreateCourseDto, UpdateCourseDto } from './dto/course.dto';
import { JwtGuard, Roles, RolesGuard } from '../auth/auth.guards';

@Controller('courses')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get()
  findAll() {
    return this.courses.findAll();
  }

  @Get('batch')
  findBatch(@Query('ids') ids = '') {
    const list = ids
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this.courses.findByIds(list);
  }

  @Get('skills')
  listSkills() {
    return this.courses.listSkills();
  }

  @Get('career-paths')
  careerPaths() {
    return this.courses.getCareerPaths();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.courses.findOne(id);
  }

  @Post()
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('INSTRUCTOR', 'ADMIN')
  create(@Req() req: any, @Body() dto: CreateCourseDto) {
    return this.courses.create(req.user.sub, dto);
  }

  @Patch(':id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('INSTRUCTOR', 'ADMIN')
  update(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.courses.update(id, dto);
  }
}
