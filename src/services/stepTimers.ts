/**
 * Idea 16b: step timers that keep running when you move to the next step, so several can run
 * at once (rice on one burner, onions on another). A tiny module-level store; the pure helpers
 * are what Jest tests.
 */
export type StepTimerState = {
  id: string;
  label: string;
  seconds: number;
  /** Epoch ms when it finishes while running; null when paused or not started. */
  endsAt: number | null;
  /** Seconds left while paused or not started. */
  pausedLeft: number;
  /** The alarm has already rung. */
  rung: boolean;
};

export const leftSeconds = (t: StepTimerState, now: number): number => (t.endsAt == null ? t.pausedLeft : Math.max(0, Math.ceil((t.endsAt - now) / 1000)));
export const isRunning = (t: StepTimerState) => t.endsAt != null;
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function startTimer(list: StepTimerState[], id: string, label: string, seconds: number, now: number): StepTimerState[] {
  const have = list.find((t) => t.id === id);
  const left = have ? leftSeconds(have, now) : seconds;
  const next: StepTimerState = { id, label, seconds, endsAt: now + left * 1000, pausedLeft: left, rung: false };
  return have ? list.map((t) => (t.id === id ? next : t)) : [...list, next];
}

export function pauseTimer(list: StepTimerState[], id: string, now: number): StepTimerState[] {
  return list.map((t) => (t.id === id && t.endsAt != null ? { ...t, pausedLeft: leftSeconds(t, now), endsAt: null } : t));
}

export const removeTimer = (list: StepTimerState[], id: string) => list.filter((t) => t.id !== id);

/** Timers that have just reached zero and not rung yet. */
export const dueTimers = (list: StepTimerState[], now: number) => list.filter((t) => t.endsAt != null && !t.rung && leftSeconds(t, now) === 0);

// ----------------------------------------------------------------- store
let timers: StepTimerState[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export const getTimers = () => timers;
export const setTimers = (next: StepTimerState[]) => {
  timers = next;
  emit();
};
export const subscribeTimers = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const markRung = (ids: string[]) => setTimers(timers.map((t) => (ids.includes(t.id) ? { ...t, rung: true } : t)));
