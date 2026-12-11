import { useWatchlist } from '../lib/store';
import Icon from './Icon';

export default function WatchStar({ id }: { id: number }) {
  const [list, setList] = useWatchlist();
  const on = list.includes(id);
  return (
    <button
      className={`star${on ? ' on' : ''}`}
      aria-pressed={on}
      aria-label={on ? 'Remove from watchlist' : 'Add to watchlist'}
      title={on ? 'Remove from watchlist' : 'Add to watchlist'}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setList(on ? list.filter((x) => x !== id) : [...list, id]);
      }}
    >
      <Icon name="star" size={15} fill={on} />
    </button>
  );
}
