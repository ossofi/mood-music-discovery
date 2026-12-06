import { QuizIncompleteError, ValidationFailedError } from '../common/errors';
import { QuizQuestionView, QuizRepository } from './quiz.repository';
import { QuizService } from './quiz.service';

const quiz: QuizQuestionView[] = [1, 2, 3].map((q) => ({
  questionId: q,
  position: q,
  prompt: `Question ${q}`,
  options: [1, 2].map((o) => ({ optionId: q * 10 + o, label: `Option ${o}` })),
}));

function setup() {
  const repo = {
    findActiveQuiz: jest.fn(async () => quiz),
    createSession: jest.fn(async (s) => ({
      sessionId: 7,
      quizDate: '2026-12-01',
      familiarWeight: s.familiarWeight,
      answerCount: s.answers.length,
    })),
  } as unknown as jest.Mocked<QuizRepository>;
  return { repo, service: new QuizService(repo) };
}
const full = [
  { questionId: 1, optionId: 11 },
  { questionId: 2, optionId: 22 },
  { questionId: 3, optionId: 31 },
];

describe('QuizService', () => {
  it('returns the active questions', async () => {
    expect((await setup().service.getQuiz()).questions).toHaveLength(3);
  });

  it('stores a complete quiz with the default weight', async () => {
    const { service, repo } = setup();
    const session = await service.createSession(5, undefined, full);
    expect(session).toMatchObject({ sessionId: 7, familiarWeight: 0.5, answerCount: 3 });
    expect(repo.createSession).toHaveBeenCalledWith({
      userId: 5,
      familiarWeight: 0.5,
      answers: full,
    });
  });

  it('keeps an explicit weight, including 0', async () => {
    const { service } = setup();
    expect((await service.createSession(5, 0, full)).familiarWeight).toBe(0);
  });

  it('reports missing answers as incomplete', async () => {
    const { service, repo } = setup();
    await expect(service.createSession(5, 0.5, full.slice(0, 2))).rejects.toThrow(
      QuizIncompleteError,
    );
    expect(repo.createSession).not.toHaveBeenCalled();
  });

  it('rejects an option of another question and an unknown question', async () => {
    const { service } = setup();
    await expect(
      service.createSession(5, 0.5, [{ questionId: 1, optionId: 21 }, ...full.slice(1)]),
    ).rejects.toThrow(ValidationFailedError);
    await expect(
      service.createSession(5, 0.5, [{ questionId: 9, optionId: 91 }, ...full.slice(1)]),
    ).rejects.toThrow(ValidationFailedError);
  });

  it('rejects answering a question twice', async () => {
    const { service } = setup();
    await expect(
      service.createSession(5, 0.5, [...full, { questionId: 1, optionId: 12 }]),
    ).rejects.toMatchObject({ errors: [{ message: expect.stringContaining('only once') }] });
  });
});
