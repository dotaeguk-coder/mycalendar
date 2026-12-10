// BR-28, ST-21: 공유자 ID 정렬 순으로 --sharer-1부터 할당, 6개 초과는 순환
export function sharerColorVar(sharerId: string, sharerIds: string[]): string {
  const sorted = [...new Set([...sharerIds, sharerId])].sort();
  return `var(--sharer-${(sorted.indexOf(sharerId) % 6) + 1})`;
}
