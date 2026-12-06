import { JwtService } from '@nestjs/jwt';
import { FakeClock } from '../testing';
import { AppConfig } from '../config/app-config';
import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  RateLimitedError,
  TokenExpiredError,
  UnauthenticatedError,
  ValidationFailedError,
} from '../common/errors';
import { NewUser, UserWithHash, UsersRepository } from '../users/users.repository';
import { AuthService } from './auth.service';
import { extractBearerToken, JwtAuthGuard } from './jwt-auth.guard';
import { LoginAttempts } from './login-attempts';
import { BcryptPasswordHasher, PasswordHasher } from './password-hasher';
import { TokenDenylist } from './token-denylist';
import { TokenService } from './token.service';

const config = { jwt: { secret: 's'.repeat(40), expiresInSeconds: 3600 } } as AppConfig;

class FakeHasher extends PasswordHasher {
  hash = async (plain: string) => `hash:${plain}`;
  verify = async (plain: string, hash: string) => hash === `hash:${plain}`;
  verifyDummy = jest.fn(async () => undefined);
}

class FakeUsers extends UsersRepository {
  rows: UserWithHash[] = [];
  async create(user: NewUser) {
    if (this.rows.some((r) => r.email === user.email)) throw new EmailAlreadyRegisteredError();
    const row = {
      ...user,
      userId: this.rows.length + 1,
      isActive: true,
      createdAt: new Date('2026-01-01'),
    };
    this.rows.push(row);
    return row;
  }
  findById = jest.fn();
  findByEmailWithHash = async (email: string) => this.rows.find((r) => r.email === email) ?? null;
  update = jest.fn();
  deleteHistory = jest.fn();
  delete = jest.fn();
}

function setup() {
  const clock = new FakeClock();
  const users = new FakeUsers();
  const hasher = new FakeHasher();
  const denylist = new TokenDenylist(clock);
  const jwt = new JwtService({ secret: config.jwt.secret, signOptions: { algorithm: 'HS256' } });
  const tokens = new TokenService(jwt, denylist, config);
  const attempts = new LoginAttempts(clock);
  const auth = new AuthService(users, hasher, tokens, attempts);
  return { clock, users, hasher, denylist, jwt, tokens, attempts, auth };
}

describe('AuthService', () => {
  it('registers with a normalised e-mail, hashes the password and returns a token', async () => {
    const { auth, users } = setup();
    const result = await auth.register({
      email: '  Neo@Matrix.COM ',
      password: 'correct-horse-battery',
      displayName: 'Neo',
    });
    expect(result).toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: { email: 'neo@matrix.com', displayName: 'Neo', historyConsent: false },
    });
    expect(users.rows[0]?.passwordHash).toBe('hash:correct-horse-battery');
    expect(JSON.stringify(result)).not.toContain('hash:');
  });

  it('refuses passwords longer than 72 bytes (bcrypt would truncate them)', async () => {
    const { auth } = setup();
    await expect(
      auth.register({ email: 'a@b.co', password: 'é'.repeat(40) }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });

  it('reports a duplicate e-mail', async () => {
    const { auth } = setup();
    await auth.register({ email: 'a@b.co', password: 'correct-horse-battery' });
    await expect(
      auth.register({ email: 'A@B.co', password: 'correct-horse-battery' }),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
  });

  it('signs in with the right password', async () => {
    const { auth } = setup();
    await auth.register({ email: 'a@b.co', password: 'correct-horse-battery' });
    const result = await auth.login({ email: ' A@b.co', password: 'correct-horse-battery' });
    expect(result.accessToken.split('.')).toHaveLength(3);
  });

  it('gives the same error for a wrong password and an unknown user, and spends hashing time on both', async () => {
    const { auth, hasher } = setup();
    await auth.register({ email: 'a@b.co', password: 'correct-horse-battery' });
    await expect(auth.login({ email: 'a@b.co', password: 'wrong' })).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    await expect(auth.login({ email: 'ghost@b.co', password: 'wrong' })).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    expect(hasher.verifyDummy).toHaveBeenCalledTimes(1);
  });

  it('does not sign in a deactivated account', async () => {
    const { auth, users } = setup();
    await auth.register({ email: 'a@b.co', password: 'correct-horse-battery' });
    users.rows[0]!.isActive = false;
    await expect(
      auth.login({ email: 'a@b.co', password: 'correct-horse-battery' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('locks after 5 failures, even for the right password, until the window ends', async () => {
    const { auth, clock } = setup();
    await auth.register({ email: 'a@b.co', password: 'correct-horse-battery' });
    for (let i = 0; i < 5; i++)
      await expect(auth.login({ email: 'a@b.co', password: 'bad' })).rejects.toBeInstanceOf(
        InvalidCredentialsError,
      );

    const locked = await auth
      .login({ email: 'a@b.co', password: 'correct-horse-battery' })
      .catch((e: unknown) => e);
    expect(locked).toBeInstanceOf(RateLimitedError);
    expect((locked as RateLimitedError).headers['Retry-After']).toBe('900');

    clock.advance(600);
    expect(
      (
        (await auth
          .login({ email: 'a@b.co', password: 'x' })
          .catch((e: unknown) => e)) as RateLimitedError
      ).retryAfterSeconds,
    ).toBe(300);

    clock.advance(301);
    await expect(
      auth.login({ email: 'a@b.co', password: 'correct-horse-battery' }),
    ).resolves.toBeDefined();
  });

  it('a successful sign-in resets the failure counter', async () => {
    const { auth } = setup();
    await auth.register({ email: 'a@b.co', password: 'correct-horse-battery' });
    for (let i = 0; i < 4; i++)
      await auth.login({ email: 'a@b.co', password: 'bad' }).catch(() => undefined);
    await auth.login({ email: 'a@b.co', password: 'correct-horse-battery' });
    for (let i = 0; i < 4; i++)
      await auth.login({ email: 'a@b.co', password: 'bad' }).catch(() => undefined);
    await expect(
      auth.login({ email: 'a@b.co', password: 'correct-horse-battery' }),
    ).resolves.toBeDefined();
  });
});

describe('TokenService', () => {
  it('issues tokens that authenticate and can be revoked', async () => {
    const { tokens } = setup();
    const { accessToken } = await tokens.issue(7);
    const user = await tokens.authenticate(accessToken);
    expect(user.userId).toBe(7);
    tokens.revoke(user);
    await expect(tokens.authenticate(accessToken)).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it('rejects garbage, tokens signed with another key and tokens without subject', async () => {
    const { tokens } = setup();
    await expect(tokens.authenticate('garbage')).rejects.toBeInstanceOf(UnauthenticatedError);
    const foreign = await new JwtService({ secret: 'z'.repeat(40) }).signAsync(
      {},
      { subject: '1', jwtid: 'j', expiresIn: 60 },
    );
    await expect(tokens.authenticate(foreign)).rejects.toBeInstanceOf(UnauthenticatedError);
    const noSubject = await new JwtService({ secret: config.jwt.secret }).signAsync(
      {},
      { jwtid: 'j', expiresIn: 60 },
    );
    await expect(tokens.authenticate(noSubject)).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it('rejects the "none" algorithm', async () => {
    const { tokens } = setup();
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forged = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1', jti: 'x', exp: 9999999999 })}.`;
    await expect(tokens.authenticate(forged)).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it('reports an expired token separately', async () => {
    const { tokens, jwt } = setup();
    const expired = await jwt.signAsync({}, { subject: '1', jwtid: 'j', expiresIn: -10 });
    await expect(tokens.authenticate(expired)).rejects.toBeInstanceOf(TokenExpiredError);
  });
});

describe('TokenDenylist', () => {
  it('forgets revoked tokens once they would have expired', () => {
    const clock = new FakeClock();
    const list = new TokenDenylist(clock);
    const nowSeconds = clock.now().getTime() / 1000;
    list.revoke('old', nowSeconds + 10);
    expect(list.isRevoked('old')).toBe(true);
    clock.advance(20);
    list.revoke('new', nowSeconds + 1000);
    expect(list.isRevoked('old')).toBe(false);
    expect(list.isRevoked('new')).toBe(true);
  });
});

describe('JwtAuthGuard', () => {
  const contextFor = (headers: Record<string, string>, isPublic = false) => {
    const request: { headers: Record<string, string>; user?: unknown } = { headers };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => undefined,
      getClass: () => undefined,
    };
    const reflector = { getAllAndOverride: () => isPublic };
    return { request, context: context as never, reflector: reflector as never };
  };

  it('lets public endpoints through without a token', async () => {
    const { context, reflector } = contextFor({}, true);
    await expect(new JwtAuthGuard(reflector, setup().tokens).canActivate(context)).resolves.toBe(
      true,
    );
  });

  it('requires a bearer token elsewhere and attaches the user', async () => {
    const { tokens } = setup();
    const { context, reflector, request } = contextFor({});
    await expect(new JwtAuthGuard(reflector, tokens).canActivate(context)).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );

    const { accessToken } = await tokens.issue(3);
    const ok = contextFor({ authorization: `Bearer ${accessToken}` });
    await expect(new JwtAuthGuard(ok.reflector, tokens).canActivate(ok.context)).resolves.toBe(
      true,
    );
    expect(ok.request.user).toMatchObject({ userId: 3 });
    expect(request.user).toBeUndefined();
  });

  it('parses the Authorization header strictly', () => {
    expect(extractBearerToken('Bearer abc')).toBe('abc');
    expect(extractBearerToken('bearer abc')).toBe('abc');
    for (const bad of [undefined, '', 'Basic abc', 'Bearer', 'Bearer a b'])
      expect(extractBearerToken(bad)).toBeUndefined();
  });
});

describe('BcryptPasswordHasher', () => {
  it('hashes with bcrypt and verifies', async () => {
    const hasher = new BcryptPasswordHasher(4);
    const hash = await hasher.hash('secret-password');
    expect(hash).toMatch(/^\$2[aby]\$04\$/);
    await expect(hasher.verify('secret-password', hash)).resolves.toBe(true);
    await expect(hasher.verify('other', hash)).resolves.toBe(false);
    await expect(hasher.verifyDummy('x')).resolves.toBeUndefined();
    await expect(hasher.verifyDummy('y')).resolves.toBeUndefined(); // reuses the cached dummy hash
  });
});
