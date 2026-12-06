import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { QuizAnswerEntity, QuizQuestionEntity, QuizSessionEntity } from '../database/entities';
import {
  NewQuizSession,
  QuizQuestionView,
  QuizRepository,
  QuizSessionRecord,
} from './quiz.repository';

@Injectable()
export class TypeOrmQuizRepository extends QuizRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    super();
  }

  async findActiveQuiz(): Promise<QuizQuestionView[]> {
    const questions = await this.dataSource.getRepository(QuizQuestionEntity).find({
      where: { isActive: true },
      relations: { options: true },
      order: { position: 'ASC', options: { position: 'ASC' } },
    });
    return questions.map((q) => ({
      questionId: q.questionId,
      prompt: q.prompt,
      position: q.position,
      options: q.options.map((o) => ({ optionId: o.optionId, label: o.label })),
    }));
  }

  createSession(input: NewQuizSession): Promise<QuizSessionRecord> {
    return this.dataSource.transaction(async (manager) => {
      const session = await manager.save(
        manager.create(QuizSessionEntity, {
          userId: input.userId,
          familiarWeight: input.familiarWeight,
        }),
      );
      await manager.insert(
        QuizAnswerEntity,
        input.answers.map((a) => ({ sessionId: session.sessionId, ...a })),
      );
      const stored = await manager.findOneByOrFail(QuizSessionEntity, {
        sessionId: session.sessionId,
      });
      return {
        sessionId: stored.sessionId,
        quizDate: stored.quizDate,
        familiarWeight: stored.familiarWeight,
        answerCount: input.answers.length,
      };
    });
  }
}
