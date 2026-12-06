import { Body, Controller, Get, Injectable, Module, Post, Req, UseGuards } from '@nestjs/common';
import { IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { JwtGuard } from '../auth/auth.guards';

export class ToggleWishlistDto {
  @IsString()
  courseId: string;
}

@Injectable()
export class WishlistsService {
  constructor(private readonly prisma: PrismaService) {}

  my(userId: string) {
    return this.prisma.wishlist.findMany({
      where: { userId },
      include: { course: { include: { skills: true } } },
    });
  }

  async toggle(userId: string, courseId: string) {
    const existing = await this.prisma.wishlist.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    if (existing) {
      await this.prisma.wishlist.delete({ where: { id: existing.id } });
      return { wishlisted: false };
    }
    await this.prisma.wishlist.create({ data: { userId, courseId } });
    await this.prisma.interaction.create({
      data: { userId, courseId, event: 'wishlist', meta: null },
    });
    return { wishlisted: true };
  }
}

@Controller('wishlists')
@UseGuards(JwtGuard)
export class WishlistsController {
  constructor(private readonly wishlists: WishlistsService) {}

  @Get('my')
  my(@Req() req: any) {
    return this.wishlists.my(req.user.sub);
  }

  @Post('toggle')
  toggle(@Req() req: any, @Body() dto: ToggleWishlistDto) {
    return this.wishlists.toggle(req.user.sub, dto.courseId);
  }
}

@Module({
  controllers: [WishlistsController],
  providers: [WishlistsService],
})
export class WishlistsModule {}
