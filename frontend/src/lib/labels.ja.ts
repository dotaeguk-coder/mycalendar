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
  NOT_STARTED: '未着手',
  IN_PROGRESS: '進行中',
  COMPLETED: '完了',
  OVERDUE: '遅延',
};

export const SHARE_REQUEST_STATUS_LABEL: Record<ShareRequestStatus, string> = {
  REQUESTED: 'リクエスト中',
  APPROVED: '承認済み',
  REJECTED: '拒否済み',
  CANCELED: '取り消し済み',
  STOPPED: '共有停止',
  UNSUBSCRIBED: '購読解除',
};

export const SHARE_ROLE_LABEL: Record<ShareRole, string> = {
  SUBSCRIBER: '購読者',
  SHARER: '共有者',
};

export const RECURRENCE_FREQUENCY_LABEL: Record<RecurrenceFrequency, string> = {
  YEARLY: '毎年',
  MONTHLY: '毎月',
  WEEKLY: '毎週',
  DAILY: '毎日',
};

export const MESSAGES: typeof ko.MESSAGES = {
  LOGIN_TITLE: 'スケジュール管理',
  SESSION_EXPIRED: 'もう一度ログインしてください',
  LOAD_FAILED: '読み込めませんでした',
  RETRY: '再試行',
  FORBIDDEN: '表示できない項目です',
  GO_CALENDAR: 'カレンダーへ移動',
  NETWORK_ERROR: 'サーバーに接続できません。',
  UNKNOWN_ERROR: 'リクエストを処理できませんでした。しばらくしてから再度お試しください。',
  CANCEL: 'キャンセル',
  LOGIN: 'ログイン',
  LOGGING_IN: 'ログイン中…',
  LOGIN_ID: 'ID',
  PASSWORD: 'パスワード',
  NO_ACCOUNT: 'アカウントをお持ちでないですか？',
  SIGNUP: '新規登録',
  LOGOUT: 'ログアウト',
  ACCOUNT: 'アカウント',
  MENU_CALENDAR: 'カレンダー',
  MENU_LIST: '一覧',
  MENU_SHARING: '共有',
  MENU_CATEGORIES: 'カテゴリ',
  PREV_MONTH: '前の月',
  NEXT_MONTH: '次の月',
  TODAY: '今日',
  COLOR_LEGEND: '色の凡例',
  ME: '自分',
  MONTH_EMPTY: 'この月の予定はありません',
  DAY_EMPTY: '予定はありません',
  CREATE_ON_DATE: 'この日に登録',
  MAIN_MENU: 'メインメニュー',
  USER_MENU: 'ユーザーメニュー',
  SIGNUP_SUBMIT: '登録',
  SIGNING_UP: '登録中…',
  PASSWORD_CONFIRM: 'パスワード（確認）',
  DISPLAY_NAME: '表示名',
  HAS_ACCOUNT: 'すでにアカウントをお持ちですか？',
  HINT_LOGIN_ID: '英数字4〜20文字',
  HINT_PASSWORD: '8文字以上',
  HINT_DISPLAY_NAME: '1〜20文字',
  LOGIN_ID_INVALID: 'IDは英数字4〜20文字で入力してください。',
  PASSWORD_TOO_SHORT: 'パスワードは8文字以上で入力してください。',
  PASSWORD_MISMATCH: 'パスワードが一致しません。',
  DISPLAY_NAME_REQUIRED: '表示名を入力してください。',
  DISPLAY_NAME_TOO_LONG: '表示名は20文字以内で入力してください。',
  ADD: '追加',
  SAVE: '保存',
  SAVING: '保存中…',
  DELETE: '削除',
  EDIT: '編集',
  CLOSE: '閉じる',
  CATEGORY: 'カテゴリ',
  NEW_CATEGORY: '新しいカテゴリ',
  NEW_NAME: '新しい名前',
  RENAME: '名前を変更',
  MENU: 'メニュー',
  MY_CATEGORIES: 'マイカテゴリ',
  DEFAULT_LOCKED: '変更不可',
  CATEGORY_NAME_REQUIRED: 'カテゴリ名を入力してください。',
  CATEGORY_NAME_TOO_LONG: 'カテゴリ名は20文字以内で入力してください。',
  CATEGORY_DELETE_TITLE: 'カテゴリを削除しますか？',
  CATEGORY_DELETE_DESC: '所属する予定は既定のカテゴリに移動します。',
  CATEGORY_DELETE_SHARED:
    '共有カテゴリから外れます。最後の共有カテゴリの場合、その共有は終了します。',
  CATEGORY_ADDED: 'カテゴリを追加しました',
  CATEGORY_RENAMED: '名前を変更しました',
  CATEGORY_DELETED: 'カテゴリを削除しました',
  SCHEDULE_NEW: '予定の登録',
  SCHEDULE_EDIT: '予定の編集',
  TITLE: 'タイトル',
  START_DATE: '開始日',
  START_TIME: '開始時刻',
  END_DATE: '終了日',
  END_TIME: '終了時刻',
  ALL_DAY: '終日',
  RECURRENCE: '繰り返し',
  RECURRENCE_NONE: 'なし',
  END_CONDITION: '終了条件',
  RECURRENCE_FOREVER: '無期限',
  RECURRENCE_UNTIL_OPTION: '終了日',
  UNTIL: '繰り返し終了日',
  MEMO: 'メモ',
  RECURRING_EDIT_NOTICE: '繰り返し予定はすべての回に適用されます。',
  TITLE_REQUIRED: 'タイトルを入力してください。',
  TITLE_TOO_LONG: 'タイトルは100文字以内で入力してください。',
  MEMO_TOO_LONG: 'メモは2,000文字以内で入力してください。',
  END_BEFORE_START: '終了は開始より前にできません。',
  TIME_PAIR_REQUIRED: '開始・終了時刻を両方入力してください。',
  TIME_INVALID: '時刻はHH:mm形式で入力してください。',
  DATE_INVALID: '日付が正しくありません。',
  UNTIL_BEFORE_START: '繰り返し終了日は開始日より前にできません。',
  CATEGORY_NOT_FOUND: 'カテゴリが見つかりません。',
  DATE_REQUIRED: '日付を入力してください。',
  UNTIL_REQUIRED: '繰り返し終了日を入力してください。',
  LEAVE_TITLE: '保存せずに移動しますか？',
  LEAVE: '移動する',
  SCHEDULE_SAVED: '予定を保存しました',
  SCHEDULE_DELETED: '予定を削除しました',
  SCHEDULE_DETAIL: '予定の詳細',
  PERIOD: '期間',
  NO_MEMO: 'メモなし',
  COMPLETE: '完了にする',
  UNCOMPLETE: '完了を解除',
  READ_ONLY: '閲覧のみ',
  RECURRING_ACTION_NOTICE: '編集・削除はすべての回に適用されます。',
  SCHEDULE_DELETE_TITLE: '予定を削除しますか？',
  SCHEDULE_DELETE_RECURRING: '繰り返し予定のすべての回が削除されます。',
  SCHEDULE_UNAVAILABLE: '表示できない予定です',
  LIST_TITLE: '予定一覧',
  FILTER: 'フィルター',
  FILTER_STATUS: '進行状況',
  FILTER_RESET: 'フィルターをリセット',
  SORT_BY: '並べ替え',
  SORT_ORDER: '順序',
  LIST_COMPLETE_CHECK: '完了',
  EMPTY_SCHEDULES: 'まだ予定がありません',
  EMPTY_FILTERED: '条件に合う予定がありません',
  COMPLETE_TOGGLE_FAILED: '完了状態を変更できませんでした',
  SECTION_SENT: '送信したリクエスト',
  SECTION_RECEIVED: '受信したリクエスト',
  SECTION_SHARING: '共有中',
  SECTION_SUBSCRIBED: '購読中',
  EMPTY_SENT: '送信したリクエストはありません',
  EMPTY_RECEIVED: '受信したリクエストはありません',
  EMPTY_SHARING: '共有中の相手はいません',
  EMPTY_SUBSCRIBED: '購読中の相手はいません。上から共有をリクエストしてください',
  SHARE_REQUEST_OPEN: '共有リクエストを送る',
  SHARE_LOGIN_ID: '相手のID',
  SHARE_LOGIN_ID_HINT: '大文字・小文字を区別して正確に入力してください',
  SHARE_MESSAGE: 'メッセージ',
  SHARE_SEND: 'リクエストを送る',
  SHARE_SENDING: '送信中…',
  SHARE_LOGIN_ID_REQUIRED: 'IDを入力してください。',
  SHARE_MESSAGE_REQUIRED: 'メッセージを入力してください。',
  SHARE_MESSAGE_TOO_LONG: '200文字以内にしてください。',
  SHARE_REQUEST_SENT: '共有リクエストを送信しました',
  APPROVE: '承認',
  REJECT: '拒否',
  REQUEST_APPROVE: 'リクエストを承認',
  REQUEST_REJECT: 'リクエストを拒否',
  STOP_SHARING: '共有を停止',
  UNSUBSCRIBE: '購読を解除',
  SHARED_CATEGORIES: '共有カテゴリ',
  APPROVE_CATEGORIES: '共有するカテゴリを選択',
  SHARE_CATEGORY_REQUIRED: 'カテゴリを1つ以上選択してください。',
  APPROVE_NOTICE: '承認後に作成したカテゴリは自動では共有されません',
  REJECT_TITLE: 'リクエストを拒否しますか？',
  STOP_TITLE: '共有を停止しますか？',
  STOP_DESC: '相手はあなたの予定を見られなくなります。再度共有するには新しいリクエストが必要です。',
  UNSUBSCRIBE_TITLE: '購読を解除しますか？',
  UNSUBSCRIBE_DESC: '相手の予定が表示されなくなります。再度見るには新しいリクエストが必要です。',
  SHARE_APPROVED: 'リクエストを承認しました',
  SHARE_REJECTED: 'リクエストを拒否しました',
  SHARE_STOPPED: '共有を停止しました',
  SHARE_UNSUBSCRIBED: '購読を解除しました',
  FILTER_SHARER: '共有者',
  FILTER_PERIOD: '期間',
  PERIOD_FROM: '開始日',
  PERIOD_TO: '終了日',
  PERIOD_INVALID: '終了日は開始日より前にできません。',
  VIEW_SWITCH: '表示切り替え',
  PREV_WEEK: '前の週',
  NEXT_WEEK: '次の週',
  PREV_DAY: '前の日',
  NEXT_DAY: '次の日',
  PERIOD_EMPTY: 'この期間の予定はありません',
  SCHEDULE_MOVED: '予定の期間を変更しました',
  MOVE_FAILED: '期間を変更できませんでした',
  CANCEL_REQUEST: 'リクエストを取り消す',
  CANCEL_REQUEST_TITLE: 'リクエストを取り消しますか？',
  SHARE_CANCELED: 'リクエストを取り消しました',
  REREQUEST: '再リクエスト',
  DANGER_ZONE: '危険な操作',
  WITHDRAW: '退会',
  WITHDRAW_TITLE: '退会しますか？',
  WITHDRAW_DESC:
    'すべての予定とカテゴリが削除され、すべての共有が終了します。元に戻すことはできません。',
  WITHDRAW_CONFIRM_LABEL: '確認のためIDを入力してください',
  WITHDRAW_SUBMIT: '退会',
  CHANGE_CATEGORIES: 'カテゴリを変更',
  SHARED_CATEGORIES_UPDATED: '共有カテゴリを変更しました',
  PLACEHOLDER_NOTE: 'この画面は今後実装します。',
  LANGUAGE: '言語',
};

export const ERROR_MESSAGES: Partial<Record<string, string>> = {
  AUTH_INVALID_CREDENTIALS: 'IDまたはパスワードが正しくありません。',
  AUTH_REFRESH_INVALID: 'もう一度ログインしてください',
  AUTH_REQUIRED: 'もう一度ログインしてください',
  AUTH_TOO_MANY_ATTEMPTS: 'ログイン試行回数が多すぎます。しばらくしてから再度お試しください。',
  CATEGORY_DEFAULT_LOCKED: '既定のカテゴリは変更・削除できません。',
  CATEGORY_NAME_TAKEN: '同じ名前のカテゴリがすでにあります。',
  CATEGORY_NOT_FOUND: 'カテゴリが見つかりません。',
  SCHEDULE_NOT_FOUND: '予定が見つかりません。',
  SCHEDULE_READ_ONLY: '権限がありません。',
  SHARE_CATEGORY_INVALID: '自分のカテゴリのみ選択してください。',
  SHARE_REQUEST_DUPLICATE: 'この相手とのリクエストがすでにあります。',
  SHARE_REQUEST_SELF: '自分自身にはリクエストできません。',
  SHARE_REQUEST_NOT_FOUND: 'リクエストが見つかりません。',
  SHARE_REQUEST_INVALID_STATE: 'すでに処理されたリクエストです。',
  TIMEZONE_INVALID: 'タイムゾーンが正しくありません。',
  USER_LOGIN_ID_TAKEN: 'このIDはすでに使われています。',
  USER_NOT_FOUND: '存在しないIDです。',
  VALIDATION_ERROR: '入力内容を確認してください。',
  INTERNAL_ERROR: 'リクエストを処理できませんでした。しばらくしてから再度お試しください。',
};

export function scheduleCountText(n: number): string {
  return `予定${n}件`;
}

export const WEEKDAY_LABEL: readonly string[] = ['日', '月', '火', '水', '木', '金', '土'];

export function monthTitle(month: string): string {
  const [y, m] = month.split('-');
  return `${y}年${Number(m)}月`;
}

export function dayTitle(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = WEEKDAY_LABEL[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}月${d}日（${weekday}）`;
}

export const CALENDAR_VIEW_LABEL: typeof ko.CALENDAR_VIEW_LABEL = {
  month: '月',
  week: '週',
  day: '日',
};

export function weekTitle(from: string, lastDay: string): string {
  const md = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
  return `${md(from)} ～ ${md(lastDay)}`;
}

export function dayCellLabel(date: string, n: number): string {
  return `${dayTitle(date)}、${scheduleCountText(n)}`;
}

export function moreCountText(n: number): string {
  return `+${n}件`;
}

export function moreHintText(n: number): string {
  return `予定をあと${n}件表示`;
}

export function recurrenceText(r: Recurrence): string {
  return `${RECURRENCE_FREQUENCY_LABEL[r.frequency]} · ${r.until ? `${r.until}まで` : MESSAGES.RECURRENCE_FOREVER}`;
}

export const SCHEDULE_SORT_LABEL: Record<ScheduleSort, string> = {
  startAt: '開始日時',
  endAt: '終了日時',
  category: 'カテゴリ',
  progressStatus: '進行状況',
};

export const SORT_ORDER_LABEL: Record<SortOrder, string> = {
  asc: '昇順',
  desc: '降順',
};

export function receivedBadgeLabel(n: number): string {
  return `受信したリクエスト${n}件`;
}
