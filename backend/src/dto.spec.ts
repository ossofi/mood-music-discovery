import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { types } from 'pg';
import { LoginDto, RegisterDto } from './auth/auth.dto';
import { registerNumberParsers } from './database/pg-types';
import { ListeningEventDto } from './listening/listening.dto';
import { GeneratePlaylistDto, RatingDto } from './playlists/playlists.dto';
import { CreateQuizSessionDto } from './quiz/quiz.dto';
import { UpdateUserDto } from './users/users.dto';
import { SystemClock } from './common/clock';

type Ctor<T> = new () => T;
async function fields<T extends object>(cls: Ctor<T>, plain: object): Promise<string[]> {
  const errors = await validate(plainToInstance(cls, plain), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const flat = (e: (typeof errors)[number], prefix = ''): string[] => [
    ...(e.constraints ? [prefix + e.property] : []),
    ...(e.children ?? []).flatMap((c) => flat(c, `${prefix}${e.property}.`)),
  ];
  return errors.flatMap((e) => flat(e)).sort();
}
const ok = { questionId: 1, optionId: 1 };

describe('request validation', () => {
  it('RegisterDto', async () => {
    expect(
      await fields(RegisterDto, {
        email: 'a@b.co',
        password: 'correct-horse-battery',
        displayName: 'N',
      }),
    ).toEqual([]);
    expect(await fields(RegisterDto, { email: 'bad', password: 'short', displayName: '' })).toEqual(
      ['displayName', 'email', 'password'],
    );
    expect(await fields(RegisterDto, { email: 'a@b.co', password: 'x'.repeat(73) })).toEqual([
      'password',
    ]);
    expect(
      await fields(RegisterDto, {
        email: 'a@b.co',
        password: 'correct-horse-battery',
        role: 'admin',
      }),
    ).toEqual(['role']);
    expect(await fields(RegisterDto, { email: 5, password: 5 })).toEqual(['email', 'password']);
  });
  it('trims the e-mail before validation', async () => {
    const dto = plainToInstance(RegisterDto, {
      email: '  a@b.co ',
      password: 'correct-horse-battery',
    });
    expect(dto.email).toBe('a@b.co');
  });
  it('LoginDto', async () => {
    expect(await fields(LoginDto, { email: 'a@b.co', password: 'x' })).toEqual([]);
    expect(await fields(LoginDto, { email: 'a@b.co', password: '' })).toEqual(['password']);
  });
  it('UpdateUserDto', async () => {
    expect(await fields(UpdateUserDto, { displayName: 'N', historyConsent: true })).toEqual([]);
    expect(await fields(UpdateUserDto, {})).toEqual([]); // "at least one" is checked by the service
    expect(
      await fields(UpdateUserDto, { displayName: 'x'.repeat(51), historyConsent: 'yes' }),
    ).toEqual(['displayName', 'historyConsent']);
  });
  it('CreateQuizSessionDto', async () => {
    expect(await fields(CreateQuizSessionDto, { answers: [ok] })).toEqual([]);
    expect(await fields(CreateQuizSessionDto, { familiarWeight: 0.55, answers: [ok] })).toEqual([]);
    expect(await fields(CreateQuizSessionDto, { familiarWeight: 1.5, answers: [ok] })).toEqual([
      'familiarWeight',
    ]);
    expect(await fields(CreateQuizSessionDto, { familiarWeight: 0.555, answers: [ok] })).toEqual([
      'familiarWeight',
    ]);
    expect(await fields(CreateQuizSessionDto, { answers: [] })).toEqual(['answers']);
    expect(await fields(CreateQuizSessionDto, { answers: Array(6).fill(ok) })).toEqual(['answers']);
    expect(
      await fields(CreateQuizSessionDto, { answers: [{ questionId: 'a', optionId: 0 }] }),
    ).toEqual(['answers.0.optionId', 'answers.0.questionId']);
  });
  it('GeneratePlaylistDto', async () => {
    expect(await fields(GeneratePlaylistDto, {})).toEqual([]);
    expect(await fields(GeneratePlaylistDto, { limit: 50, familiarWeight: 0 })).toEqual([]);
    expect(await fields(GeneratePlaylistDto, { limit: 0 })).toEqual(['limit']);
    expect(await fields(GeneratePlaylistDto, { limit: 51 })).toEqual(['limit']);
    expect(await fields(GeneratePlaylistDto, { limit: 1.5, familiarWeight: -1 })).toEqual([
      'familiarWeight',
      'limit',
    ]);
  });
  it('RatingDto', async () => {
    expect(await fields(RatingDto, { moodFitRating: 5 })).toEqual([]);
    expect(await fields(RatingDto, { moodFitRating: 0 })).toEqual(['moodFitRating']);
    expect(await fields(RatingDto, { moodFitRating: 6 })).toEqual(['moodFitRating']);
    expect(await fields(RatingDto, { moodFitRating: '3' })).toEqual(['moodFitRating']);
    expect(await fields(RatingDto, {})).toEqual(['moodFitRating']);
  });
  it('ListeningEventDto', async () => {
    expect(await fields(ListeningEventDto, { trackId: 1, listenedSeconds: 0 })).toEqual([]);
    expect(
      await fields(ListeningEventDto, { trackId: 1, playlistId: 2, listenedSeconds: 86400 }),
    ).toEqual([]);
    expect(
      await fields(ListeningEventDto, { trackId: 0, playlistId: 0, listenedSeconds: 86401 }),
    ).toEqual(['listenedSeconds', 'playlistId', 'trackId']);
    expect(await fields(ListeningEventDto, { trackId: 1 })).toEqual(['listenedSeconds']);
  });
});

describe('infrastructure helpers', () => {
  it('the database driver returns bigint and numeric as numbers', () => {
    registerNumberParsers();
    expect(types.getTypeParser(20)('42')).toBe(42);
    expect(types.getTypeParser(1700)('0.85')).toBe(0.85);
  });
  it('the system clock tells the current time', () => {
    expect(Math.abs(new SystemClock().now().getTime() - Date.now())).toBeLessThan(1000);
  });
});
