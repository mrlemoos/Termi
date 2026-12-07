export type Session = {
  id: string; agent: string; label: string; cwd: string;
  state: 'working' | 'waiting' | 'idle'; done: boolean; screen: string; token: string;
};
export type Sessions = { updated: number; sessions: Session[]; speech?: boolean };
export type Approval = { allow: string; deny: string };

export function permissionDetails(session: Session): { title: string; command: string } | undefined {
  if (!approvalFor(session)) return;
  const lines = session.screen.split('\n').map(line => line.trimEnd());
  const question = lines.reduce((last, line, index) => /^(Would you like to run the following command\?|Do you want to proceed\?)$/i.test(line.trim()) ? index : last, -1);
  if (question < 0) return;
  const option = lines.findIndex((line, index) => index > question && /^[❯›>]?\s*[1-9]\.\s+/.test(line.trim()));
  if (option < 0) return;
  const after = lines.slice(question + 1, option);
  const start = after.findIndex(line => /^\s*\$ /.test(line));
  if (start >= 0) return { title: 'Run this command?', command: after.slice(start).join('\n').replace(/^\s*\$ /, '').trimEnd() };
  // Claude places its Bash command above the question. Require an explicit command heading.
  const before = lines.slice(Math.max(0, question - 12), question);
  const heading = before.reduce((last, line, index) => /^\s*Bash command\s*$/i.test(line) ? index : last, -1);
  if (heading >= 0) {
    const command = before.slice(heading + 1).join('\n').trim();
    if (command) return { title: 'Run this command?', command };
  }
}

export function parseSessions(text: string): Sessions {
  const data = JSON.parse(text);
  if (!Number.isFinite(data.updated) || !Array.isArray(data.sessions)) throw new Error('Invalid sessions');
  const sessions: Session[] = [];
  const ids = new Set<string>();
  for (const session of data.sessions) {
    if (!session || !['id', 'agent', 'label', 'cwd', 'screen', 'token'].every(key => typeof session[key] === 'string')
      || !/^\d+$/.test(session.id) || !session.token || ids.has(session.id)
      || !['working', 'waiting', 'idle'].includes(session.state) || typeof session.done !== 'boolean') {
      throw new Error('Invalid session');
    }
    ids.add(session.id);
    sessions.push(session);
  }
  return { updated: data.updated, sessions, speech: data.speech === true };
}

export function freshSessions(snapshot: Sessions, now: number): boolean {
  return now >= snapshot.updated && now - snapshot.updated < 1500;
}

// Only numbered, one-off permissions with explicit refusal. Other prompts stay in the terminal.
export function approvalFor(session: Session): Approval | undefined {
  if (session.state !== 'waiting' || !['claude', 'codex'].includes(session.agent)) return;
  const lines = session.screen.split('\n').map(line => line.trim()).filter(Boolean);
  const tail = lines.slice(-16);
  const question = tail.findIndex(line => session.agent === 'codex'
    ? /^Would you like to run the following command\?$/i.test(line)
    : /^Do you want to proceed\?$/i.test(line));
  if (question < 0) return;
  const lastOption = tail.reduce((last, line, index) => /^[❯›>]?\s*[1-9]\.\s+/.test(line) ? index : last, -1);
  if (lastOption < 0 || tail.slice(lastOption + 1).some(line =>
    line.toLowerCase().replace(/^press /, '').split(/ · | or /)
      .some(hint => !['enter to confirm', 'esc to cancel', 'tab to amend'].includes(hint)))) return;
  const options = tail.slice(question + 1).map(line => /^([❯›>])?\s*([1-9])\.\s+(.+)$/.exec(line)).filter(match => match !== null);
  const allow = options.filter(match => /^(Yes|Yes, proceed|Yes, just this once)(\s*\(y\))?$/i.test(match[3]));
  const deny = options.filter(match => /^(No|No, continue without running it|No, and tell (Codex|Claude) what to do differently)(\s*\((n|esc)\))?$/i.test(match[3]));
  const selected = options.filter(match => match[1]);
  if (allow.length !== 1 || deny.length !== 1 || selected.length !== 1
    || options.length < 2 || options.some((match, index) => Number(match[2]) !== index + 1)) return;
  const keys = (option: RegExpExecArray) => {
    const distance = options.indexOf(option) - options.indexOf(selected[0]);
    return (distance > 0 ? '\x1b[B' : '\x1b[A').repeat(Math.abs(distance)) + '\r';
  };
  return { allow: keys(allow[0]), deny: keys(deny[0]) };
}

export function spokenUpdates(previous: Sessions | undefined, current: Sessions): string[] {
  if (!previous) return [];
  return current.sessions.flatMap(session => {
    const before = previous.sessions.find(item => item.id === session.id && item.agent === session.agent);
    if (!before) return [];
    const name = `${session.agent}, ${session.label === session.agent ? session.cwd.split('/').filter(Boolean).pop() || 'session' : session.label}`;
    if (session.state === 'waiting' && before.state !== 'waiting') return [`${name} needs your input.`];
    if (session.state === 'idle' && before.state === 'working') return [`${name} finished.`];
    return [];
  });
}
