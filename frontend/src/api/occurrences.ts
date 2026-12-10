import { apiFetch } from './client.ts';
import type { Occurrence, OccurrenceFilter } from './types.ts';

// 서버가 반복 일정을 회차로 전개해 준다(L-14). from~to는 YYYY-MM-DD, 최대 42일.
export async function listOccurrences(
  from: string,
  to: string,
  filter: OccurrenceFilter = {},
  signal?: AbortSignal,
): Promise<Occurrence[]> {
  const body = await apiFetch<{ occurrences: Occurrence[] }>('/occurrences', {
    query: { from, to, ...filter },
    signal,
  });
  return body.occurrences;
}
