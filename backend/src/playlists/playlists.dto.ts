import { IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { Limits } from '../common/constants';

export class GeneratePlaylistDto {
  @IsOptional()
  @IsInt({ message: 'Must be a whole number.' })
  @Min(1, { message: `Must be between 1 and ${Limits.PLAYLIST_MAX_LIMIT}.` })
  @Max(Limits.PLAYLIST_MAX_LIMIT, {
    message: `Must be between 1 and ${Limits.PLAYLIST_MAX_LIMIT}.`,
  })
  limit?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Must be a number with at most 2 decimals.' })
  @Min(0, { message: 'Must be between 0 and 1.' })
  @Max(1, { message: 'Must be between 0 and 1.' })
  familiarWeight?: number;
}

export class RatingDto {
  @IsInt({ message: 'Must be a whole number from 1 to 5.' })
  @Min(Limits.RATING_MIN, { message: 'Must be a whole number from 1 to 5.' })
  @Max(Limits.RATING_MAX, { message: 'Must be a whole number from 1 to 5.' })
  moodFitRating!: number;
}
