import { z } from 'zod';

const nonEmptyShortString = (max = 120) => z.string().trim().min(1).max(max);

export const setAuthCookieSchema = z.object({
  token: nonEmptyShortString(512),
});

export const qrLoginStartSchema = z.object({
  deviceName: z.string().trim().max(120).optional(),
});

export const qrLoginApproveSchema = z.object({
  sessionId: nonEmptyShortString(128).optional(),
  code: nonEmptyShortString(128).optional(),
  approveToken: nonEmptyShortString(256).optional(),
}).refine((val) => Boolean(val.sessionId || val.code), {
  message: 'QR oturum kimliği zorunludur.',
});

export const qrLoginCompleteSchema = z.object({
  sessionId: nonEmptyShortString(128),
  secret: nonEmptyShortString(256),
});

export const passkeyRegisterVerifySchema = z.object({
  credential: z.record(z.string(), z.unknown()).or(z.unknown()),
  friendlyName: z.string().trim().max(80).optional(),
});

export const passkeyAuthOptionsSchema = z.object({
  username: z.string().trim().max(64).optional(),
});

export const passkeyAuthVerifySchema = z.object({
  credential: z.unknown(),
  challengeId: z.string().trim().max(128).optional(),
});

export const pushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url().max(2048),
    keys: z.object({
      p256dh: nonEmptyShortString(512),
      auth: nonEmptyShortString(512),
    }),
  }),
});

export const sendRegisterEmailCodeSocketSchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta adresi girin.').max(128),
});

export const authRegisterSocketSchema = z.object({
  username: z.string().trim().min(2, 'Kullanıcı adı en az 2 karakter olmalıdır.').max(64),
  email: z.string().trim().email('Geçerli bir e-posta adresi girin.').max(128),
  password: z.string().min(6, 'Şifre en az 6 karakter olmalıdır.').max(256),
  avatar: z.string().max(4096).optional(),
  inviteCode: z.string().max(128).optional(),
  emailCode: z.string().max(32).optional(),
  challengeToken: z.string().max(512).optional(),
  challengeAnswer: z.union([z.string(), z.number()]).optional(),
  honeypot: z.string().max(256).optional(),
  acceptedTerms: z.boolean().optional(),
  acceptedTermsVersion: z.string().max(32).optional(),
});

export const authLoginSocketSchema = z.object({
  usernameOrEmail: z.string().trim().min(1, 'Kullanıcı adı veya e-posta zorunludur.').max(128),
  password: z.string().min(1, 'Şifre zorunludur.').max(256),
});

export const auth2faVerifySocketSchema = z.object({
  pending2faToken: nonEmptyShortString(256),
  code: nonEmptyShortString(32),
});

export const authTokenLoginSocketSchema = z.object({
  token: nonEmptyShortString(512),
});

export const friendUsernameSchema = z.object({
  targetUsername: nonEmptyShortString(64),
});

export const friendRequestIdSchema = z.object({
  requestId: nonEmptyShortString(128),
});
