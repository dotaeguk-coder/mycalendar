import { z } from 'zod';

// PA-13: 앞뒤 공백 제거 후 1~20자
export const categoryWriteSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: '카테고리 이름을 입력해 주세요.' })
    .max(20, { error: '카테고리 이름은 20자 이내여야 합니다.' }),
});

export const categoryParamsSchema = z.object({ categoryId: z.uuid() });
