import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';

import { CommunityService } from './community.service';
import { CreatePostDto, CreateCommentDto } from './dto/community.dto';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('community')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('community')
export class CommunityController {
  constructor(private communityService: CommunityService) {}

  @Get('posts')
  getPosts(
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.communityService.getPosts(societyId, +page, +limit, user.sub);
  }

  @Post('posts')
  createPost(
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: CreatePostDto,
  ) {
    return this.communityService.createPost(user.sub, societyId, dto);
  }

  @Post('posts/:id/like')
  likePost(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.communityService.toggleLike(id, user.sub, societyId);
  }

  @Post('posts/:id/react')
  reactToPost(@Param('id') id: string, @SocietyId() societyId: string) {
    return this.communityService.reactToPost(id, societyId);
  }

  @Get('posts/:id/comments')
  getComments(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.communityService.getComments(id, +page, +limit, societyId);
  }

  @Post('posts/:id/comments')
  addComment(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateCommentDto,
  ) {
    return this.communityService.addComment(id, user.sub, dto, societyId);
  }

  @Patch('posts/:id/pin')
  pinPost(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body() body: { isPinned: boolean },
  ) {
    return this.communityService.pinPost(id, societyId, body.isPinned);
  }

  @Delete('posts/:id')
  deletePost(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.communityService.deletePost(id, user.sub, user.role, societyId);
  }

  @Get('posts/:id')
  getPost(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.communityService.getPost(id, societyId, user.sub);
  }
}
