import { z } from 'zod';

// shortcut: JS \S와 PG [[:space:]]의 공백 집합이 달라 DB CHECK(23514)가 먼저 걸릴 수 있다, 보이면 400으로 변환.
export const createShareRequestSchema = z.object({
  loginId: z.string().min(1),
  message: z
    .string()
    .refine((s) => /\S/u.test(s), { error: '메시지를 입력해 주세요.' })
    .refine((s) => [...s].length <= 200, { error: '200자 이내로 줄여 주세요.' }), // PA-14 코드 포인트, trim 안 함
});

// BE-15가 재사용
export const sharedCategoriesSchema = z.object({
  sharedCategoryIds: z
    .array(z.uuid())
    .min(1, { error: '카테고리를 1개 이상 선택해 주세요.' })
    .refine((a) => new Set(a).size === a.length, { error: '중복된 카테고리가 있습니다.' }),
});

export const shareRequestParamsSchema = z.object({ shareRequestId: z.uuid() });
