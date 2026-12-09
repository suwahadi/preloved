import type { UserRole, UserStatus } from "@preloved/shared";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  username: string | null;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  passwordHash: string | null;
  avatarMediaId: string | null;
  vacationStartsAt: Date | null;
  vacationEndsAt: Date | null;
  ageConfirmedAt: Date | null;
  createdAt: Date;
};

export type CurrentSession = {
  id: string;
  userId: string;
  deviceId: string;
  expiresAt: Date;
  lastSeenAt: Date;
};

export type AppVariables = {
  requestId: string;
  clientIp: string;
  internalRequest: boolean;
  user: SessionUser | null;
  session: CurrentSession | null;
};

export type AppEnv = { Variables: AppVariables };

export type AuthedVariables = AppVariables & { user: SessionUser; session: CurrentSession };

export type AuthedEnv = { Variables: AuthedVariables };
