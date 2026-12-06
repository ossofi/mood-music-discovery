import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Limits } from '../common/constants';

export class AnswerDto {
  @IsInt({ message: 'Must be a whole number.' })
  @Min(1)
  questionId!: number;

  @IsInt({ message: 'Must be a whole number.' })
  @Min(1)
  optionId!: number;
}

export class CreateQuizSessionDto {
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Must be a number with at most 2 decimals.' })
  @Min(0, { message: 'Must be between 0 and 1.' })
  @Max(1, { message: 'Must be between 0 and 1.' })
  familiarWeight?: number;

  @IsArray({ message: 'Must be a list of answers.' })
  @ArrayMinSize(1, { message: 'At least one answer is required.' })
  @ArrayMaxSize(Limits.QUIZ_MAX_ANSWERS, {
    message: `At most ${Limits.QUIZ_MAX_ANSWERS} answers are allowed.`,
  })
  @ValidateNested({ each: true })
  @Type(() => AnswerDto)
  answers!: AnswerDto[];
}
