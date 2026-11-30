import { useState, useEffect, useRef, useCallback } from 'react';
import { useSyncReporter } from '../components/layout/AppShell';

/**
 * Clinical safe-polling hook. Keeps cached data visible on temporary
 * network blips and flags stale status instead of blanking the screen.
 */
export function usePolling(fetchFunction, intervalMs = 5000, isEnabled = true) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStale, setIsStale] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const { setSyncMeta } = useSyncReporter();

  const fetchFunctionRef = useRef(fetchFunction);
  useEffect(() => {
    fetchFunctionRef.current = fetchFunction;
  }, [fetchFunction]);

  const executePoll = useCallback(async () => {
    try {
      const result = await fetchFunctionRef.current();
      setData(result);
      setError(null);
      setIsStale(false);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err);
      setIsStale(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isEnabled) return undefined;
    executePoll();
    const timerId = setInterval(executePoll, intervalMs);
    return () => clearInterval(timerId);
  }, [intervalMs, isEnabled, executePoll]);

  useEffect(() => {
    setSyncMeta({ isStale, lastUpdated, onRefresh: executePoll });
  }, [isStale, lastUpdated, executePoll, setSyncMeta]);

  return {
    data,
    error,
    isLoading,
    isStale,
    lastUpdated,
    refetch: executePoll,
  };
}
