export interface User {
  id: string;
  loginId: string;
  displayName: string;
}
export interface AuthResponse {
  accessToken: string;
  user: User;
}
export interface LoginRequest {
  loginId: string;
  password: string;
}
export interface SignupRequest {
  loginId: string;
  password: string;
  displayName: string;
}
export type ProgressStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
export type ShareRequestStatus =
  'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELED' | 'STOPPED' | 'UNSUBSCRIBED';
export type ShareRole = 'SUBSCRIBER' | 'SHARER';
export type RecurrenceFrequency = 'YEARLY' | 'MONTHLY' | 'WEEKLY' | 'DAILY';
export interface ErrorBody {
  error: { code: string; message: string };
}
export interface UserSummary {
  id: string;
  displayName: string;
}
export interface CategoryRef {
  id: string;
  name: string;
}
export interface Category {
  id: string;
  name: string;
  isDefault: boolean;
  isMine: boolean;
  owner: UserSummary;
  scheduleCount: number | null; // 내 카테고리만 값
  isShared: boolean | null; // 내 카테고리만 값 (BR-35 경고용)
}
export interface Recurrence {
  frequency: RecurrenceFrequency;
  until: string | null;
}
export interface Schedule {
  id: string;
  title: string;
  memo: string | null;
  startAt: string;
  endAt: string;
  isAllDay: boolean;
  timeZone: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  recurrence: Recurrence | null;
  isCompleted: boolean;
  progressStatus: ProgressStatus;
  isMine: boolean;
  owner: UserSummary;
  category: CategoryRef;
  createdAt: string;
  updatedAt: string;
}
export interface Occurrence {
  scheduleId: string;
  title: string;
  startAt: string;
  endAt: string; // 종일이면 마지막 날 다음 날 00:00(배타)
  isAllDay: boolean;
  isRecurring: boolean;
  progressStatus: ProgressStatus;
  isMine: boolean;
  owner: UserSummary;
  category: CategoryRef;
}
export interface ScheduleCreateRequest {
  title: string;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay?: boolean;
  memo?: string | null;
  categoryId?: string | null;
  recurrence?: Recurrence | null;
}
export type ScheduleUpdateRequest = Partial<ScheduleCreateRequest> & { isCompleted?: boolean };

// FE-06·FE-09
export type ScheduleSort = 'startAt' | 'endAt' | 'category' | 'progressStatus';
export type SortOrder = 'asc' | 'desc';
export type ScheduleListQuery = {
  status: ProgressStatus[];
  categoryId: string[];
  sharerId: string[];
  from?: string;
  to?: string;
  sort: ScheduleSort;
  order: SortOrder;
};
export type OccurrenceFilter = { categoryId?: string[]; sharerId?: string[] };
export interface ShareRequest {
  id: string;
  role: ShareRole;
  status: ShareRequestStatus;
  message: string;
  counterpart: { id: string; loginId: string; displayName: string | null };
  sharedCategories: CategoryRef[];
  requestedAt: string;
  decidedAt: string | null;
  updatedAt: string;
}
export interface ShareRequestCreateRequest {
  loginId: string;
  message: string;
}
