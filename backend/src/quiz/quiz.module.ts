import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  QuizAnswerEntity,
  QuizOptionEntity,
  QuizQuestionEntity,
  QuizSessionEntity,
} from '../database/entities';
import { QuizController } from './quiz.controller';
import { QuizRepository } from './quiz.repository';
import { TypeOrmQuizRepository } from './quiz.repository.typeorm';
import { QuizService } from './quiz.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      QuizQuestionEntity,
      QuizOptionEntity,
      QuizSessionEntity,
      QuizAnswerEntity,
    ]),
  ],
  controllers: [QuizController],
  providers: [QuizService, { provide: QuizRepository, useClass: TypeOrmQuizRepository }],
})
export class QuizModule {}
