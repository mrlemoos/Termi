// Edit real native window footage into the silent README demonstration.
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const source = process.argv[2];
if (!source) throw new Error('Usage: bun run companion/render-demo.ts <native-window-recording.mov>');
const temporary = await mkdtemp(join(tmpdir(), 'termi-demo-edit-'));
const output = resolve('assets/agent-sessions.mp4');
const gif = resolve('assets/agent-sessions.gif');
declare const ObjC: any;
declare const $: any;

function drawCaptions(items: { caption: string; path: string }[]) {
  ObjC.import('AppKit');
  for (const item of items) {
    const image = $.NSImage.alloc.initWithSize($.NSMakeSize(720, 900));
    image.lockFocus;
    $.NSColor.clearColor.setFill;
    $.NSRectFillUsingOperation($.NSMakeRect(0, 0, 720, 900), $.NSCompositingOperationCopy);
    for (const [value, size, alpha, top] of [[item.caption, 25, 1, 31],
      ['Native preview · Example sessions · No commands executed', 13, 0.6, 870]] as [string, number, number, number][]) {
      const attributes = $.NSMutableDictionary.dictionary;
      attributes.setObjectForKey($.NSFont.systemFontOfSizeWeight(size, $.NSFontWeightMedium), $.NSFontAttributeName);
      attributes.setObjectForKey($.NSColor.colorWithCalibratedWhiteAlpha(1, alpha), $.NSForegroundColorAttributeName);
      const measured = $(value).sizeWithAttributes(attributes);
      $(value).drawAtPointWithAttributes($.NSMakePoint((720 - Number(measured.width)) / 2, 900 - top - Number(measured.height)), attributes);
    }
    image.unlockFocus;
    const bitmap = $.NSBitmapImageRep.imageRepWithData(image.TIFFRepresentation);
    bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary).writeToFileAtomically(item.path, true);
  }
}
const chapters = [
  { start: 0, end: 3, caption: 'All your sessions, together' },
  { start: 10.7, end: 14.7, caption: 'Read the highlighted command' },
  { start: 14.7, end: 18.7, caption: 'Allow once with ⌘↵' },
  { start: 21.7, end: 24.7, caption: 'See when work finishes' },
  { start: 39.2, end: 43.2, caption: 'Check flags and quoted arguments' },
  { start: 43.5, end: 47.5, caption: 'Deny with ⌘⌫' },
  { start: 50.2, end: 52.2, caption: 'Return to your session' },
];
const run = async (args: string[]) => {
  const child = Bun.spawn(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', ...args], { stdout: 'inherit', stderr: 'inherit' });
  if (await child.exited !== 0) throw new Error('Demo encoding failed');
};
try {
  await mkdir(resolve('assets'), { recursive: true });
  const overlays = chapters.map((chapter, i) => ({ caption: chapter.caption, path: join(temporary, `caption-${i}.png`) }));
  const drawingScript = join(temporary, 'captions.js');
  await writeFile(drawingScript, `${drawCaptions.toString()}\nfunction run() { drawCaptions(${JSON.stringify(overlays)}); }`);
  const drawing = Bun.spawn(['/usr/bin/osascript', '-l', 'JavaScript', drawingScript], { stdout: 'inherit', stderr: 'inherit' });
  if (await drawing.exited !== 0) throw new Error('Could not render native caption typography');
  const filters = [`[0:v]split=${chapters.length}${chapters.map((_, i) => `[s${i}]`).join('')}`];
  for (const [i, chapter] of chapters.entries()) {
    filters.push(`[${i + 1}:v]scale=720:900,format=rgba[o${i}]`);
    filters.push(`[s${i}]trim=start=${chapter.start}:end=${chapter.end},setpts=PTS-STARTPTS,fps=30,` +
      `scale=640:-2:flags=lanczos,pad=720:900:(ow-iw)/2:92:color=0x0b0d12,setsar=1[b${i}];` +
      `[b${i}][o${i}]overlay=0:0:shortest=1[v${i}]`);
  }
  filters.push(`${chapters.map((_, i) => `[v${i}]`).join('')}concat=n=${chapters.length}:v=1:a=0[out]`);
  await run(['-i', resolve(source), ...overlays.flatMap((overlay, i) => ['-loop', '1', '-t', String(chapters[i].end - chapters[i].start), '-i', overlay.path]),
    '-filter_complex', filters.join(';'), '-map', '[out]', '-an',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output]);
  await run(['-i', output, '-filter_complex', 'fps=15,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
    '-loop', '0', gif]);
  console.log(JSON.stringify({ video: output, gif, seconds: chapters.reduce((total, chapter) => total + chapter.end - chapter.start, 0), exampleSessions: true }));
} finally { await rm(temporary, { recursive: true, force: true }); }
