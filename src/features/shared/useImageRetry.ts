import {useEffect, useState} from 'react';

const MAX_RETRIES = 2;

type RetryState = {
  url: string;
  retryCount: number;
  waiting: boolean;
  exhausted: boolean;
};

export function useImageRetry(baseUrl: string) {
  const [attemptState, setAttemptState] = useState<RetryState>({
    url: baseUrl,
    retryCount: 0,
    waiting: false,
    exhausted: false,
  });

  const active =
    attemptState.url === baseUrl
      ? attemptState
      : {url: baseUrl, retryCount: 0, waiting: false, exhausted: false};

  useEffect(() => {
    if (!baseUrl || !active.waiting) return undefined;
    const delayMs = active.retryCount <= 1 ? 600 : 2000;
    const timer = window.setTimeout(() => {
      setAttemptState((prev) => (prev.url === baseUrl ? {...prev, waiting: false} : prev));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [active.retryCount, active.waiting, baseUrl]);

  useEffect(() => {
    if (!baseUrl || !active.exhausted) return undefined;
    const recover = () => {
      if (document.hidden) return;
      setAttemptState({
        url: baseUrl,
        retryCount: 1,
        waiting: false,
        exhausted: false,
      });
    };
    window.addEventListener('online', recover);
    document.addEventListener('visibilitychange', recover);
    return () => {
      window.removeEventListener('online', recover);
      document.removeEventListener('visibilitychange', recover);
    };
  }, [active.exhausted, baseUrl]);

  const shownRetryCount = active.waiting ? Math.max(0, active.retryCount - 1) : active.retryCount;
  const src =
    baseUrl && shownRetryCount > 0
      ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}retry=${shownRetryCount}`
      : baseUrl;

  const onError = () => {
    if (active.retryCount < MAX_RETRIES) {
      setAttemptState({
        url: baseUrl,
        retryCount: active.retryCount + 1,
        waiting: true,
        exhausted: false,
      });
    } else {
      setAttemptState({
        url: baseUrl,
        retryCount: active.retryCount,
        waiting: false,
        exhausted: true,
      });
    }
  };

  return {src, waiting: active.waiting, exhausted: active.exhausted, onError};
}
