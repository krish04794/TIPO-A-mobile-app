import type { Status } from '../types';

export const STATUS_LABEL: Record<Status, string> = {
  upcoming: 'Upcoming',
  open: 'Open',
  closed: 'Closed',
  listed: 'Listed',
};

export default function StatusBadge({ status, title }: { status: Status; title?: string }) {
  return <span className={`status status-${status}`} title={title}><i />{STATUS_LABEL[status]}</span>;
}
