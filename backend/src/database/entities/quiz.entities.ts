import {
  Column,
  Entity,
  OneToMany,
  PrimaryColumn,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'quiz_question' })
export class QuizQuestionEntity {
  @PrimaryGeneratedColumn('identity', {
    name: 'question_id',
    type: 'smallint',
    generatedIdentity: 'ALWAYS',
  })
  questionId!: number;

  @Column({ type: 'text' })
  code!: string;

  @Column({ type: 'text' })
  prompt!: string;

  @Column({ type: 'smallint' })
  position!: number;

  @Column({ name: 'is_active', type: 'boolean' })
  isActive!: boolean;

  @OneToMany(() => QuizOptionEntity, (option) => option.question)
  options!: QuizOptionEntity[];
}

@Entity({ name: 'quiz_option' })
export class QuizOptionEntity {
  @PrimaryGeneratedColumn('identity', {
    name: 'option_id',
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  optionId!: number;

  @Column({ name: 'question_id', type: 'smallint' })
  questionId!: number;

  @Column({ type: 'text' })
  label!: string;

  @Column({ type: 'smallint' })
  position!: number;

  @ManyToOne(() => QuizQuestionEntity, (question) => question.options)
  @JoinColumn({ name: 'question_id' })
  question!: QuizQuestionEntity;
}

@Entity({ name: 'quiz_session' })
export class QuizSessionEntity {
  @PrimaryGeneratedColumn('identity', {
    name: 'session_id',
    type: 'bigint',
    generatedIdentity: 'ALWAYS',
  })
  sessionId!: number;

  @Column({ name: 'user_id', type: 'bigint' })
  userId!: number;

  @Column({ name: 'quiz_date', type: 'date' })
  quizDate!: string;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt!: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null;

  @Column({ name: 'familiar_weight', type: 'numeric', precision: 3, scale: 2 })
  familiarWeight!: number;
}

@Entity({ name: 'quiz_answer' })
export class QuizAnswerEntity {
  @PrimaryColumn({ name: 'session_id', type: 'bigint' })
  sessionId!: number;

  @PrimaryColumn({ name: 'question_id', type: 'smallint' })
  questionId!: number;

  @Column({ name: 'option_id', type: 'integer' })
  optionId!: number;
}
