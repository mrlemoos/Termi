// Isolated example sessions for recording the actual native companion UI.
// Actions update these fixtures; no CLI commands or permission requests are executed.
import { mkdtemp, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { approvalFor, type Session } from './sessions';

const directory = await mkdtemp(join(tmpdir(), 'termi-preview-'));
const app = join(directory, 'Termi Preview.app');
const atomic = async (name: string, value: unknown) => {
  await writeFile(join(directory, name + '.pending'), typeof value === 'string' ? value : JSON.stringify(value));
  await rename(join(directory, name + '.pending'), join(directory, name));
};
const question = (command: string) => `Would you like to run the following command?

  $ ${command}

› 1. Yes, proceed (y)
  2. Yes, and don't ask again for this command (p)
  3. No, and tell Codex what to do differently (esc)

Press enter to confirm or esc to cancel`;
let sessions: Session[] = [
  { id: '1', token: '1', agent: 'claude', label: 'Reviewing the session board', cwd: '/workspace/termi',
    state: 'working', done: false, screen: '✻ Reviewing the session board…\n\n  companion/board.ts\n  companion/board-layout.ts\n\nEsc to interrupt' },
  { id: '2', token: '2', agent: 'codex', label: 'Checking companion behaviour', cwd: '/workspace/termi',
    state: 'waiting', done: false, screen: question('bun test companion/sessions.test.ts --timeout 10000') },
  { id: '3', token: '3', agent: 'cursor', label: 'Updating the documentation', cwd: '/workspace/termi',
    state: 'idle', done: false, screen: 'Documentation is ready for review.\n\nREADME.md\n\n› ' },
];
let revision = 3;
let pendingCompletion = 0;
let previousControl = '';
let busy = false;
let stopped = false;
const update = (id: string, change: Partial<Session>) => {
  sessions = sessions.map(session => session.id === id ? { ...session, ...change, token: String(++revision) } : session);
};
const publish = async () => {
  await atomic('sessions', { updated: Date.now(), sessions, speech: false });
  await atomic('tasks', `active 1\n${sessions.map(session => `${session.id} ${session.state}`).join('\n')}\n`);
};
await atomic('media-state.json', {});
await publish();
const source = await readFile(resolve('companion/generated/companion.js'), 'utf8');
const args = [directory, String(process.pid), '--preview', '--review', '--recording-preview', `--state=${join(directory, 'media-state.json')}`];
const script = join(directory, 'preview.js');
await writeFile(script, `${source}\nfunction run() { return globalThis.runCompanion(${JSON.stringify(args)}); }\n`);
const compile = Bun.spawn(['/usr/bin/osacompile', '-l', 'JavaScript', '-o', app, script], { stdout: 'inherit', stderr: 'inherit' });
if (await compile.exited !== 0) throw new Error('Could not compile native preview app');
const plist = join(app, 'Contents', 'Info.plist');
for (const command of ['Add :CFBundleIdentifier string dev.termi.preview', 'Set :CFBundleName "Termi Preview"']) {
  const edit = Bun.spawn(['/usr/libexec/PlistBuddy', '-c', command, plist], { stdout: 'inherit', stderr: 'inherit' });
  if (await edit.exited !== 0) throw new Error('Could not name preview app');
}
const sign = Bun.spawn(['/usr/bin/codesign', '--force', '--sign', '-', app], { stdout: 'inherit', stderr: 'inherit' });
if (await sign.exited !== 0) throw new Error('Could not sign local preview');
const exportAvatar = Bun.spawn(['cargo', 'test', '--locked', 'companion_uses_the_tab_mascot_and_its_live_animation_phase'], {
  env: { ...process.env, TERMI_AVATAR_FIXTURE: join(directory, 'avatar') }, stdout: 'ignore', stderr: 'inherit',
});
if (await exportAvatar.exited !== 0) throw new Error('Could not export the native avatar');
console.log(JSON.stringify({ app, directory, pid: process.pid, fixture: true }));

const interval = setInterval(async () => {
  if (busy || stopped) return;
  busy = true;
  try {
    const control = await readFile(join(directory, 'control'), 'utf8').catch(() => '');
    if (control !== previousControl) {
      previousControl = control;
      if (control.trim() === 'next-permission') {
        update('2', { state: 'waiting', done: false, screen: question('git log -1 --format="%h %s"') });
        pendingCompletion = 0;
      }
    }
    const action = await readFile(join(directory, 'action'), 'utf8').catch(() => '');
    if (action) {
      await rm(join(directory, 'action'));
      const request = JSON.parse(action);
      const session = sessions.find(session => session.id === request.id);
      const approval = session && approvalFor(session);
      const valid = request.kind === 'respond' && session && session.token === request.token && session.screen === request.screen
        && approval && [approval.allow, approval.deny].includes(request.keys);
      if (valid && session && approval) {
        const allowed = request.keys === approval.allow;
        update(session.id, { state: allowed ? 'working' : 'idle', done: false,
          screen: allowed ? '• Working (0s • esc to interrupt)\n\nRunning the companion checks…'
            : 'Request denied. The command was not run.\n\n› What should we do instead?' });
        if (allowed) pendingCompletion = Date.now() + 2500;
      }
      await atomic('action-result', { token: request.token, sent: Boolean(valid) });
      console.log(JSON.stringify({ action: request.kind, id: request.id, accepted: Boolean(valid), keys: request.keys }));
    }
    if (pendingCompletion && Date.now() >= pendingCompletion) {
      update('2', { state: 'idle', done: true, screen: 'Companion checks complete.\n\nReady for your next instruction.\n\n› ' });
      pendingCompletion = 0;
    }
    await publish();
  } finally { busy = false; }
}, 250);

const stop = () => { stopped = true; clearInterval(interval); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setTimeout(stop, 610_000);
