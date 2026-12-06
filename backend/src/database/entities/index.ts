import { AppUserEntity } from './app-user.entity';
import { PlaylistEntity, PlaylistItemEntity, ListeningEventEntity } from './playlist.entities';
import {
  QuizAnswerEntity,
  QuizOptionEntity,
  QuizQuestionEntity,
  QuizSessionEntity,
} from './quiz.entities';

export * from './app-user.entity';
export * from './playlist.entities';
export * from './quiz.entities';

export const ENTITIES = [
  AppUserEntity,
  QuizQuestionEntity,
  QuizOptionEntity,
  QuizSessionEntity,
  QuizAnswerEntity,
  PlaylistEntity,
  PlaylistItemEntity,
  ListeningEventEntity,
];
