import { expect, test } from 'bun:test';
import { approvalFor, freshSessions, parseSessions, permissionDetails, spokenUpdates, type Session } from './sessions';

const session: Session = { id: '7', token: '12', agent: 'codex', label: 'API migration', cwd: '/work/api',
  state: 'waiting', done: false, screen: `Would you like to run the following command?

  $ bun test

› 1. Yes, proceed (y)
  2. Yes, and don't ask again for commands that start with bun (p)
  3. No, and tell Codex what to do differently (esc)` };

test('one-off permissions navigate from the actual selection without choosing persistent permission', () => {
  expect(approvalFor(session)).toEqual({ allow: '\r', deny: '\x1b[B\x1b[B\r' });
  expect(approvalFor({ ...session, screen: session.screen + '\nPress enter to confirm or esc to cancel' }))
    .toEqual({ allow: '\r', deny: '\x1b[B\x1b[B\r' });
  const selectedDeny = session.screen.replace('› 1.', '  1.').replace('  3.', '› 3.');
  expect(approvalFor({ ...session, screen: selectedDeny })).toEqual({ allow: '\x1b[A\x1b[A\r', deny: '\r' });
  expect(approvalFor({ ...session, agent: 'claude', screen: 'Do you want to proceed?\n❯ 1. Yes\n2. Yes, allow all edits\n3. No' }))
    .toEqual({ allow: '\r', deny: '\x1b[B\x1b[B\r' });
});

test('refuse transcript mentions, unsupported prompts, missing selection and ambiguous choices', () => {
  for (const screen of [
    'Please approve this command',
    session.screen.replace('›', ' '),
    session.screen.replace('  2.', '› 2.'),
    session.screen.replace('  2.', '  1.'),
    session.screen.replace('Yes, proceed (y)', "Yes, and don't ask again (y)"),
    session.screen.replace('No, and tell Codex what to do differently (esc)', 'Cancel'),
    `The agent said: ${session.screen}`,
    session.screen + '\n› What next?',
    session.screen + '\n' + Array.from({ length: 20 }, () => '› editable prompt').join('\n'),
  ]) expect(approvalFor({ ...session, screen })).toBeUndefined();
  expect(approvalFor({ ...session, state: 'working' })).toBeUndefined();
  expect(approvalFor({ ...session, agent: 'grok' })).toBeUndefined();
});

test('session connection fails closed on malformed data or stale heartbeat', () => {
  const snapshot = parseSessions(JSON.stringify({ updated: 1000, sessions: [session] }));
  expect(snapshot.sessions[0].screen).toBe(session.screen);
  expect(freshSessions(snapshot, 2499)).toBe(true);
  expect(freshSessions(snapshot, 2500)).toBe(false);
  expect(freshSessions(snapshot, 999)).toBe(false);
  for (const data of [{}, { updated: 1000, sessions: [{ ...session, screen: null }] },
    { updated: 1000, sessions: [session, session] }]) {
    expect(() => parseSessions(JSON.stringify(data))).toThrow();
  }
});

test('permission card preserves the complete command and omits the terminal transcript and menu', () => {
  expect(permissionDetails(session)).toEqual({ title: 'Run this command?', command: 'bun test' });
  const command = 'bun test \\\n    --filter "permission checks"';
  expect(permissionDetails({ ...session, screen: session.screen.replace('bun test', command) })?.command).toBe(command);
  expect(permissionDetails({ ...session, screen: session.screen.replace('$ bun test', 'Please approve the tool') })).toBeUndefined();
  expect(permissionDetails({ ...session, agent: 'claude', screen: 'Do you want to proceed?\n❯ 1. Yes\n2. No' })).toBeUndefined();
  expect(permissionDetails({ ...session, agent: 'claude', screen: 'Bash command\n  bun test\n\nDo you want to proceed?\n❯ 1. Yes\n2. No' }))
    .toEqual({ title: 'Run this command?', command: 'bun test' });
});

test('speech announces transitions once, never startup, history, pane focus or removed sessions', () => {
  const working = { updated: 1000, sessions: [{ ...session, state: 'working' as const }] };
  const waiting = { updated: 2000, sessions: [session] };
  const done = { updated: 3000, sessions: [{ ...session, state: 'idle' as const }] };
  expect(spokenUpdates(undefined, waiting)).toEqual([]);
  expect(spokenUpdates(working, waiting)).toEqual(['codex, API migration needs your input.']);
  expect(spokenUpdates(waiting, waiting)).toEqual([]);
  expect(spokenUpdates(working, done)).toEqual(['codex, API migration finished.']);
  expect(spokenUpdates(working, { updated: 2000, sessions: [] })).toEqual([]);
  expect(spokenUpdates(done, done)).toEqual([]);
});
