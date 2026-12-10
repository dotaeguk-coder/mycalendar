import type { ProgressStatus } from '../../api/types.ts';
import { PROGRESS_STATUS_LABEL } from '../../lib/labels.ts';
import styles from './ProgressBadge.module.css';

// 진행 상태는 서버 값(BR-29)을 라벨로 보여 줄 뿐이다. 색과 글자를 함께 쓴다.
export function ProgressBadge({ status }: { status: ProgressStatus }) {
  return (
    <span className={`${styles.badge} ${styles[status]}`}>{PROGRESS_STATUS_LABEL[status]}</span>
  );
}
