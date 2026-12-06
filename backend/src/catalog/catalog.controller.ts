import { Controller, Get, Param } from '@nestjs/common';
import { parseId } from '../common/http/params';
import { ArtistRecord } from './catalog.repository';
import { CatalogService, TrackDetailDto } from './catalog.service';

@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('tracks/:trackId')
  getTrack(@Param('trackId') trackId: string): Promise<TrackDetailDto> {
    return this.catalog.getTrack(parseId('trackId', trackId));
  }

  @Get('artists/:artistId')
  getArtist(@Param('artistId') artistId: string): Promise<ArtistRecord> {
    return this.catalog.getArtist(parseId('artistId', artistId));
  }
}
