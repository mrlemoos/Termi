export type RGB = readonly [number, number, number];
export type Palette = readonly [RGB, RGB, RGB];
export type Track = {
  source: 'Music' | 'Spotify';
  id: string;
  title: string;
  artist: string;
  playing: boolean;
  artwork?: string;
};

export const defaultPalette: Palette = [[75, 68, 144], [42, 84, 105], [104, 57, 97]];

export function musicPresentation(track: Track | undefined, artwork: boolean) {
  const visible = track?.playing === true;
  return { visible, artworkVisible: visible && artwork };
}

export function startsExpanded(argv: string[]): boolean {
  return argv.includes('--expanded');
}

export function selectTrack(tracks: Track[], previous?: Track): Track | undefined {
  return tracks.find(t => t.playing && t.source === previous?.source)
    ?? tracks.find(t => t.playing)
    ?? tracks.find(t => t.source === previous?.source)
    ?? tracks[0];
}

export function settlePlayback(tracks: Track[] | undefined, previous?: Track): Track | undefined {
  // An unavailable poll is not evidence that the player closed.
  return tracks === undefined ? previous && { ...previous, playing: false } : selectTrack(tracks, previous);
}

export function artworkPalette(samples: RGB[]): Palette | undefined {
  const bins = new Map<string, { colour: RGB; count: number }>();
  for (const colour of samples) {
    const min = Math.min(...colour), max = Math.max(...colour);
    if (max < 35 || min > 225) continue;
    const key = colour.map(c => Math.floor(c / 48)).join(',');
    const bin = bins.get(key);
    if (bin) bin.count++;
    else bins.set(key, { colour, count: 1 });
  }
  const ranked = [...bins.values()].sort((a, b) => b.count - a.count);
  if (!ranked.length) return undefined;
  const colours = ranked.slice(0, 3).map(b => b.colour);
  return [colours[0], colours[1] ?? colours[0], colours[2] ?? colours[0]];
}

export type Awake = { until: number | null } | undefined;
export function remaining(awake: Awake, now: number): string {
  if (!awake) return 'off';
  if (awake.until === null) return 'until turned off';
  const seconds = Math.max(0, Math.ceil((awake.until - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function caffeinateArguments(pid: number, minutes?: number): string[] {
  if (!Number.isSafeInteger(pid) || pid <= 1) throw new Error('Invalid owner process');
  if (minutes !== undefined && (!Number.isFinite(minutes) || minutes <= 0)) {
    throw new Error('Invalid duration');
  }
  return ['-di', '-w', String(pid), ...(minutes === undefined ? [] : ['-t', String(Math.ceil(minutes * 60))])];
}

export function paletteWire(track: Track | undefined, palette: Palette | undefined): string {
  return track?.playing && palette ? palette.flat().join(' ') : '';
}
