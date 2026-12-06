import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { Limits } from '../common/constants';

export class UpdateUserDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Must be a string.' })
  @Length(1, Limits.DISPLAY_NAME_MAX_LENGTH, {
    message: `Must be 1 to ${Limits.DISPLAY_NAME_MAX_LENGTH} characters.`,
  })
  displayName?: string;

  @IsOptional()
  @IsBoolean({ message: 'Must be true or false.' })
  historyConsent?: boolean;
}
