import { withTransaction } from '../../db.ts';
import { AppError } from '../../http/app-error.ts';
import * as userService from '../identity/user.service.ts';
import * as scheduleService from '../scheduling/schedule.service.ts';
import * as shareRequestService from '../sharing/share-request.service.ts';

// BR-45: 한 트랜잭션에서 공유 종료 → 일정·카테고리 삭제 → 사용자 비식별화.
// shortcut: 탈퇴와 동시에 들어온 공유 요청 INSERT는 탈퇴자에게 REQUESTED 행을 남길 수 있다, 보이면 users 행 잠금 추가.
export async function deleteAccount(userId: string): Promise<void> {
  await withTransaction(async (tx) => {
    await shareRequestService.endSharesOfUser(tx, userId);
    await scheduleService.deleteAllOwnedBy(tx, userId);
    if (!(await userService.withdraw(tx, userId))) throw new AppError('AUTH_REQUIRED');
  });
}
