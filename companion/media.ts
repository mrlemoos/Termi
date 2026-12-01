// Runs in a separate JXA process. A stalled player cannot block panel input.
declare const ObjC: any;
declare const $: any;
declare const Application: any;

export function readMedia(artworkPath: string): string {
  ObjC.import('AppKit');
  const applications = $.NSWorkspace.sharedWorkspace.runningApplications;
  const running: string[] = [];
  for (let i = 0; i < Number(applications.count); i++) {
    running.push(ObjC.unwrap(applications.objectAtIndex(i).bundleIdentifier));
  }
  const tracks: any[] = [];
  const errors: string[] = [];
  for (const [source, id] of [['Music', 'com.apple.Music'], ['Spotify', 'com.spotify.client']]) {
    if (!running.includes(id)) continue;
    try {
      const app = Application(id);
      const state = app.playerState();
      if (state !== 'playing' && state !== 'paused') continue;
      const current = app.currentTrack;
      const track: any = {
        source, id: String(source === 'Spotify' ? current.id() : current.persistentID()),
        title: current.name(), artist: current.artist(), playing: state === 'playing',
      };
      if (source === 'Spotify') track.artwork = current.artworkUrl();
      // Music artwork is exported separately, only when the track changes.
      tracks.push(track);
    } catch (error) {
      errors.push(`${source}: ${String(error)}`);
    }
  }
  return JSON.stringify({ tracks, errors, artworkPath });
}
