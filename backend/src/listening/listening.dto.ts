import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Limits } from '../common/constants';

export class ListeningEventDto {
  @IsInt({ message: 'Must be a whole number.' })
  @Min(1, { message: 'Must be a positive whole number.' })
  trackId!: number;

  @IsOptional()
  @IsInt({ message: 'Must be a whole number.' })
  @Min(1, { message: 'Must be a positive whole number.' })
  playlistId?: number;

  @IsInt({ message: 'Must be a whole number.' })
  @Min(0, { message: `Must be between 0 and ${Limits.LISTENED_SECONDS_MAX}.` })
  @Max(Limits.LISTENED_SECONDS_MAX, {
    message: `Must be between 0 and ${Limits.LISTENED_SECONDS_MAX}.`,
  })
  listenedSeconds!: number;
}
