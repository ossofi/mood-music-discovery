import { Body, Controller, Get, Post } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { CreateQuizSessionDto } from './quiz.dto';
import { QuizSessionRecord } from './quiz.repository';
import { QuizDto, QuizService } from './quiz.service';

@Controller()
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  @Get('quiz')
  getQuiz(): Promise<QuizDto> {
    return this.quiz.getQuiz();
  }

  @Post('quiz-sessions')
  createSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateQuizSessionDto,
  ): Promise<QuizSessionRecord> {
    return this.quiz.createSession(user.userId, dto.familiarWeight, dto.answers);
  }
}
