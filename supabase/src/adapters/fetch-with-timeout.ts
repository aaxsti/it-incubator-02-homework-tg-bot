export function fetchWithTimeout(url: string | URL, options?: RequestInit) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(5_000) });
}
