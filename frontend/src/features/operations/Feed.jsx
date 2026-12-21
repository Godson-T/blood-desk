import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../shared/api';
import { Empty, Panel, Tag } from '../../shared/ui';

export function useAlertFeed(onChange) {
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('Connecting');

  useEffect(() => {
    const stream = new EventSource(`${API_BASE_URL}/api/events`);
    let sequence = 0;
    let refreshTimer;
    stream.onopen = () => setStatus('Connected');
    stream.onerror = () => setStatus('Reconnecting');
    stream.onmessage = ({ data }) => {
      try {
        const event = JSON.parse(data);
        const id = ++sequence;
        setEvents((previous) => [{ ...event, id }, ...previous].slice(0, 12));
        if (refreshTimer === undefined) {
          refreshTimer = window.setTimeout(() => {
            refreshTimer = undefined;
            onChange();
          }, 250);
        }
      } catch {
        // Malformed events cannot update facility data.
      }
    };
    return () => {
      window.clearTimeout(refreshTimer);
      stream.close();
    };
  }, [onChange]);

  return { events, status };
}

export function Feed({ feed }) {
  return <Panel title="Alert feed" actions={<Tag tone={feed.status === 'Connected' ? 'success' : 'neutral'}>{feed.status}</Tag>}>
    {feed.events.length ? <ul className="feed-list" aria-live="polite">{feed.events.map((event) => (
      <li key={event.id}><strong>{event.title}</strong><p>{event.message}</p></li>
    ))}</ul> : <Empty title="No live events received" />}
  </Panel>;
}
