import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';

if (process.platform !== 'darwin') throw new Error('Native smoke test requires macOS');
const directory = await mkdtemp(join(tmpdir(), 'termi-companion-smoke-'));
try {
  const exportAvatar = Bun.spawn(['cargo', 'test', '--locked', 'companion_uses_the_tab_mascot_and_its_live_animation_phase'], {
    env: { ...process.env, TERMI_AVATAR_FIXTURE: join(directory, 'avatar') }, stdout: 'inherit', stderr: 'inherit',
  });
  if (await exportAvatar.exited !== 0) throw new Error('Tab avatar export failed');
  await writeFile(join(directory, 'tasks'), 'active 1\n1 working\n');
  const child = Bun.spawn(['/usr/bin/osascript', '-l', 'JavaScript',
    resolve('companion/generated/companion.js'), directory, String(process.pid),
    '--preview', '--expanded', '--self-test', '--test-agent', '--task-age=3661', `--artwork=${resolve('assets/termi-icon.png')}`],
  { stdout: 'inherit', stderr: 'inherit' });
  const timeout = setTimeout(() => child.kill(), 15_000);
  const code = await child.exited;
  clearTimeout(timeout);
  if (code !== 0) throw new Error(`Native smoke test exited ${code}`);
  console.log(await readFile(join(directory, 'smoke-test'), 'utf8'));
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
