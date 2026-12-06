/** The signed-in caller, attached to the request by JwtAuthGuard. */
export interface AuthenticatedUser {
  userId: number;
  jti: string;
  /** Token expiry, epoch seconds. */
  exp: number;
}

export interface AccessToken {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}
