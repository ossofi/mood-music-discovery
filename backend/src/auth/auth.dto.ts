import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';
import { Limits } from '../common/constants';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class RegisterDto {
  @Transform(trim)
  @IsEmail({}, { message: 'Must be a valid e-mail address.' })
  @MaxLength(Limits.EMAIL_MAX_LENGTH)
  email!: string;

  @IsString({ message: 'Must be a string.' })
  @MinLength(Limits.PASSWORD_MIN_LENGTH, {
    message: `Must be at least ${Limits.PASSWORD_MIN_LENGTH} characters.`,
  })
  @MaxLength(Limits.PASSWORD_MAX_BYTES, {
    message: `Must be at most ${Limits.PASSWORD_MAX_BYTES} characters.`,
  })
  password!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, Limits.DISPLAY_NAME_MAX_LENGTH, {
    message: `Must be 1 to ${Limits.DISPLAY_NAME_MAX_LENGTH} characters.`,
  })
  displayName?: string;
}

export class LoginDto {
  @Transform(trim)
  @IsEmail({}, { message: 'Must be a valid e-mail address.' })
  @MaxLength(Limits.EMAIL_MAX_LENGTH)
  email!: string;

  @IsString({ message: 'Must be a string.' })
  @MinLength(1, { message: 'Must not be empty.' })
  @MaxLength(Limits.PASSWORD_MAX_BYTES)
  password!: string;
}
