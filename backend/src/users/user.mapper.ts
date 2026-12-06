import { UserRecord } from './users.repository';

/** `User` schema of the API. */
export interface UserDto {
  userId: number;
  email: string;
  displayName: string | null;
  historyConsent: boolean;
  createdAt: string;
}

export function toUserDto(user: UserRecord): UserDto {
  return {
    userId: user.userId,
    email: user.email,
    displayName: user.displayName,
    historyConsent: user.historyConsent,
    createdAt: user.createdAt.toISOString(),
  };
}
