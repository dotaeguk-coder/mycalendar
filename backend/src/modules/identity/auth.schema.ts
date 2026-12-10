import { z } from 'zod';

const clientType = z.enum(['WEB', 'MOBILE']).default('WEB');

export const signupSchema = z.object({
  loginId: z
    .string()
    .regex(/^[A-Za-z0-9]{4,20}$/, { error: '로그인 아이디는 영문·숫자 4~20자여야 합니다.' }),
  // bcrypt는 72바이트 초과분을 무시하므로 거부한다.
  password: z
    .string()
    .min(8, { error: '비밀번호는 8자 이상이어야 합니다.' })
    .refine((s) => Buffer.byteLength(s) <= 72, { error: '비밀번호가 너무 깁니다.' }),
  displayName: z
    .string()
    .min(1, { error: '표시 이름을 입력해 주세요.' })
    .max(20, { error: '표시 이름은 20자 이내여야 합니다.' }),
  clientType,
});

export const loginSchema = z.object({
  loginId: z.string().min(1),
  password: z.string().min(1),
  clientType,
});

// refresh·logout 공용
export const refreshSchema = z.object({ refreshToken: z.string().optional() });

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
