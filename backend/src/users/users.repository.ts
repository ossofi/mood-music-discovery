export interface UserRecord {
  userId: number;
  email: string;
  displayName: string | null;
  historyConsent: boolean;
  isActive: boolean;
  createdAt: Date;
}

export interface UserWithHash extends UserRecord {
  passwordHash: string;
}

export interface NewUser {
  email: string;
  passwordHash: string;
  displayName: string | null;
  historyConsent: boolean;
  historyConsentAt: Date | null;
}

export interface UserChanges {
  displayName?: string;
  historyConsent?: boolean;
  historyConsentAt?: Date | null;
}

/** Persistence port for accounts (Dependency Inversion: services never see TypeORM). */
export abstract class UsersRepository {
  /** Throws EmailAlreadyRegisteredError when the e-mail is taken (unique constraint). */
  abstract create(user: NewUser): Promise<UserRecord>;
  abstract findById(userId: number): Promise<UserRecord | null>;
  abstract findByEmailWithHash(email: string): Promise<UserWithHash | null>;
  abstract update(userId: number, changes: UserChanges): Promise<UserRecord | null>;
  abstract deleteHistory(userId: number): Promise<void>;
  abstract delete(userId: number): Promise<void>;
}
