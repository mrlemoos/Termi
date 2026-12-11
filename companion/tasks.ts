export type TaskStatus = 'working' | 'waiting' | 'idle';
export type TaskSnapshot = { active?: string; states: Map<string, TaskStatus> };
export type TaskClock = { elapsed: number; since: number | null };

export function parseTasks(text: string): TaskSnapshot {
  const states = new Map<string, TaskStatus>();
  let active: string | undefined;
  for (const line of text.split('\n')) {
    const current = /^active (\d+)$/.exec(line);
    if (current) { active = current[1]; continue; }
    const task = /^(\d+) (working|waiting|idle)$/.exec(line);
    if (task) states.set(task[1], task[2] as TaskStatus);
  }
  return { active, states };
}

export function reconcileTasks(previous: Map<string, TaskClock>, snapshot: TaskSnapshot, now: number): Map<string, TaskClock> {
  const result = new Map<string, TaskClock>();
  for (const [id, status] of snapshot.states) {
    if (status === 'idle') continue;
    const before = previous.get(id);
    if (status === 'working') result.set(id, before?.since != null ? before : { elapsed: before?.elapsed ?? 0, since: now });
    else if (before) result.set(id, { elapsed: before.elapsed + (before.since === null ? 0 : Math.max(0, now - before.since)), since: null });
  }
  return result;
}

export function activeTask(clocks: Map<string, TaskClock>, active?: string): [string, TaskClock] | undefined {
  if (active !== undefined) {
    const clock = clocks.get(active);
    if (clock?.since != null) return [active, clock];
  }
  for (const entry of clocks) {
    if (entry[1].since !== null) return entry;
  }
}

export function elapsedTask(clock: TaskClock | undefined, now: number): string {
  if (!clock || clock.since === null) return '';
  const seconds = Math.floor(Math.max(0, clock.elapsed + now - clock.since) / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}:${String(seconds % 60).padStart(2, '0')}`
    : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
