type FetchRetryOptions = {
  attempts?: number;
  delaysMs?: readonly number[];
  signal?: AbortSignal;
};

function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

function delay(ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Retries idempotent POST writes briefly so transient failures do not leave
 * client state out of sync. A newer operation aborts the previous signal.
 */
export async function fetchOkWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: FetchRetryOptions = {},
): Promise<Response> {
  const attempts = Math.max(1, options.attempts ?? 3);
  const delays = options.delaysMs ?? [300, 800];
  const signal = options.signal ?? init?.signal ?? undefined;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (signal?.aborted) throw abortError();
    let response: Response | null = null;
    try {
      response = await window.fetch(input, signal ? {...init, signal} : init);
    } catch (err) {
      if (signal?.aborted) throw abortError();
      lastError = err;
    }
    if (signal?.aborted) throw abortError();
    if (response) {
      if (response.ok) return response;
      lastError = new Error(`HTTP ${response.status}`);
      const retryable =
        response.status >= 500 || response.status === 408 || response.status === 429;
      if (!retryable) break;
    }
    if (attempt < attempts - 1) {
      const waitMs = delays[Math.min(attempt, delays.length - 1)] ?? 0;
      if (waitMs > 0) await delay(waitMs);
    }
    if (signal?.aborted) throw abortError();
  }

  throw lastError instanceof Error ? lastError : new Error('request failed');
}
