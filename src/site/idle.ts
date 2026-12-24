const IDLE_FALLBACK_MS = 2000;

export function whenIdle(task: () => void): void {
  const schedule = () =>
    typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(task)
      : window.setTimeout(task, IDLE_FALLBACK_MS);
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
}
