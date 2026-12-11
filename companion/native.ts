// Native AppKit panel hosted by macOS JavaScript for Automation. No runtime Node/Bun.
import { artworkPalette, caffeinateArguments, defaultPalette, musicPresentation, paletteWire, remaining, settlePlayback, startsExpanded,
  type Awake, type Palette, type RGB, type Track } from './model';
import { readMedia } from './media';
import { advanceReveal, agentStatusLayout, islandAnchor, islandGeometry, type Rect } from './island';
import { activeTask, elapsedTask, parseTasks, reconcileTasks, type TaskClock, type TaskSnapshot } from './tasks';
import { freshSessions, parseSessions, spokenUpdates, type Sessions } from './sessions';
import { createSessionBoard } from './board';

declare const ObjC: any;
declare const $: any;
declare const Ref: any;

export function run(argv: string[]): void {
  ObjC.import('AppKit');
  ObjC.bindFunction('kill', ['int', ['int', 'int']]);
  const [directory, parent] = argv;
  const preview = argv.includes('--preview');
  const parentPid = Number(parent);
  if (!directory || !Number.isSafeInteger(parentPid) || parentPid <= 1) throw new Error('Missing owner');
  const write = (path: string, value: string) => {
    if (!$(value).writeToFileAtomicallyEncodingError(path, true, $.NSUTF8StringEncoding, null)) {
      throw new Error(`Cannot write ${path}`);
    }
  };
  write(`${directory}/media.js`, `${readMedia.toString()}\nfunction run() { return readMedia(''); }`);

  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy(argv.includes('--review') ? $.NSApplicationActivationPolicyRegular : $.NSApplicationActivationPolicyAccessory);
  let track: Track | undefined;
  let palette: Palette | undefined;
  let artworkKey = '';
  let awake: Awake;
  let awakeTask: any;
  let mediaTask: any;
  let artworkTask: any;
  let artworkOwner = '';
  let artworkGeneration = 0;
  let artworkFile = `${directory}/artwork`;
  let mediaStarted = 0;
  let artworkStarted = 0;
  let lastPoll = 0;
  let lastTaskPoll = 0;
  let sessionSnapshot: Sessions | undefined;
  let speechTask: any;
  let pendingSpeech = '';
  let taskAgeSeeded = false;
  let measuredDuration = '';
  let timerTextWidth = 0;
  let taskClocks = new Map<string, TaskClock>();
  let taskSnapshot: TaskSnapshot = { states: new Map() };
  let avatar: any;
  let avatarTarget: string | undefined;
  let avatarError = '';
  let lastWire = 'initial';
  let status = 'No music playing';
  let expanded = false;
  let pinned = startsExpanded(argv);
  let hoverUntil = 0;
  let height = pinned ? 196 : 44;
  let reveal = { value: pinned ? 1 : 0, velocity: 0 };
  let materialReveal = { ...reveal };
  let hasArtwork = false;
  let contentTop = 0;
  let contentShift = 0;
  let panelWidth = 352;
  let cameraWidth = 0;
  let lastFrame = Date.now();
  let motionStarted = 0;
  const motionMetrics: { firstResponse?: number; geometry90?: number } = {};
  let lastSnapshot = 0;
  let lastDraw = '';
  let lastWindowFrame = '';
  let gradient: any;
  let gradientKey = '';
  let drawingError = '';
  let stopped = false;
  let testStage = 0;
  let testButton = 0;
  let testStarted = 0;
  let boardTested = false;
  const selfTest = argv.includes('--self-test');
  // Screenshot review windows must not outlive the review session indefinitely.
  const reviewDeadline = argv.includes('--review') ? Date.now() + (argv.includes('--recording-preview') ? 600_000 : 60_000) : Infinity;
  const tasks: any[] = [];
  const font = $.NSFont.systemFontOfSizeWeight(12, $.NSFontWeightRegular);
  const colour = (rgb: RGB, alpha = 1) => $.NSColor.colorWithCalibratedRedGreenBlueAlpha(
    rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, alpha);
  const stop = (task: any) => { if (task?.isRunning) task.terminate; };
  const launch = (executable: string, args: string[], capture = false) => {
    const task = $.NSTask.alloc.init;
    task.launchPath = executable;
    task.arguments = args;
    const pipe = $.NSPipe.pipe;
    task.standardOutput = capture ? pipe : $.NSFileHandle.fileHandleWithNullDevice;
    task.standardError = $.NSFileHandle.fileHandleWithNullDevice;
    const error = Ref();
    if (!task.launchAndReturnError(error)) throw new Error('Could not start ' + executable);
    const handle = { task, pipe };
    tasks.push(handle);
    return handle;
  };
  const text = (result: any) => ObjC.unwrap($.NSString.alloc.initWithDataEncoding(
    result.pipe.fileHandleForReading.readDataToEndOfFile, $.NSUTF8StringEncoding));
  const sendAction = (action: object) => write(`${directory}/action`, JSON.stringify(action));
  const board = createSessionBoard(sendAction);

  ObjC.registerSubclass({
    name: 'TermiCompanionActions', superclass: 'NSObject', methods: {
      'act:': { types: ['void', ['id']], implementation(sender: any) {
        try {
          const action = Number(sender.tag);
          if (action >= 10 && action <= 12 && track) {
            const method = action === 10 ? 'previousTrack' : action === 11 ? 'playpause' : 'nextTrack';
            const id = track.source === 'Music' ? 'com.apple.Music' : 'com.spotify.client';
            launch('/usr/bin/osascript', ['-l', 'JavaScript', '-e', `Application(${JSON.stringify(id)}).${method}()`]);
            lastPoll = 0;
          } else if (action >= 20 && action <= 24) {
            stop(awakeTask);
            awakeTask = undefined;
            awake = undefined;
            if (action !== 24) {
              const minutes = [undefined, 25, 60, 120][action - 20];
              awakeTask = launch('/usr/bin/caffeinate', caffeinateArguments(
                Number($.NSProcessInfo.processInfo.processIdentifier), minutes)).task;
              awake = { until: minutes === undefined ? null : Date.now() + minutes * 60_000 };
            }
          } else if (action === 30) pinned = !pinned;
          else if (action === 31) stopped = true;
          else if (action === 32) board.show({
            centre: Number(panel.frame.origin.x) + Number(panel.frame.size.width) / 2,
            top: Number(panel.frame.origin.y),
          });
          else if (action === 33 && avatarTarget !== undefined) sendAction({ kind: 'focus', id: avatarTarget });
        } catch (error) { status = String(error); }
      } },
    },
  });
  const actions = $.TermiCompanionActions.alloc.init;
  ObjC.registerSubclass({
    name: 'TermiCompanionSurface', superclass: 'NSView', methods: {
      'drawRect:': { implementation(this: any) {
        $.NSGraphicsContext.saveGraphicsState;
        try {
        const bounds = this.bounds;
        const radius = 14 + 14 * reveal.value;
        const path = $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(bounds, radius, radius);
        path.addClip;
        $.NSColor.blackColor.setFill;
        path.fill;
        const colours = track?.playing && palette ? palette : defaultPalette;
        const reduced = Boolean($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion);
        const phase = !reduced && track?.playing ? Date.now() / 9000 : 0;
        const key = `${colours.flat().join(',')}:${materialReveal.value.toFixed(3)}`;
        if (key !== gradientKey) {
          const stops = $.NSMutableArray.array;
          const tint = track?.playing && palette ? materialReveal.value : 0;
          stops.addObject(colour(colours[0], 0.24 * tint));
          stops.addObject(colour(colours[1], 0.05 * tint));
          stops.addObject(colour(colours[2], 0.20 * tint));
          gradient = $.NSGradient.alloc.initWithColors(stops);
          gradientKey = key;
        }
        gradient.drawInRectAngle(bounds, 25 + Math.sin(phase) * 70);
        if ($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency
          || $.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldIncreaseContrast) {
          $.NSColor.blackColor.setFill;
          path.fill;
        }
        if (cameraWidth > 0) {
          $.NSColor.blackColor.setFill;
          $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(
            $.NSMakeRect((panelWidth - cameraWidth) / 2, height - contentTop, cameraWidth, contentTop + 10), 10, 10).fill;
        }
        if ($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldIncreaseContrast) {
          $.NSColor.whiteColor.setStroke; path.lineWidth = 1; path.stroke;
        }
        } catch (error) {
          if (drawingError !== String(error)) console.log('termi companion drawing: ' + String(error));
          drawingError = String(error);
        } finally { $.NSGraphicsContext.restoreGraphicsState; }
      } },
    },
  });

  ObjC.registerSubclass({
    name: 'TermiAgentAvatar', superclass: 'NSButton', methods: {
      'acceptsFirstMouse:': { types: ['bool', ['id']], implementation() { return true; } },
      'drawRect:': { implementation(this: any) {
        if (!avatar?.commands) return;
        $.NSGraphicsContext.saveGraphicsState;
        try {
          const ink = (rgba: number[]) => $.NSColor.colorWithCalibratedRedGreenBlueAlpha(
            rgba[0] / 255, rgba[1] / 255, rgba[2] / 255, rgba[3] / 255);
          for (const command of avatar.commands) {
            let path: any;
            if (command.kind === 'rect') {
              path = $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(
                $.NSMakeRect(command.x, 22 - command.y - command.h, command.w, command.h), command.radius, command.radius);
            } else if (command.kind === 'circle') {
              path = $.NSBezierPath.bezierPathWithOvalInRect($.NSMakeRect(command.x - command.radius,
                22 - command.y - command.radius, command.radius * 2, command.radius * 2));
            } else {
              path = $.NSBezierPath.bezierPath;
              command.points.forEach((point: number[], index: number) => {
                const position = $.NSMakePoint(point[0], 22 - point[1]);
                if (index === 0) path.moveToPoint(position); else path.lineToPoint(position);
              });
              if (command.kind === 'path') path.closePath;
            }
            if (command.fill?.[3] > 0) { ink(command.fill).setFill; path.fill; }
            if (command.lineWidth > 0 && command.stroke?.[3] > 0) {
              ink(command.stroke).setStroke; path.lineWidth = command.lineWidth; path.stroke;
            }
          }
        } catch (error) { avatarError = String(error); console.log('termi avatar: ' + avatarError); }
        finally { $.NSGraphicsContext.restoreGraphicsState; }
      } },
    },
  });

  const panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(0, 0, 352, 44), $.NSWindowStyleMaskBorderless | $.NSWindowStyleMaskNonactivatingPanel,
    $.NSBackingStoreBuffered, false);
  panel.title = 'Termi companion';
  panel.opaque = false;
  panel.backgroundColor = $.NSColor.clearColor;
  panel.hasShadow = true;
  panel.level = $.NSStatusWindowLevel;
  panel.hidesOnDeactivate = false;
  panel.collectionBehavior = $.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorFullScreenAuxiliary;
  const surface = $.TermiCompanionSurface.alloc.initWithFrame($.NSMakeRect(0, 0, 352, 44));
  const hasLiquidGlass = !$.NSClassFromString('NSGlassEffectView').isNil();
  const material = hasLiquidGlass
    ? $.NSGlassEffectView.alloc.initWithFrame(surface.frame)
    : $.NSVisualEffectView.alloc.initWithFrame(surface.frame);
  material.appearance = $.NSAppearance.appearanceNamed($.NSAppearanceNameDarkAqua);
  if (hasLiquidGlass) {
    material.style = $.NSGlassEffectViewStyleClear;
    material.cornerRadius = 22;
    material.contentView = surface;
  } else {
    material.material = $.NSVisualEffectMaterialHUDWindow;
    material.blendingMode = $.NSVisualEffectBlendingModeBehindWindow;
    material.state = $.NSVisualEffectStateActive;
    material.wantsLayer = true;
    material.layer.cornerRadius = 22;
    material.layer.masksToBounds = true;
    material.addSubview(surface);
  }
  panel.contentView = material;
  const label = (size = 11) => {
    const field = $.NSTextField.labelWithString('');
    field.font = size === 11 ? font : $.NSFont.systemFontOfSizeWeight(size, $.NSFontWeightSemibold);
    field.textColor = $.NSColor.whiteColor;
    field.lineBreakMode = $.NSLineBreakByTruncatingTail;
    surface.addSubview(field);
    return field;
  };
  const symbolImage = (name: string, description: string, size = 16) => {
    const image = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription(name, description);
    return image.imageWithSymbolConfiguration($.NSImageSymbolConfiguration.configurationWithPointSizeWeight(size, $.NSFontWeightMedium));
  };
  const button = (title: string, tag: number, tip: string, symbol?: string) => {
    const control = $.NSButton.buttonWithTitleTargetAction(title, actions, 'act:');
    control.tag = tag;
    control.bordered = false;
    control.font = font;
    control.contentTintColor = $.NSColor.whiteColor;
    control.toolTip = tip;
    control.setAccessibilityLabel(tip);
    if (symbol) {
      control.image = symbolImage(symbol, tip);
      control.imagePosition = $.NSImageOnly;
    }
    surface.addSubview(control);
    return control;
  };
  const cover = $.NSImageView.alloc.initWithFrame($.NSMakeRect(12, 8, 28, 28));
  cover.imageScaling = $.NSImageScaleProportionallyUpOrDown;
  cover.wantsLayer = true;
  cover.layer.cornerRadius = 8;
  cover.layer.masksToBounds = true;
  const blankArtwork = $.NSImage.alloc.initWithSize($.NSMakeSize(1, 1));
  surface.addSubview(cover);
  const title = label(15);
  const compactAwake = label();
  compactAwake.font = $.NSFont.monospacedDigitSystemFontOfSizeWeight(11, $.NSFontWeightMedium);
  const taskTimer = label();
  taskTimer.font = $.NSFont.monospacedDigitSystemFontOfSizeWeight(11, $.NSFontWeightMedium);
  taskTimer.alignment = $.NSTextAlignmentCenter;
  taskTimer.toolTip = 'Agent task elapsed time';
  const waitingButton = button('', 32, 'Review agents that need your input');
  waitingButton.font = taskTimer.font;
  waitingButton.alignment = $.NSTextAlignmentCenter;
  const timerAttributes = $.NSMutableDictionary.dictionary;
  timerAttributes.setObjectForKey(taskTimer.font, $.NSFontAttributeName);
  const agentAvatar = $.TermiAgentAvatar.buttonWithTitleTargetAction('', actions, 'act:');
  agentAvatar.tag = 33;
  agentAvatar.bordered = false;
  agentAvatar.toolTip = 'Open running agent in Termi';
  agentAvatar.setAccessibilityLabel('Open running agent in Termi');
  surface.addSubview(agentAvatar);
  const compactMusic = $.NSImageView.alloc.initWithFrame($.NSMakeRect(0, 0, 18, 18));
  compactMusic.image = symbolImage('waveform', 'Music');
  surface.addSubview(compactMusic);
  const artist = label();
  artist.textColor = $.NSColor.colorWithCalibratedWhiteAlpha(1, 0.65);
  const awakeLabel = label();
  awakeLabel.textColor = $.NSColor.colorWithCalibratedWhiteAlpha(1, 0.65);
  const previous = button('', 10, 'Previous track', 'backward.end.fill');
  const play = button('', 11, 'Play or pause', 'play.fill');
  const next = button('', 12, 'Next track', 'forward.end.fill');
  const pin = button('', 30, 'Keep panel expanded', 'pin');
  const quit = button('', 31, 'Hide companion until Termi restarts', 'xmark');
  const sessionsButton = button('agents', 32, 'Inspect agent sessions and permissions');
  sessionsButton.font = $.NSFont.monospacedSystemFontOfSizeWeight(11, $.NSFontWeightRegular);
  const playImage = symbolImage('play.fill', 'Play', 20);
  const pauseImage = symbolImage('pause.fill', 'Pause', 20);
  const pinImage = symbolImage('pin', 'Keep panel expanded', 12);
  const pinnedImage = symbolImage('pin.fill', 'Allow panel to collapse', 12);
  const awakeButtons = [
    button('', 20, 'Keep Mac and display awake until turned off', 'cup.and.saucer.fill'),
    button('25m', 21, 'Keep awake for 25 minutes'),
    button('1h', 22, 'Keep awake for one hour'),
    button('2h', 23, 'Keep awake for two hours'),
    button('', 24, 'Allow normal sleep', 'power'),
  ];
  const detailed = [artist, awakeLabel, previous, play, next, quit, ...awakeButtons];
  const frames = new WeakMap<object, string>();
  const position = (view: any, x: number, y: number, width: number, h: number) => {
    const values = [x, y, width, h].map(value => Math.round(value * 2) / 2);
    const key = values.join(',');
    if (frames.get(view) === key) return;
    view.frame = $.NSMakeRect(...values);
    frames.set(view, key);
  };
  const texts = new WeakMap<object, string>();
  const textValue = (view: any, value: string) => {
    if (texts.get(view) !== value) { view.stringValue = value; texts.set(view, value); }
  };
  const frame = (view: any, x: number, top: number, width: number, h: number) => {
    position(view, x + contentShift, height - contentTop - top - h, width, h);
  };
  const loadArtwork = () => {
    if (!artworkTask || artworkTask.task.isRunning) return;
    const result = artworkTask;
    artworkTask = undefined;
    if (result.task.terminationStatus !== 0 || artworkOwner !== artworkKey) return;
    try {
      const image = $.NSImage.alloc.initWithContentsOfFile(artworkFile);
      if (!image || image.isNil()) return;
      const bitmap = $.NSBitmapImageRep.imageRepWithData(image.TIFFRepresentation);
      if (!bitmap || bitmap.isNil()) return;
      const samples: RGB[] = [];
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
        const c = bitmap.colorAtXY(Math.floor((x + 0.5) * Number(bitmap.pixelsWide) / 12),
          Math.floor((y + 0.5) * Number(bitmap.pixelsHigh) / 12)).colorUsingColorSpace($.NSColorSpace.sRGBColorSpace);
        samples.push([Number(c.redComponent) * 255, Number(c.greenComponent) * 255, Number(c.blueComponent) * 255]
          .map(value => Math.max(0, Math.min(255, Math.round(value)))) as unknown as RGB);
      }
      palette = artworkPalette(samples);
      cover.image = image;
      hasArtwork = true;
    } catch { palette = undefined; }
  };
  const requestArtwork = () => {
    const key = track?.playing ? `${track.source}:${track.id}:${track.artwork ?? ''}` : '';
    if (key === artworkKey) return;
    artworkKey = key;
    stop(artworkTask?.task);
    artworkTask = undefined;
    palette = undefined;
    cover.image = blankArtwork;
    hasArtwork = false;
    $.NSFileManager.defaultManager.removeItemAtPathError(artworkFile, null);
    artworkFile = `${directory}/artwork-${++artworkGeneration}`;
    if (!track?.playing) return;
    artworkOwner = key;
    artworkStarted = Date.now();
    if (track.source === 'Spotify' && track.artwork?.startsWith('https://')) {
      artworkTask = launch('/usr/bin/curl', ['--fail', '--silent', '--max-time', '8', '--max-filesize', '10000000',
        '--proto', '=https', '--output', artworkFile, track.artwork]);
    } else if (track.source === 'Music') {
      const path = JSON.stringify(artworkFile);
      artworkTask = launch('/usr/bin/osascript', ['-e', `with timeout of 3 seconds
tell application id "com.apple.Music"
if persistent ID of current track is not ${JSON.stringify(track.id)} then error "Track changed"
set artworkData to raw data of artwork 1 of current track
end tell
set fileRef to open for access POSIX file ${path} with write permission
try
set eof fileRef to 0
write artworkData to fileRef
close access fileRef
on error messageText number errorNumber
close access fileRef
error messageText number errorNumber
end try
end timeout`]);
    }
  };
  if (preview) {
    track = { source: 'Music', id: 'preview', title: 'Everything In Its Right Place', artist: 'Radiohead · Kid A', playing: true };
    palette = [[213, 92, 48], [45, 93, 123], [138, 72, 131]];
    status = 'Preview · no player connection';
    const savedState = argv.find(value => value.startsWith('--state='))?.slice('--state='.length);
    if (savedState) {
      const state = JSON.parse(ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(savedState, $.NSUTF8StringEncoding, null)));
      track = state.track;
      palette = state.palette;
    }
    const fixture = argv.find(value => value.startsWith('--artwork='))?.slice('--artwork='.length);
    if (fixture) {
      artworkTask = launch('/bin/cp', [fixture, `${directory}/artwork`]);
      artworkOwner = artworkKey;
      artworkStarted = Date.now();
    }
    if (argv.includes('--self-test-no-music')) {
      track = undefined;
      artworkKey = 'previous-track';
      requestArtwork();
    }
  }
  panel.orderFrontRegardless;
  try {
    while (!stopped && Date.now() < reviewDeadline && $.kill(parentPid, 0) === 0) {
      const now = Date.now();
      if (argv.includes('--self-test-motion') && motionStarted === 0) motionStarted = now;
      if (now - lastTaskPoll > 250) {
        try {
          const data = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/sessions`, $.NSUTF8StringEncoding, null);
          const next = parseSessions(data && !data.isNil() ? ObjC.unwrap(data) : '{}');
          if (!freshSessions(next, now)) throw new Error('Stale sessions');
          if (next.speech) {
            const updates = spokenUpdates(sessionSnapshot, next);
            if (updates.length) pendingSpeech = updates.slice(0, 3).join(' ').slice(0, 320);
          } else { pendingSpeech = ''; stop(speechTask); speechTask = undefined; }
          sessionSnapshot = next;
          board.update(next);
          const result = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/action-result`, $.NSUTF8StringEncoding, null);
          if (result && !result.isNil()) board.result(JSON.parse(ObjC.unwrap(result)));
        } catch {
          sessionSnapshot = undefined;
          pendingSpeech = '';
          stop(speechTask);
          speechTask = undefined;
          board.update({ updated: 0, sessions: [] });
        }
        try {
          const data = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/tasks`, $.NSUTF8StringEncoding, null);
          taskSnapshot = parseTasks(data && !data.isNil() ? ObjC.unwrap(data) : '');
          taskClocks = reconcileTasks(taskClocks, taskSnapshot, now);
          const age = Number(argv.find(value => value.startsWith('--task-age='))?.slice('--task-age='.length) ?? 0);
          if (preview && !taskAgeSeeded && Number.isFinite(age) && age > 0 && taskClocks.size > 0) {
            for (const clock of taskClocks.values()) if (clock.since !== null) clock.since -= age * 1000;
            taskAgeSeeded = true;
          }
        } catch { taskClocks = new Map(); }
        lastTaskPoll = now;
      }
      if (argv.includes('--self-test-sessions') && !boardTested && sessionSnapshot) {
        const fixture = sessionSnapshot;
        board.show();
        const key = (code: number, modifiers = 0, characters = '') => $.NSEvent.keyEventWithTypeLocationModifierFlagsTimestampWindowNumberContextCharactersCharactersIgnoringModifiersIsARepeatKeyCode(
          $.NSEventTypeKeyDown, $.NSMakePoint(0, 0), modifiers,
          $.NSProcessInfo.processInfo.systemUptime, $.NSApp.keyWindow.windowNumber, null, characters, characters, false, code);
        board.tick(now + 80, false);
        const appearing = board.smokeState().alpha;
        if (!(appearing > 0 && appearing < 1)) throw new Error('Board entrance did not spring from its current value');
        board.handleEvent(key(53));
        board.tick(now + 96, false);
        if (Math.abs(board.smokeState().alpha - appearing) > 0.3) throw new Error('Interrupted board entrance jumped');
        board.show();
        board.tick(now + 112, true);
        if (board.smokeState().alpha !== 1) throw new Error('Reduce Motion must present board without travel');
        if (!board.smokeState().previousHidden) throw new Error('One session must not show pagination');
        board.handleEvent(key(125));
        if (board.smokeState().selected !== fixture.sessions[0].id) throw new Error('Arrow keys did not select a session');
        const focusBefore = board.smokeState().focused;
        board.handleEvent(key(48));
        if (board.smokeState().focused === focusBefore) throw new Error('Tab did not move keyboard focus');
        board.smokeSelect(0);
        if (!board.smokeState().allow || !board.smokeState().deny) throw new Error('Permission controls unavailable');
        board.smokePress(`${directory}/board-pressed.png`);
        if (!board.handleEvent(key(36, $.NSEventModifierFlagCommand, '\r')) || board.smokeState().allow) throw new Error('Keyboard permission not consumed once');
        const changed = { ...fixture, sessions: fixture.sessions.map(session => ({ ...session, token: session.token + '-next' })) };
        board.update(changed);
        if (board.smokeState().allow) throw new Error('Changed prompt stayed enabled');
        board.smokeSelect(0);
        if (!board.smokeState().allow) throw new Error('Review did not enable next prompt');
        board.update({ ...changed, updated: now - 2000 });
        if (board.smokeState().allow || board.smokeState().deny) throw new Error('Stale connection stayed enabled');
        board.update(changed);
        board.smokeSelect(0);
        board.snapshot(`${directory}/board.png`);
        board.update({ ...changed, sessions: Array.from({ length: 8 }, (_, i) => ({ ...changed.sessions[0], id: String(i + 1), label: `Session ${i + 1}` })) });
        if (board.smokeState().previousHidden) throw new Error('Multiple pages must expose navigation');
        board.handleEvent(key(53));
        board.tick(now + 128, true);
        if (board.smokeState().visible) throw new Error('Escape did not dismiss board with Reduce Motion');
        write(`${directory}/sessions-smoke-test`, 'native selection, keyboard focus, approvals, stale guards, pagination, interruptible motion and Reduce Motion: passed');
        boardTested = true;
        stopped = true;
      }
      if (pendingSpeech && !speechTask?.isRunning) {
        speechTask = launch('/usr/bin/say', ['--', pendingSpeech]).task;
        pendingSpeech = '';
      }
      const [taskId, clock] = activeTask(taskClocks, taskSnapshot.active) ?? [];
      const taskDuration = elapsedTask(clock, now);
      const waiting = sessionSnapshot?.sessions.filter(session => session.state === 'waiting').length ?? 0;
      const compactStatus = waiting ? `! ${waiting}` : taskDuration;
      if (compactStatus !== measuredDuration) {
        timerTextWidth = Number($(compactStatus).sizeWithAttributes(timerAttributes).width);
        measuredDuration = compactStatus;
      }
      const music = musicPresentation(track, hasArtwork);
      const hasSessions = Boolean(sessionSnapshot?.sessions.length);
      const geometryOptions = { music: music.visible, sessions: hasSessions, activity: music.visible || Boolean(taskDuration) || Boolean(awake) || hasSessions,
        statusWidth: compactStatus ? agentStatusLayout(352, timerTextWidth, 0, 0).requiredWing : 0,
        statusHeight: compactStatus ? 26 : 0 };
      if (taskDuration) {
        try {
          const data = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/avatar`, $.NSUTF8StringEncoding, null);
          avatar = data && !data.isNil() ? JSON.parse(ObjC.unwrap(data)) : undefined;
        } catch { avatar = undefined; }
      } else avatar = undefined;
      let screen = $.NSScreen.mainScreen;
      const screens = $.NSScreen.screens;
      for (let i = 0; i < Number(screens.count); i++) {
        const candidate = screens.objectAtIndex(i);
        if (candidate.respondsToSelector('safeAreaInsets') && Number(candidate.safeAreaInsets.top) > 0) {
          screen = candidate;
          break;
        }
      }
      if (!screen || screen.isNil()) break;
      const rect = (r: any): Rect => ({ x: Number(r.origin.x), y: Number(r.origin.y), width: Number(r.size.width), height: Number(r.size.height) });
      const hasSafeArea = screen.respondsToSelector('safeAreaInsets');
      const empty = { x: 0, y: 0, width: 0, height: 0 };
      const anchor = islandAnchor({ frame: rect(screen.frame), visible: rect(screen.visibleFrame),
        inset: hasSafeArea ? Number(screen.safeAreaInsets.top) : 0,
        left: hasSafeArea ? rect(screen.auxiliaryTopLeftArea) : empty,
        right: hasSafeArea ? rect(screen.auxiliaryTopRightArea) : empty });
      const current = islandGeometry(anchor, reveal.value, geometryOptions);
      const pointer = $.NSEvent.mouseLocation;
      if (Number(pointer.x) >= current.x && Number(pointer.x) <= current.x + current.width
        && Number(pointer.y) >= current.y && Number(pointer.y) <= anchor.top) {
        hoverUntil = now + 350;
      }
      expanded = pinned || board.isVisible() || now < hoverUntil;
      if (motionStarted) expanded = now - motionStarted >= 200 && now - motionStarted < 1600;
      const dt = (now - lastFrame) / 1000;
      lastFrame = now;
      const reduced = Boolean($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion);
      reveal = advanceReveal(reveal, expanded, dt, reduced);
      materialReveal = advanceReveal(materialReveal, expanded, dt, reduced, 8);
      if (motionStarted && expanded) {
        const elapsed = now - motionStarted - 200;
        if (reveal.value > 0.01 && motionMetrics.firstResponse === undefined) motionMetrics.firstResponse = elapsed;
        if (reveal.value >= 0.9 && motionMetrics.geometry90 === undefined) motionMetrics.geometry90 = elapsed;
      }
      if (motionStarted && now - motionStarted > 2700) {
        write(`${directory}/motion-metrics.json`, JSON.stringify(motionMetrics));
        stopped = true;
      }
      const geometry = islandGeometry(anchor, reveal.value, geometryOptions);
      height = geometry.height;
      panelWidth = geometry.width;
      contentTop = geometry.contentTop;
      cameraWidth = anchor.notchWidth;
      contentShift = (panelWidth - 352) / 2;
      const windowFrame = [geometry.x, geometry.y, panelWidth, height].map(value => Math.round(value * 2) / 2).join(',');
      if (windowFrame !== lastWindowFrame) {
        panel.setFrameDisplay($.NSMakeRect(geometry.x, geometry.y, panelWidth, height), false);
        material.frame = $.NSMakeRect(0, 0, panelWidth, height);
        surface.frame = $.NSMakeRect(0, 0, panelWidth, height);
        lastWindowFrame = windowFrame;
      }
      board.anchor({ centre: geometry.x + panelWidth / 2, top: geometry.y });
      const boardAnimating = board.tick(now, reduced);
      const draw = `${windowFrame}:${reveal.value.toFixed(3)}:${materialReveal.value.toFixed(3)}:${Math.floor(now / 1000)}:${paletteWire(track, palette)}`;
      if (draw !== lastDraw || (expanded && track?.playing && !reduced)) {
        if (hasLiquidGlass) material.cornerRadius = 14 + 14 * reveal.value;
        else material.layer.cornerRadius = 14 + 14 * reveal.value;
        surface.needsDisplay = true;
        lastDraw = draw;
      }
      if (awake && ((!awakeTask?.isRunning) || (awake.until !== null && now >= awake.until))) {
        stop(awakeTask); awake = undefined; awakeTask = undefined;
      }
      textValue(title, track?.title || '');
      title.toolTip = track?.title || 'Termi companion';
      textValue(artist, track?.artist || '');
      textValue(awakeLabel, `Keep awake · ${remaining(awake, now)}`);
      play.toolTip = track ? 'Play or pause' : status;
      play.image = track?.playing ? pauseImage : playImage;
      pin.image = pinned ? pinnedImage : pinImage;
      pin.toolTip = awake ? `Caffeinate ${remaining(awake, now)}. Click to pin panel.` : 'Keep panel expanded';
      textValue(compactAwake, awake?.until === null ? 'awake' : remaining(awake, now));
      compactAwake.hidden = !awake || Boolean(compactStatus);
      compactAwake.toolTip = 'Caffeinate remaining time';
      frame(cover, 20, 12, 48, 48);
      frame(title, 84, 16, 208, 21);
      frame(compactAwake, 248, 14, 56, 18);
      frame(pin, 307, 15, 30, 24);
      frame(artist, 84, 39, 220, 18);
      frame(previous, 82, 77, 48, 36);
      frame(play, 152, 77, 48, 36);
      frame(next, 222, 77, 48, 36);
      frame(awakeLabel, 20, music.visible ? 122 : 18, 280, 18);
      awakeButtons.forEach((b, i) => frame(b, 12 + i * 58, music.visible ? 145 : 46, 54, 28));
      frame(quit, 306, music.visible ? 145 : 46, 34, 28);
      frame(sessionsButton, 20, music.visible ? 190 : 88, 312, 24);
      sessionsButton.title = `agents ${sessionSnapshot?.sessions.length ?? 0}${waiting ? `  ! ${waiting} waiting` : ''}`;
      const contentOpacity = Math.max(0, Math.min(1, (reveal.value - 0.3) / 0.6));
      detailed.forEach(view => { view.hidden = contentOpacity === 0; view.alphaValue = contentOpacity; });
      sessionsButton.hidden = !hasSessions || contentOpacity === 0;
      sessionsButton.alphaValue = contentOpacity;
      pin.hidden = contentOpacity === 0;
      title.hidden = !music.visible || (anchor.notchHeight > 0 && contentOpacity === 0);
      title.alphaValue = pin.alphaValue = anchor.notchHeight > 0 ? contentOpacity : 1;
      artist.hidden = previous.hidden = play.hidden = next.hidden = !music.visible || contentOpacity === 0;
      cover.hidden = !music.artworkVisible;
      if (anchor.notchHeight > 0) {
        const coverSize = 22 + 26 * reveal.value;
        const coverTop = (anchor.notchHeight - 22) / 2 * (1 - reveal.value) + (anchor.notchHeight + 12) * reveal.value;
        position(cover, 16 + (4 + contentShift) * reveal.value, height - coverTop - coverSize, coverSize, coverSize);
        cover.layer.cornerRadius = 5 + 3 * reveal.value;
        position(compactAwake, panelWidth - 52, height - (anchor.notchHeight + 18) / 2, 44, 18);
        compactAwake.alphaValue = 1 - reveal.value;
        position(compactMusic, panelWidth - 36, height - (anchor.notchHeight + 18) / 2, 18, 18);
        compactMusic.hidden = Boolean(awake) || Boolean(compactStatus) || !track?.playing || reveal.value > 0.9;
        compactMusic.alphaValue = 1 - reveal.value;
      } else {
        position(compactAwake, panelWidth - 62, height - 31, 56, 18);
        compactAwake.alphaValue = 1 - reveal.value;
        compactMusic.hidden = true;
        const progress = reveal.value;
        const status = agentStatusLayout(panelWidth, timerTextWidth, 0, progress);
        const compactTitleX = music.artworkVisible ? 44 : 16;
        const right = compactStatus ? status.avatarX - 8 : awake ? panelWidth - 86 : panelWidth - 12;
        const titleX = compactTitleX + (84 + contentShift - compactTitleX) * progress;
        const titleWidth = Math.max(0, right - compactTitleX) * (1 - progress) + 208 * progress;
        position(title, titleX, height - contentTop - (13 + 3 * progress) - 21, titleWidth, 21);
        const coverSize = 22 + 26 * progress;
        position(cover, 12 + (8 + contentShift) * progress,
          height - contentTop - (8 + 4 * progress) - coverSize, coverSize, coverSize);
      }
      textValue(taskTimer, taskDuration);
      taskTimer.hidden = !taskDuration || waiting > 0;
      waitingButton.hidden = waiting === 0;
      waitingButton.title = compactStatus;
      waitingButton.setAccessibilityLabel(`${waiting} agents need your input. Open agent sessions.`);
      avatarTarget = taskDuration && avatar?.commands?.length && avatar.id === taskId && waiting === 0 ? taskId : undefined;
      agentAvatar.hidden = avatarTarget === undefined;
      const statusLayout = agentStatusLayout(panelWidth, timerTextWidth, anchor.notchHeight, reveal.value);
      position(taskTimer, statusLayout.timerX, height - statusLayout.top - 18, statusLayout.timerWidth, 18);
      position(waitingButton, statusLayout.timerX - 4, height - statusLayout.top - 23, statusLayout.timerWidth + 8, 28);
      position(agentAvatar, statusLayout.avatarX, height - statusLayout.top - 20, 32, 22);
      agentAvatar.needsDisplay = Boolean(taskDuration);
      previous.enabled = play.enabled = next.enabled = Boolean(track);

      if (!preview && now - lastPoll > 1800 && !mediaTask) {
        mediaTask = launch('/usr/bin/osascript', ['-l', 'JavaScript', `${directory}/media.js`], true);
        mediaStarted = now;
        lastPoll = now;
      }
      if (mediaTask && !mediaTask.task.isRunning) {
        try {
          const result = JSON.parse(text(mediaTask));
          track = settlePlayback(result.errors.length && !result.tracks.length ? undefined : result.tracks, track);
          status = result.errors.length ? 'Music access denied · check Automation settings' : 'No music playing';
        } catch { track = settlePlayback(undefined, track); status = 'Player unavailable'; }
        mediaTask = undefined;
        requestArtwork();
      }
      if (mediaTask && now - mediaStarted > 6000) {
        stop(mediaTask.task); mediaTask = undefined; track = settlePlayback(undefined, track);
        status = 'Player timed out · retrying'; requestArtwork();
      }
      if (artworkTask && now - artworkStarted > 10_000) { stop(artworkTask.task); artworkTask = undefined; }
      loadArtwork();
      if (selfTest && testStage === 0) {
        const control = testButton === awakeButtons.length ? agentAvatar : awakeButtons[testButton];
        const centre = $.NSMakePoint(Number(control.frame.origin.x) + Number(control.frame.size.width) / 2,
          Number(control.frame.origin.y) + Number(control.frame.size.height) / 2);
        const hit = material.hitTest(centre);
        if (!hit || !hit.isEqual(control)) throw new Error('Companion mouse hit missed button: ' + hit);
        const click = (type: any) => $.NSEvent.mouseEventWithTypeLocationModifierFlagsTimestampWindowNumberContextEventNumberClickCountPressure(
          type, centre, 0, $.NSProcessInfo.processInfo.systemUptime, panel.windowNumber, null, 1, 1, 1);
        app.postEventAtStart(click($.NSEventTypeLeftMouseUp), true);
        app.postEventAtStart(click($.NSEventTypeLeftMouseDown), true);
        testStarted = now;
        testStage = 1;
      } else if (selfTest && testStage === 1 && now - testStarted > 600) {
        if (testButton < 4) {
          const minutes = [undefined, 25, 60, 120][testButton];
          if (!awake || (minutes === undefined ? awake.until !== null
            : awake.until === null || Math.abs(awake.until - testStarted - minutes * 60_000) > 500)) {
            throw new Error('Caffeinate mouse action failed for button ' + testButton);
          }
          if (!awakeTask?.isRunning) throw new Error('Caffeinate did not stay alive');
        } else if (testButton === 4 && (awake || awakeTask?.isRunning)) throw new Error('Caffeinate off mouse action failed');
        if (argv.some(value => value.startsWith('--artwork=')) && !palette) throw new Error('Artwork extraction failed');
        if (argv.includes('--test-agent') && (!taskDuration || !avatar?.commands?.length || avatarError)) {
          throw new Error('Agent timer or shared avatar failed: ' + avatarError);
        }
        if (argv.includes('--test-agent') && (Number(taskTimer.frame.size.width) < timerTextWidth
          || (!pin.hidden && $.NSIntersectsRect(taskTimer.frame, pin.frame)))) {
          throw new Error('Agent duration must fit without overlapping the pin');
        }
        if (argv.includes('--self-test-no-music') && (!cover.hidden || !title.hidden || !artist.hidden || !play.hidden)) {
          throw new Error('Empty playback must not show music controls or placeholders');
        }
        if (testButton < 4 || (testButton === 4 && argv.includes('--test-agent'))) {
          testButton++;
          testStage = 0;
        } else {
          write(`${directory}/smoke-test`, 'native mouse events and all five caffeinate buttons: passed');
          stopped = true;
        }
      }
      const wire = paletteWire(track, palette);
      if (wire !== lastWire) { write(`${directory}/palette`, wire); lastWire = wire; }
      // Snapshot our own rendered view for repeatable native visual review.
      if (argv.includes('--snapshot') && now - lastSnapshot > 1500) {
        const bitmap = material.bitmapImageRepForCachingDisplayInRect(material.bounds);
        material.cacheDisplayInRectToBitmapImageRep(material.bounds, bitmap);
        bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary)
          .writeToFileAtomically(`${directory}/panel.png`, true);
        write(`${directory}/state.json`, JSON.stringify({ track, palette, expanded, height, hasLiquidGlass, anchor, geometry, nativeFrame: panel.frame, reveal: reveal.value, taskDuration, waiting, avatarCommands: avatar?.commands?.length ?? 0, musicVisible: music.visible, artworkVisible: music.artworkVisible }));
        lastSnapshot = now;
      }
      // Reap completed child handles so long sessions do not retain every poll.
      for (let i = tasks.length - 1; i >= 0; i--) if (!tasks[i].task.isRunning) tasks.splice(i, 1);
      const animating = boardAnimating || reveal.value !== (expanded ? 1 : 0) || materialReveal.value !== (expanded ? 1 : 0);
      // NSEventMaskAny is UINT64_MAX, which JXA rounds past the integer limit.
      // Bits 0 through 40 cover AppKit's defined event types and remain exact in JavaScript.
      const event = app.nextEventMatchingMaskUntilDateInModeDequeue(2 ** 41 - 1,
        $.NSDate.dateWithTimeIntervalSinceNow(1 / (animating && !reduced ? 60 : 30)), $.NSDefaultRunLoopMode, true);
      if (event && !event.isNil() && !board.handleEvent(event)) app.sendEvent(event);
      app.updateWindows;
    }
  } finally {
    board.close();
    stop(awakeTask);
    tasks.forEach(result => stop(result.task));
    write(`${directory}/palette`, '');
    panel.orderOut(null);
  }
}

(globalThis as any).runCompanion = run;
