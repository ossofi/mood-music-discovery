export interface QuizOptionView {
  optionId: number;
  label: string;
}

export interface QuizQuestionView {
  questionId: number;
  prompt: string;
  position: number;
  options: QuizOptionView[];
}

export interface NewQuizSession {
  userId: number;
  familiarWeight: number;
  answers: { questionId: number; optionId: number }[];
}

export interface QuizSessionRecord {
  sessionId: number;
  quizDate: string;
  familiarWeight: number;
  answerCount: number;
}

export abstract class QuizRepository {
  /** Active questions with their options, both in display order. */
  abstract findActiveQuiz(): Promise<QuizQuestionView[]>;
  /** Stores the session and its answers atomically. */
  abstract createSession(session: NewQuizSession): Promise<QuizSessionRecord>;
}
