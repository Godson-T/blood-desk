import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from './format';

export function useResource(fetchData, failure, enabled = true) {
  const sequence = useRef(0);
  const [state, setState] = useState({ data: null, loading: enabled, error: '' });

  const reload = useCallback(async () => {
    if (!enabled) return;
    const revision = ++sequence.current;
    setState((previous) => ({ ...previous, loading: true, error: '' }));
    try {
      const data = await fetchData();
      if (revision === sequence.current) setState({ data, loading: false, error: '' });
    } catch (error) {
      if (revision === sequence.current) {
        setState((previous) => ({ ...previous, loading: false, error: errorMessage(error, failure) }));
      }
    }
  }, [enabled, failure, fetchData]);

  useEffect(() => {
    reload();
    return () => { sequence.current += 1; };
  }, [reload]);

  return { ...state, reload };
}
