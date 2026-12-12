export type UserRole = 'user' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'deleted';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  tokenType: 'access' | 'refresh';
  jti?: string;
}

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  profile: {
    title?: string;
    organization?: string;
    bio?: string;
    timezone?: string;
  };
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}
