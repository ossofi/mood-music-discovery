import { Injectable } from '@nestjs/common';
import { QuizIncompleteError, ValidationFailedError } from '../common/errors';
import { Limits } from '../common/constants';
import { QuizQuestionView, QuizRepository, QuizSessionRecord } from './quiz.repository';

export interface AnswerInput {
  questionId: number;
  optionId: number;
}

export interface QuizDto {
  questions: QuizQuestionView[];
}

@Injectable()
export class QuizService {
  constructor(private readonly quizzes: QuizRepository) {}

  async getQuiz(): Promise<QuizDto> {
    return { questions: await this.quizzes.findActiveQuiz() };
  }

  /**
   * Accepts a completed quiz: every active question exactly once, each with an option of its own
   * question. Missing answers -> QUIZ_INCOMPLETE; wrong/duplicate answers -> VALIDATION_ERROR.
   */
  async createSession(
    userId: number,
    familiarWeight: number = Limits.DEFAULT_FAMILIAR_WEIGHT,
    answers: AnswerInput[],
  ): Promise<QuizSessionRecord> {
    const quiz = await this.quizzes.findActiveQuiz();

    const answeredQuestions = new Set(answers.map((a) => a.questionId));
    if (answeredQuestions.size !== answers.length) {
      throw new ValidationFailedError([
        { field: 'answers', message: 'Each question can be answered only once.' },
      ]);
    }

    const optionsByQuestion = new Map(
      quiz.map((q) => [q.questionId, new Set(q.options.map((o) => o.optionId))]),
    );
    const invalid = answers.filter((a) => !optionsByQuestion.get(a.questionId)?.has(a.optionId));
    if (invalid.length > 0) {
      throw new ValidationFailedError(
        invalid.map((a) => ({
          field: 'answers',
          message: `Option ${a.optionId} does not belong to an active question ${a.questionId}.`,
        })),
      );
    }

    if (answeredQuestions.size < quiz.length) {
      throw new QuizIncompleteError(answeredQuestions.size, quiz.length);
    }

    return this.quizzes.createSession({ userId, familiarWeight, answers });
  }
}
