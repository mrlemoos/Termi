import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';

if (process.platform !== 'darwin') throw new Error('Native smoke test requires macOS');
const directory = await mkdtemp(join(tmpdir(), 'termi-companion-smoke-'));
try {
  await writeFile(join(directory, 'sessions'), JSON.stringify({ updated: Date.now(), sessions: [{
    id: '7', token: '12', agent: 'codex', label: 'API migration', cwd: '/work/api',
    state: 'waiting', done: false, screen: 'Would you like to run the following command?\n\n  $ bun test\n\n› 1. Yes, proceed (y)\n  2. Yes, and do not ask again (p)\n  3. No, and tell Codex what to do differently (esc)',
  }] }));
  const permissions = Bun.spawn(['/usr/bin/osascript', '-l', 'JavaScript',
    resolve('companion/generated/companion.js'), directory, String(process.pid), '--preview', '--snapshot', '--self-test-sessions'],
  { stdout: 'inherit', stderr: 'inherit' });
  const permissionsTimeout = setTimeout(() => permissions.kill(), 15_000);
  const permissionsCode = await permissions.exited;
  clearTimeout(permissionsTimeout);
  if (permissionsCode !== 0) throw new Error(`Session board smoke test exited ${permissionsCode}`);
  console.log(await readFile(join(directory, 'sessions-smoke-test'), 'utf8'));
  const response = JSON.parse(await readFile(join(directory, 'action'), 'utf8'));
  if (response.kind !== 'respond' || response.id !== '7' || response.token !== '12' || response.keys !== '\r') {
    throw new Error('Keyboard response targeted the wrong pane or choice');
  }
  await copyFile(join(directory, 'board.png'), '/private/tmp/termi-session-board.png');
  await copyFile(join(directory, 'board-pressed.png'), '/private/tmp/termi-session-board-pressed.png');
  await copyFile(join(directory, 'panel.png'), '/private/tmp/termi-session-notch.png');
  const companionState = JSON.parse(await readFile(join(directory, 'state.json'), 'utf8'));
  if (companionState.waiting !== 1) throw new Error('Compact companion lost its waiting indicator');
  await rm(join(directory, 'sessions'));
  const exportAvatar = Bun.spawn(['cargo', 'test', '--locked', 'companion_uses_the_tab_mascot_and_its_live_animation_phase'], {
    env: { ...process.env, TERMI_AVATAR_FIXTURE: join(directory, 'avatar') }, stdout: 'inherit', stderr: 'inherit',
  });
  if (await exportAvatar.exited !== 0) throw new Error('Tab avatar export failed');
  await rm(join(directory, 'action'));
  await writeFile(join(directory, 'tasks'), 'active 2\n1 working\n2 idle\n');
  const child = Bun.spawn(['/usr/bin/osascript', '-l', 'JavaScript',
    resolve('companion/generated/companion.js'), directory, String(process.pid),
    '--preview', '--expanded', '--self-test', '--test-agent', '--task-age=3661', `--artwork=${resolve('assets/termi-icon.png')}`],
  { stdout: 'inherit', stderr: 'inherit' });
  const timeout = setTimeout(() => child.kill(), 15_000);
  const code = await child.exited;
  clearTimeout(timeout);
  if (code !== 0) throw new Error(`Native smoke test exited ${code}`);
  console.log(await readFile(join(directory, 'smoke-test'), 'utf8'));
  const focus = JSON.parse(await readFile(join(directory, 'action'), 'utf8'));
  if (focus.kind !== 'focus' || focus.id !== '1') throw new Error('Mascot click missed the running tab');
  const idle = Bun.spawn(['/usr/bin/osascript', '-l', 'JavaScript',
    resolve('companion/generated/companion.js'), directory, String(process.pid),
    '--preview', '--expanded', '--self-test', '--self-test-no-music'], { stdout: 'inherit', stderr: 'inherit' });
  const idleTimeout = setTimeout(() => idle.kill(), 15_000);
  const idleCode = await idle.exited;
  clearTimeout(idleTimeout);
  if (idleCode !== 0) throw new Error(`Empty playback smoke test exited ${idleCode}`);
  console.log('empty playback: no music controls, artwork or placeholder');
} finally {
  await rm(directory, { recursive: true, force: true });
}
