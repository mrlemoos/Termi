import { describe, expect, test } from 'bun:test';
import { artworkPalette, caffeinateArguments, musicPresentation, paletteWire, remaining, selectTrack, settlePlayback, startsExpanded, type Track } from './model';

test('ordinary and preview launches collapse unless expansion is explicitly requested', () => {
  for (const flags of [[], ['--preview'], ['--live-preview'], ['--preview', '--review']]) {
    expect(startsExpanded(flags)).toBe(false);
  }
  expect(startsExpanded(['--preview', '--expanded'])).toBe(true);
});

const music: Track = { source: 'Music', id: 'a', title: 'A', artist: 'Artist', playing: true };
const spotify: Track = { ...music, source: 'Spotify', id: 'b' };

describe('playback ownership', () => {
  test('no playback has no music UI or placeholder thumbnail', () => {
    expect(musicPresentation(undefined, false)).toEqual({ visible: false, artworkVisible: false });
    expect(musicPresentation({ ...music, playing: false }, true)).toEqual({ visible: false, artworkVisible: false });
    expect(musicPresentation(music, false)).toEqual({ visible: true, artworkVisible: false });
    expect(musicPresentation(music, true)).toEqual({ visible: true, artworkVisible: true });
  });
  test('failed polls keep metadata steady, stop colour animation, and distinguish a closed player', () => {
    expect(settlePlayback(undefined, music)).toEqual({ ...music, playing: false });
    const paused = { ...music, playing: false };
    expect(settlePlayback(undefined, paused)).toEqual(paused);
    expect(settlePlayback([], paused)).toBeUndefined();
    expect(settlePlayback([music], paused)).toEqual(music);
  });
  test('keeps current playing source, switches when it pauses or disappears', () => {
    expect(selectTrack([music, spotify], spotify)).toEqual(spotify);
    expect(selectTrack([{ ...music, playing: false }, spotify], music)).toEqual(spotify);
    expect(selectTrack([spotify], music)).toEqual(spotify);
    expect(selectTrack([], music)).toBeUndefined();
  });
  test('pause, absent artwork and stopped playback clear terminal colours', () => {
    const palette = artworkPalette([[200, 80, 40], [200, 80, 40], [30, 90, 160]])!;
    expect(paletteWire(music, palette)).toBe('200 80 40 30 90 160 200 80 40');
    expect(paletteWire({ ...music, playing: false }, palette)).toBe('');
    expect(paletteWire(music, undefined)).toBe('');
    expect(paletteWire(undefined, palette)).toBe('');
  });
  test('ignores black and white borders, handles monochrome and absent samples', () => {
    expect(artworkPalette([[0, 0, 0], [255, 255, 255]])).toBeUndefined();
    expect(artworkPalette([[100, 100, 100]])).toEqual([[100, 100, 100], [100, 100, 100], [100, 100, 100]]);
  });
});

describe('awake sessions', () => {
  test('binds indefinite and timed assertions to companion lifetime', () => {
    expect(caffeinateArguments(123)).toEqual(['-di', '-w', '123']);
    expect(caffeinateArguments(123, 25)).toEqual(['-di', '-w', '123', '-t', '1500']);
    expect(() => caffeinateArguments(0)).toThrow();
    expect(() => caffeinateArguments(123, -1)).toThrow();
    expect(() => caffeinateArguments(123, NaN)).toThrow();
  });
  test('countdown uses wall time, never goes negative after sleep', () => {
    expect(remaining(undefined, 0)).toBe('off');
    expect(remaining({ until: null }, 0)).toBe('until turned off');
    expect(remaining({ until: 61_000 }, 0)).toBe('1:01');
    expect(remaining({ until: 61_000 }, 90_000)).toBe('0:00');
  });
});
