import { FakeClock } from '../testing';
import { UnauthenticatedError, ValidationFailedError } from '../common/errors';
import { UserRecord, UsersRepository } from './users.repository';
import { UsersService } from './users.service';

const base: UserRecord = {
  userId: 1,
  email: 'a@b.co',
  displayName: null,
  historyConsent: false,
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
};

function setup(current: UserRecord | null = base) {
  const repo = {
    findById: jest.fn(async () => current),
    update: jest.fn(async (_id: number, changes: Partial<UserRecord>) =>
      current ? { ...current, ...changes } : null,
    ),
    deleteHistory: jest.fn(async () => undefined),
    delete: jest.fn(async () => undefined),
  } as unknown as jest.Mocked<UsersRepository>;
  const tokens = { revoke: jest.fn() };
  const clock = new FakeClock();
  return { repo, tokens, clock, service: new UsersService(repo, tokens as never, clock) };
}

describe('UsersService', () => {
  it('returns the profile without secrets', async () => {
    const { service } = setup();
    expect(await service.getMe(1)).toEqual({
      userId: 1,
      email: 'a@b.co',
      displayName: null,
      historyConsent: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('treats a missing account as signed out', async () => {
    const { service } = setup(null);
    await expect(service.getMe(1)).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(service.updateMe(1, { displayName: 'x' })).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  it('requires at least one field', async () => {
    const { service } = setup();
    await expect(service.updateMe(1, {})).rejects.toBeInstanceOf(ValidationFailedError);
  });

  it('records the time consent was given, and clears it when withdrawn', async () => {
    const { service, repo, clock } = setup();
    await service.updateMe(1, { historyConsent: true });
    expect(repo.update).toHaveBeenCalledWith(1, {
      historyConsent: true,
      historyConsentAt: clock.now(),
    });

    const withdrawn = setup({ ...base, historyConsent: true });
    await withdrawn.service.updateMe(1, { historyConsent: false });
    expect(withdrawn.repo.update).toHaveBeenCalledWith(1, {
      historyConsent: false,
      historyConsentAt: null,
    });
  });

  it('does not touch the database when nothing changes', async () => {
    const { service, repo } = setup();
    const result = await service.updateMe(1, { historyConsent: false });
    expect(repo.update).not.toHaveBeenCalled();
    expect(result.historyConsent).toBe(false);
  });

  it('updates the display name', async () => {
    const { service, repo } = setup();
    expect((await service.updateMe(1, { displayName: 'Neo' })).displayName).toBe('Neo');
    expect(repo.update).toHaveBeenCalledWith(1, { displayName: 'Neo' });
  });

  it('fails if the account disappears during the update', async () => {
    const { service, repo } = setup();
    repo.update.mockResolvedValueOnce(null);
    await expect(service.updateMe(1, { displayName: 'x' })).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  it('deletes history, and the account together with its token', async () => {
    const { service, repo, tokens } = setup();
    await service.deleteHistory(1);
    expect(repo.deleteHistory).toHaveBeenCalledWith(1);
    const user = { userId: 1, jti: 'j', exp: 9 };
    await service.deleteMe(user);
    expect(repo.delete).toHaveBeenCalledWith(1);
    expect(tokens.revoke).toHaveBeenCalledWith(user);
  });
});
