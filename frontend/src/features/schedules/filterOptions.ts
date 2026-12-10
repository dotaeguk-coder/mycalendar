import type { Category } from '../../api/types.ts';
import { MESSAGES } from '../../lib/labels.ts';

export interface SharerOption {
  id: string;
  label: string;
  isMe: boolean;
}

// '나'를 맨 앞에 두고, 공유받는 카테고리의 소유자를 중복 없이 id 순으로 붙인다.
export function sharerOptions(me: { id: string } | null, categories: Category[]): SharerOption[] {
  const others = new Map<string, string>();
  for (const c of categories) if (!c.isMine) others.set(c.owner.id, c.owner.displayName);
  const sorted = [...others].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return [
    ...(me ? [{ id: me.id, label: MESSAGES.ME, isMe: true }] : []),
    ...sorted.map(([id, label]) => ({ id, label, isMe: false })),
  ];
}

// 기본 전체 체크 그룹: off(해제한 ID)가 비면 필터 없음([]), 아니면 체크된 ID만 보낸다.
export function checkedQuery(all: string[], off: string[]) {
  const checked = all.filter((id) => !off.includes(id));
  return {
    checked,
    ids: off.length === 0 ? [] : checked,
    none: all.length > 0 && checked.length === 0,
  };
}

// 둘 다 있고 시작 <= 종료일 때만 서버로 보낸다.
export function periodQuery(from: string, to: string): { from: string; to: string } | null {
  return from && to && from <= to ? { from, to } : null;
}
