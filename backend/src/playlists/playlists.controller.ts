import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseId, parseLimit } from '../common/http/params';
import { GeneratePlaylistDto, RatingDto } from './playlists.dto';
import {
  PlaylistDto,
  PlaylistPageDto,
  PlaylistsService,
  RatingDto as RatingResponse,
} from './playlists.service';

@Controller()
export class PlaylistsController {
  constructor(private readonly playlists: PlaylistsService) {}

  @Post('quiz-sessions/:sessionId/playlists')
  generate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
    @Body() dto: GeneratePlaylistDto,
  ): Promise<PlaylistDto> {
    return this.playlists.generate(user.userId, parseId('sessionId', sessionId), dto);
  }

  @Get('playlists')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ): Promise<PlaylistPageDto> {
    return this.playlists.list(user.userId, parseLimit(limit), cursor);
  }

  @Get('playlists/:playlistId')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('playlistId') id: string,
  ): Promise<PlaylistDto> {
    return this.playlists.get(user.userId, parseId('playlistId', id));
  }

  @Put('playlists/:playlistId/rating')
  rate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('playlistId') id: string,
    @Body() dto: RatingDto,
  ): Promise<RatingResponse> {
    return this.playlists.rate(user.userId, parseId('playlistId', id), dto.moodFitRating);
  }
}
