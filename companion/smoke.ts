import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';

if (process.platform !== 'darwin') throw new Error('Native smoke test requires macOS');
const directory = await mkdtemp(join(tmpdir(), 'termi-companion-smoke-'));
try {
  const child = Bun.spawn(['/usr/bin/osascript', '-l', 'JavaScript',
    resolve('companion/generated/companion.js'), directory, String(process.pid),
    '--preview', '--expanded', '--self-test', `--artwork=${resolve('assets/termi-icon.png')}`],
  { stdout: 'inherit', stderr: 'inherit' });
  const timeout = setTimeout(() => child.kill(), 15_000);
  const code = await child.exited;
  clearTimeout(timeout);
  if (code !== 0) throw new Error(`Native smoke test exited ${code}`);
  console.log(await readFile(join(directory, 'smoke-test'), 'utf8'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
