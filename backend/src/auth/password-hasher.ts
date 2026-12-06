import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

/** Port for password hashing: lets unit tests use a fast fake instead of real bcrypt rounds. */
export abstract class PasswordHasher {
  abstract hash(plain: string): Promise<string>;
  abstract verify(plain: string, hash: string): Promise<boolean>;
  /** Spends the same time as a real check; used for unknown e-mails to hide which accounts exist. */
  abstract verifyDummy(plain: string): Promise<void>;
}

@Injectable()
export class BcryptPasswordHasher extends PasswordHasher {
  private dummyHash?: Promise<string>;

  constructor(private readonly cost: number) {
    super();
  }

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.cost);
  }

  verify(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }

  async verifyDummy(plain: string): Promise<void> {
    this.dummyHash ??= bcrypt.hash('not-a-real-password', this.cost);
    await bcrypt.compare(plain, await this.dummyHash);
  }
}
