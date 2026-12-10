import type {
  ProgressStatus,
  Recurrence,
  RecurrenceFrequency,
  ShareRequestStatus,
  ShareRole,
  ScheduleSort,
  SortOrder,
} from '../api/types.ts';
import type * as ko from './labels.ko.ts';

export const PROGRESS_STATUS_LABEL: Record<ProgressStatus, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  OVERDUE: 'Overdue',
};

export const SHARE_REQUEST_STATUS_LABEL: Record<ShareRequestStatus, string> = {
  REQUESTED: 'Requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELED: 'Canceled',
  STOPPED: 'Sharing stopped',
  UNSUBSCRIBED: 'Unsubscribed',
};

export const SHARE_ROLE_LABEL: Record<ShareRole, string> = {
  SUBSCRIBER: 'Subscriber',
  SHARER: 'Sharer',
};

export const RECURRENCE_FREQUENCY_LABEL: Record<RecurrenceFrequency, string> = {
  YEARLY: 'Yearly',
  MONTHLY: 'Monthly',
  WEEKLY: 'Weekly',
  DAILY: 'Daily',
};

export const MESSAGES: typeof ko.MESSAGES = {
  LOGIN_TITLE: 'Schedule Manager',
  SESSION_EXPIRED: 'Please log in again',
  LOAD_FAILED: 'Failed to load',
  RETRY: 'Retry',
  FORBIDDEN: 'You cannot view this item',
  GO_CALENDAR: 'Go to calendar',
  NETWORK_ERROR: 'Cannot connect to the server.',
  UNKNOWN_ERROR: 'Something went wrong. Please try again later.',
  CANCEL: 'Cancel',
  LOGIN: 'Log in',
  LOGGING_IN: 'Logging in…',
  LOGIN_ID: 'Login ID',
  PASSWORD: 'Password',
  NO_ACCOUNT: "Don't have an account?",
  SIGNUP: 'Sign up',
  LOGOUT: 'Log out',
  ACCOUNT: 'Account',
  MENU_CALENDAR: 'Calendar',
  MENU_LIST: 'List',
  MENU_SHARING: 'Sharing',
  MENU_CATEGORIES: 'Categories',
  PREV_MONTH: 'Previous month',
  NEXT_MONTH: 'Next month',
  TODAY: 'Today',
  COLOR_LEGEND: 'Color legend',
  ME: 'Me',
  MONTH_EMPTY: 'No schedules this month',
  DAY_EMPTY: 'No schedules',
  CREATE_ON_DATE: 'Add on this date',
  MAIN_MENU: 'Main menu',
  USER_MENU: 'User menu',
  SIGNUP_SUBMIT: 'Sign up',
  SIGNING_UP: 'Signing up…',
  PASSWORD_CONFIRM: 'Confirm password',
  DISPLAY_NAME: 'Display name',
  HAS_ACCOUNT: 'Already have an account?',
  HINT_LOGIN_ID: '4–20 letters or digits',
  HINT_PASSWORD: 'At least 8 characters',
  HINT_DISPLAY_NAME: '1–20 characters',
  LOGIN_ID_INVALID: 'Login ID must be 4–20 letters or digits.',
  PASSWORD_TOO_SHORT: 'Password must be at least 8 characters.',
  PASSWORD_MISMATCH: 'Passwords do not match.',
  DISPLAY_NAME_REQUIRED: 'Please enter a display name.',
  DISPLAY_NAME_TOO_LONG: 'Display name must be 20 characters or fewer.',
  ADD: 'Add',
  SAVE: 'Save',
  SAVING: 'Saving…',
  DELETE: 'Delete',
  EDIT: 'Edit',
  CLOSE: 'Close',
  CATEGORY: 'Category',
  NEW_CATEGORY: 'New category',
  NEW_NAME: 'New name',
  RENAME: 'Rename',
  MENU: 'Menu',
  MY_CATEGORIES: 'My categories',
  DEFAULT_LOCKED: 'Locked',
  CATEGORY_NAME_REQUIRED: 'Please enter a category name.',
  CATEGORY_NAME_TOO_LONG: 'Category name must be 20 characters or fewer.',
  CATEGORY_DELETE_TITLE: 'Delete this category?',
  CATEGORY_DELETE_DESC: 'Its schedules will move to the default category.',
  CATEGORY_DELETE_SHARED:
    'It will be removed from shared categories. If it is the last shared category, that sharing ends.',
  CATEGORY_ADDED: 'Category added',
  CATEGORY_RENAMED: 'Category renamed',
  CATEGORY_DELETED: 'Category deleted',
  SCHEDULE_NEW: 'New schedule',
  SCHEDULE_EDIT: 'Edit schedule',
  TITLE: 'Title',
  START_DATE: 'Start date',
  START_TIME: 'Start time',
  END_DATE: 'End date',
  END_TIME: 'End time',
  ALL_DAY: 'All day',
  RECURRENCE: 'Repeat',
  RECURRENCE_NONE: 'None',
  END_CONDITION: 'Ends',
  RECURRENCE_FOREVER: 'Never ends',
  RECURRENCE_UNTIL_OPTION: 'On date',
  UNTIL: 'Repeat until',
  MEMO: 'Memo',
  RECURRING_EDIT_NOTICE: 'Changes apply to all occurrences of a recurring schedule.',
  TITLE_REQUIRED: 'Please enter a title.',
  TITLE_TOO_LONG: 'Title must be 100 characters or fewer.',
  MEMO_TOO_LONG: 'Memo must be 2,000 characters or fewer.',
  END_BEFORE_START: 'End cannot be earlier than start.',
  TIME_PAIR_REQUIRED: 'Enter both start and end times.',
  TIME_INVALID: 'Time must be in HH:mm format.',
  DATE_INVALID: 'Invalid date.',
  UNTIL_BEFORE_START: 'Repeat end date cannot be earlier than the start date.',
  CATEGORY_NOT_FOUND: 'Category not found.',
  DATE_REQUIRED: 'Please enter a date.',
  UNTIL_REQUIRED: 'Please enter a repeat end date.',
  LEAVE_TITLE: 'Leave without saving?',
  LEAVE: 'Leave',
  SCHEDULE_SAVED: 'Schedule saved',
  SCHEDULE_DELETED: 'Schedule deleted',
  SCHEDULE_DETAIL: 'Schedule details',
  PERIOD: 'Period',
  NO_MEMO: 'No memo',
  COMPLETE: 'Mark complete',
  UNCOMPLETE: 'Mark incomplete',
  READ_ONLY: 'Read only',
  RECURRING_ACTION_NOTICE: 'Edit and delete apply to all occurrences.',
  SCHEDULE_DELETE_TITLE: 'Delete this schedule?',
  SCHEDULE_DELETE_RECURRING: 'All occurrences of this recurring schedule will be deleted.',
  SCHEDULE_UNAVAILABLE: 'You cannot view this schedule',
  LIST_TITLE: 'Schedules',
  FILTER: 'Filter',
  FILTER_STATUS: 'Status',
  FILTER_RESET: 'Reset filters',
  SORT_BY: 'Sort by',
  SORT_ORDER: 'Order',
  LIST_COMPLETE_CHECK: 'Completed',
  EMPTY_SCHEDULES: 'No schedules yet',
  EMPTY_FILTERED: 'No schedules match the filters',
  COMPLETE_TOGGLE_FAILED: 'Could not change completion',
  SECTION_SENT: 'Sent requests',
  SECTION_RECEIVED: 'Received requests',
  SECTION_SHARING: 'Sharing with',
  SECTION_SUBSCRIBED: 'Subscribed to',
  EMPTY_SENT: 'No sent requests',
  EMPTY_RECEIVED: 'No received requests',
  EMPTY_SHARING: 'You are not sharing with anyone',
  EMPTY_SUBSCRIBED: 'You are not subscribed to anyone. Send a share request above',
  SHARE_REQUEST_OPEN: 'Send share request',
  SHARE_LOGIN_ID: "Recipient's login ID",
  SHARE_LOGIN_ID_HINT: 'Case-sensitive; enter it exactly',
  SHARE_MESSAGE: 'Message',
  SHARE_SEND: 'Send request',
  SHARE_SENDING: 'Sending…',
  SHARE_LOGIN_ID_REQUIRED: 'Please enter a login ID.',
  SHARE_MESSAGE_REQUIRED: 'Please enter a message.',
  SHARE_MESSAGE_TOO_LONG: 'Please keep it within 200 characters.',
  SHARE_REQUEST_SENT: 'Share request sent',
  APPROVE: 'Approve',
  REJECT: 'Reject',
  REQUEST_APPROVE: 'Approve request',
  REQUEST_REJECT: 'Reject request',
  STOP_SHARING: 'Stop sharing',
  UNSUBSCRIBE: 'Unsubscribe',
  SHARED_CATEGORIES: 'Shared categories',
  APPROVE_CATEGORIES: 'Choose categories to share',
  SHARE_CATEGORY_REQUIRED: 'Select at least one category.',
  APPROVE_NOTICE: 'Categories created after approval are not shared automatically',
  REJECT_TITLE: 'Reject this request?',
  STOP_TITLE: 'Stop sharing?',
  STOP_DESC: 'They will no longer see your schedules. Sharing again requires a new request.',
  UNSUBSCRIBE_TITLE: 'Unsubscribe?',
  UNSUBSCRIBE_DESC:
    'You will no longer see their schedules. Seeing them again requires a new request.',
  SHARE_APPROVED: 'Request approved',
  SHARE_REJECTED: 'Request rejected',
  SHARE_STOPPED: 'Sharing stopped',
  SHARE_UNSUBSCRIBED: 'Unsubscribed',
  FILTER_SHARER: 'Sharer',
  FILTER_PERIOD: 'Period',
  PERIOD_FROM: 'From',
  PERIOD_TO: 'To',
  PERIOD_INVALID: 'End date cannot be earlier than start date.',
  VIEW_SWITCH: 'Switch view',
  PREV_WEEK: 'Previous week',
  NEXT_WEEK: 'Next week',
  PREV_DAY: 'Previous day',
  NEXT_DAY: 'Next day',
  PERIOD_EMPTY: 'No schedules in this period',
  SCHEDULE_MOVED: 'Schedule period changed',
  MOVE_FAILED: 'Could not change the period',
  CANCEL_REQUEST: 'Cancel request',
  CANCEL_REQUEST_TITLE: 'Cancel this request?',
  SHARE_CANCELED: 'Request canceled',
  REREQUEST: 'Request again',
  DANGER_ZONE: 'Danger zone',
  WITHDRAW: 'Delete account',
  WITHDRAW_TITLE: 'Delete your account?',
  WITHDRAW_DESC:
    'All schedules and categories will be deleted and all sharing will end. This cannot be undone.',
  WITHDRAW_CONFIRM_LABEL: 'Enter your login ID to confirm',
  WITHDRAW_SUBMIT: 'Delete',
  CHANGE_CATEGORIES: 'Change categories',
  SHARED_CATEGORIES_UPDATED: 'Shared categories updated',
  PLACEHOLDER_NOTE: 'This screen will be implemented later.',
  LANGUAGE: 'Language',
};

export const ERROR_MESSAGES: Partial<Record<string, string>> = {
  AUTH_INVALID_CREDENTIALS: 'Login ID or password is incorrect.',
  AUTH_REFRESH_INVALID: 'Please log in again',
  AUTH_REQUIRED: 'Please log in again',
  AUTH_TOO_MANY_ATTEMPTS: 'Too many login attempts. Please try again later.',
  CATEGORY_DEFAULT_LOCKED: 'The default category cannot be changed or deleted.',
  CATEGORY_NAME_TAKEN: 'A category with this name already exists.',
  CATEGORY_NOT_FOUND: 'Category not found.',
  SCHEDULE_NOT_FOUND: 'Schedule not found.',
  SCHEDULE_READ_ONLY: 'You do not have permission.',
  SHARE_CATEGORY_INVALID: 'Select only your own categories.',
  SHARE_REQUEST_DUPLICATE: 'A request with this user already exists.',
  SHARE_REQUEST_SELF: 'You cannot send a request to yourself.',
  SHARE_REQUEST_NOT_FOUND: 'Request not found.',
  SHARE_REQUEST_INVALID_STATE: 'This request has already been processed.',
  TIMEZONE_INVALID: 'Invalid time zone.',
  USER_LOGIN_ID_TAKEN: 'This login ID is already in use.',
  USER_NOT_FOUND: 'This login ID does not exist.',
  VALIDATION_ERROR: 'Please check your input.',
  INTERNAL_ERROR: 'Something went wrong. Please try again later.',
};

export function scheduleCountText(n: number): string {
  return n === 1 ? '1 schedule' : `${n} schedules`;
}

export const WEEKDAY_LABEL: readonly string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function monthTitle(month: string): string {
  const [y, m] = month.split('-');
  return `${MONTH_SHORT[Number(m) - 1]} ${y}`;
}

export function dayTitle(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = WEEKDAY_LABEL[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${MONTH_SHORT[m - 1]} ${d}`;
}

export const CALENDAR_VIEW_LABEL: typeof ko.CALENDAR_VIEW_LABEL = {
  month: 'Month',
  week: 'Week',
  day: 'Day',
};

export function weekTitle(from: string, lastDay: string): string {
  const md = (d: string) => `${MONTH_SHORT[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;
  return `${md(from)} – ${md(lastDay)}`;
}

export function dayCellLabel(date: string, n: number): string {
  return `${dayTitle(date)}, ${scheduleCountText(n)}`;
}

export function moreCountText(n: number): string {
  return `+${n}`;
}

export function moreHintText(n: number): string {
  return `Show ${n} more`;
}

export function recurrenceText(r: Recurrence): string {
  return `${RECURRENCE_FREQUENCY_LABEL[r.frequency]} · ${r.until ? `until ${r.until}` : MESSAGES.RECURRENCE_FOREVER}`;
}

export const SCHEDULE_SORT_LABEL: Record<ScheduleSort, string> = {
  startAt: 'Start',
  endAt: 'End',
  category: 'Category',
  progressStatus: 'Status',
};

export const SORT_ORDER_LABEL: Record<SortOrder, string> = {
  asc: 'Ascending',
  desc: 'Descending',
};

export function receivedBadgeLabel(n: number): string {
  return `${n} received requests`;
}
