import type { ShareRequest } from '../../api/types.ts';

export interface GroupedShareRequests {
  sent: ShareRequest[];
  received: ShareRequest[];
  sharing: ShareRequest[];
  subscribed: ShareRequest[];
}

export const isReceived = (r: ShareRequest) => r.role === 'SHARER' && r.status === 'REQUESTED';

// PA-09: 4구역 분류. 서버 순서를 유지하고, 그 밖의 상태(중지·해지 등)는 표시하지 않는다.
export function groupShareRequests(list: ShareRequest[]): GroupedShareRequests {
  const g: GroupedShareRequests = { sent: [], received: [], sharing: [], subscribed: [] };
  for (const r of list) {
    if (r.role === 'SUBSCRIBER') {
      if (r.status === 'APPROVED') g.subscribed.push(r);
      else if (r.status === 'REQUESTED' || r.status === 'REJECTED' || r.status === 'CANCELED') {
        g.sent.push(r);
      }
    } else if (r.status === 'REQUESTED') g.received.push(r);
    else if (r.status === 'APPROVED') g.sharing.push(r);
  }
  return g;
}

export function counterpartLabel(c: ShareRequest['counterpart']): string {
  return c.displayName ? `${c.displayName}(${c.loginId})` : c.loginId;
}
