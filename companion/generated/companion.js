(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  function __accessProp(key) {
    return this[key];
  }
  var __toCommonJS = (from) => {
    var entry = (__moduleCache ??= new WeakMap).get(from), desc;
    if (entry)
      return entry;
    entry = __defProp({}, "__esModule", { value: true });
    if (from && typeof from === "object" || typeof from === "function") {
      for (var key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(entry, key))
          __defProp(entry, key, {
            get: __accessProp.bind(from, key),
            enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
          });
    }
    __moduleCache.set(from, entry);
    return entry;
  };
  var __moduleCache;
  var __returnValue = (v) => v;
  function __exportSetter(name, newValue) {
    this[name] = __returnValue.bind(null, newValue);
  }
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, {
        get: all[name],
        enumerable: true,
        configurable: true,
        set: __exportSetter.bind(all, name)
      });
  };

  // companion/native.ts
  var exports_native = {};
  __export(exports_native, {
    run: () => run
  });

  // companion/model.ts
  var defaultPalette = [[75, 68, 144], [42, 84, 105], [104, 57, 97]];
  function startsExpanded(argv) {
    return argv.includes("--expanded");
  }
  function selectTrack(tracks, previous) {
    return tracks.find((t) => t.playing && t.source === previous?.source) ?? tracks.find((t) => t.playing) ?? tracks.find((t) => t.source === previous?.source) ?? tracks[0];
  }
  function settlePlayback(tracks, previous) {
    return tracks === undefined ? previous && { ...previous, playing: false } : selectTrack(tracks, previous);
  }
  function artworkPalette(samples) {
    const bins = new Map;
    for (const colour of samples) {
      const min = Math.min(...colour), max = Math.max(...colour);
      if (max < 35 || min > 225)
        continue;
      const key = colour.map((c) => Math.floor(c / 48)).join(",");
      const bin = bins.get(key);
      if (bin)
        bin.count++;
      else
        bins.set(key, { colour, count: 1 });
    }
    const ranked = [...bins.values()].sort((a, b) => b.count - a.count);
    if (!ranked.length)
      return;
    const colours = ranked.slice(0, 3).map((b) => b.colour);
    return [colours[0], colours[1] ?? colours[0], colours[2] ?? colours[0]];
  }
  function remaining(awake, now) {
    if (!awake)
      return "off";
    if (awake.until === null)
      return "until turned off";
    const seconds = Math.max(0, Math.ceil((awake.until - now) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }
  function caffeinateArguments(pid, minutes) {
    if (!Number.isSafeInteger(pid) || pid <= 1)
      throw new Error("Invalid owner process");
    if (minutes !== undefined && (!Number.isFinite(minutes) || minutes <= 0)) {
      throw new Error("Invalid duration");
    }
    return ["-di", "-w", String(pid), ...minutes === undefined ? [] : ["-t", String(Math.ceil(minutes * 60))]];
  }
  function paletteWire(track, palette) {
    return track?.playing && palette ? palette.flat().join(" ") : "";
  }

  // companion/media.ts
  function readMedia(artworkPath) {
    ObjC.import("AppKit");
    const applications = $.NSWorkspace.sharedWorkspace.runningApplications;
    const running = [];
    for (let i = 0;i < Number(applications.count); i++) {
      running.push(ObjC.unwrap(applications.objectAtIndex(i).bundleIdentifier));
    }
    const tracks = [];
    const errors = [];
    for (const [source, id] of [["Music", "com.apple.Music"], ["Spotify", "com.spotify.client"]]) {
      if (!running.includes(id))
        continue;
      try {
        const app = Application(id);
        const state = app.playerState();
        if (state !== "playing" && state !== "paused")
          continue;
        const current = app.currentTrack;
        const track = {
          source,
          id: String(source === "Spotify" ? current.id() : current.persistentID()),
          title: current.name(),
          artist: current.artist(),
          playing: state === "playing"
        };
        if (source === "Spotify")
          track.artwork = current.artworkUrl();
        tracks.push(track);
      } catch (error) {
        errors.push(`${source}: ${String(error)}`);
      }
    }
    return JSON.stringify({ tracks, errors, artworkPath });
  }

  // companion/island.ts
  function islandAnchor(display) {
    const leftEdge = display.left.x + display.left.width;
    const rightEdge = display.right.x;
    if (display.inset > 0 && display.left.width > 0 && display.right.width > 0 && rightEdge > leftEdge) {
      return {
        centre: (leftEdge + rightEdge) / 2,
        top: display.frame.y + display.frame.height,
        notchHeight: display.inset,
        notchWidth: rightEdge - leftEdge
      };
    }
    return {
      centre: display.frame.x + display.frame.width / 2,
      top: display.visible.y + display.visible.height - 8,
      notchHeight: 0,
      notchWidth: 0
    };
  }
  function islandGeometry(anchor, reveal) {
    const progress = Math.max(0, Math.min(1, reveal));
    const compactWidth = anchor.notchWidth ? anchor.notchWidth + 168 : 300;
    const compactHeight = anchor.notchHeight ? anchor.notchHeight + 4 : 44;
    const expandedWidth = Math.max(352, compactWidth);
    const width = compactWidth + (expandedWidth - compactWidth) * progress;
    const height = compactHeight + (196 + anchor.notchHeight - compactHeight) * progress;
    return {
      x: anchor.centre - width / 2,
      y: anchor.top - height,
      width,
      height,
      contentTop: anchor.notchHeight,
      greyOpacity: 1 - progress,
      glassOpacity: progress
    };
  }
  function advanceReveal(state, expanded, seconds, reduced) {
    const target = expanded ? 1 : 0;
    if (reduced)
      return { value: target, velocity: 0 };
    const omega = 7;
    const dt = Math.max(0, Math.min(seconds, 0.1));
    const displacement = state.value - target;
    const spring = state.velocity + omega * displacement;
    const decay = Math.exp(-omega * dt);
    const value = target + (displacement + spring * dt) * decay;
    const velocity = (state.velocity - omega * spring * dt) * decay;
    if (Math.abs(value - target) < 0.001 && Math.abs(velocity) < 0.01)
      return { value: target, velocity: 0 };
    return { value: Math.max(0, Math.min(1, value)), velocity };
  }

  // companion/tasks.ts
  function parseTasks(text) {
    const states = new Map;
    let active;
    for (const line of text.split(`
`)) {
      const current = /^active (\d+)$/.exec(line);
      if (current) {
        active = current[1];
        continue;
      }
      const task = /^(\d+) (working|waiting|idle)$/.exec(line);
      if (task)
        states.set(task[1], task[2]);
    }
    return { active, states };
  }
  function reconcileTasks(previous, snapshot, now) {
    const result = new Map;
    for (const [id, status] of snapshot.states) {
      if (status === "idle")
        continue;
      const before = previous.get(id);
      if (status === "working")
        result.set(id, before?.since != null ? before : { elapsed: before?.elapsed ?? 0, since: now });
      else if (before)
        result.set(id, { elapsed: before.elapsed + (before.since === null ? 0 : Math.max(0, now - before.since)), since: null });
    }
    return result;
  }
  function activeTask(clocks, active) {
    const selected = active === undefined ? undefined : clocks.get(active);
    return selected?.since != null ? selected : [...clocks.values()].find((clock) => clock.since !== null);
  }
  function elapsedTask(clock, now) {
    if (!clock || clock.since === null)
      return "";
    const seconds = Math.floor(Math.max(0, clock.elapsed + now - clock.since) / 1000);
    const minutes = Math.floor(seconds / 60);
    return minutes < 60 ? `${minutes}:${String(seconds % 60).padStart(2, "0")}` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  // companion/native.ts
  function run(argv) {
    ObjC.import("AppKit");
    ObjC.bindFunction("kill", ["int", ["int", "int"]]);
    const [directory, parent] = argv;
    const preview = argv.includes("--preview");
    const livePreview = argv.includes("--live-preview");
    const parentPid = Number(parent);
    if (!directory || !Number.isSafeInteger(parentPid) || parentPid <= 1)
      throw new Error("Missing owner");
    const write = (path, value) => {
      if (!$(value).writeToFileAtomicallyEncodingError(path, true, $.NSUTF8StringEncoding, null)) {
        throw new Error(`Cannot write ${path}`);
      }
    };
    write(`${directory}/media.js`, `${readMedia.toString()}
function run() { return readMedia(''); }`);
    const app = $.NSApplication.sharedApplication;
    app.setActivationPolicy(argv.includes("--review") ? $.NSApplicationActivationPolicyRegular : $.NSApplicationActivationPolicyAccessory);
    let track;
    let palette;
    let artworkKey = "";
    let awake;
    let awakeTask;
    let mediaTask;
    let artworkTask;
    let artworkOwner = "";
    let artworkGeneration = 0;
    let artworkFile = `${directory}/artwork`;
    let mediaStarted = 0;
    let artworkStarted = 0;
    let lastPoll = 0;
    let lastTaskPoll = 0;
    let taskClocks = new Map;
    let taskSnapshot = { states: new Map };
    let avatar;
    let avatarError = "";
    let lastWire = "initial";
    let status = "Connect music to follow playback";
    let connected = preview || livePreview;
    const preferences = `${ObjC.unwrap($.NSHomeDirectory())}/.config/termi`;
    const musicPreference = `${preferences}/companion-music`;
    if (!preview && !livePreview)
      connected = Boolean($.NSFileManager.defaultManager.fileExistsAtPath(musicPreference));
    let expanded = false;
    let pinned = startsExpanded(argv);
    let hoverUntil = 0;
    let height = pinned ? 196 : 44;
    let reveal = { value: pinned ? 1 : 0, velocity: 0 };
    let contentTop = 0;
    let contentShift = 0;
    let panelWidth = 352;
    let cameraWidth = 0;
    let lastFrame = Date.now();
    let lastSnapshot = 0;
    let lastDraw = "";
    let gradient;
    let gradientKey = "";
    let drawingError = "";
    let stopped = false;
    let testStage = 0;
    let testStarted = 0;
    const selfTest = argv.includes("--self-test");
    const reviewDeadline = argv.includes("--review") ? Date.now() + 60000 : Infinity;
    const tasks = [];
    const font = $.NSFont.systemFontOfSizeWeight(12, $.NSFontWeightRegular);
    const colour = (rgb, alpha = 1) => $.NSColor.colorWithCalibratedRedGreenBlueAlpha(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, alpha);
    const stop = (task) => {
      if (task?.isRunning)
        task.terminate;
    };
    const launch = (executable, args, capture = false) => {
      const task = $.NSTask.alloc.init;
      task.launchPath = executable;
      task.arguments = args;
      const pipe = $.NSPipe.pipe;
      task.standardOutput = capture ? pipe : $.NSFileHandle.fileHandleWithNullDevice;
      task.standardError = $.NSFileHandle.fileHandleWithNullDevice;
      const error = Ref();
      if (!task.launchAndReturnError(error))
        throw new Error("Could not start " + executable);
      const handle = { task, pipe };
      tasks.push(handle);
      return handle;
    };
    const text = (result) => ObjC.unwrap($.NSString.alloc.initWithDataEncoding(result.pipe.fileHandleForReading.readDataToEndOfFile, $.NSUTF8StringEncoding));
    ObjC.registerSubclass({
      name: "TermiCompanionActions",
      superclass: "NSObject",
      methods: {
        "act:": { types: ["void", ["id"]], implementation(sender) {
          try {
            const action = Number(sender.tag);
            if (action === 1) {
              $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(preferences, true, null, null);
              write(musicPreference, "enabled");
              connected = true;
              status = "Checking Apple Music and Spotify…";
              lastPoll = 0;
            } else if (action >= 10 && action <= 12 && track) {
              const method = action === 10 ? "previousTrack" : action === 11 ? "playpause" : "nextTrack";
              const id = track.source === "Music" ? "com.apple.Music" : "com.spotify.client";
              launch("/usr/bin/osascript", ["-l", "JavaScript", "-e", `Application(${JSON.stringify(id)}).${method}()`]);
              lastPoll = 0;
            } else if (action >= 20 && action <= 24) {
              stop(awakeTask);
              awakeTask = undefined;
              awake = undefined;
              if (action !== 24) {
                const minutes = [undefined, 25, 60, 120][action - 20];
                awakeTask = launch("/usr/bin/caffeinate", caffeinateArguments(Number($.NSProcessInfo.processInfo.processIdentifier), minutes)).task;
                awake = { until: minutes === undefined ? null : Date.now() + minutes * 60000 };
              }
            } else if (action === 30)
              pinned = !pinned;
            else if (action === 31)
              stopped = true;
          } catch (error) {
            status = String(error);
          }
        } }
      }
    });
    const actions = $.TermiCompanionActions.alloc.init;
    ObjC.registerSubclass({
      name: "TermiCompanionSurface",
      superclass: "NSView",
      methods: {
        "drawRect:": { implementation() {
          $.NSGraphicsContext.saveGraphicsState;
          try {
            const bounds = this.bounds;
            const radius = 14 + 14 * reveal.value;
            const path = $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(bounds, radius, radius);
            path.addClip;
            $.NSColor.colorWithCalibratedWhiteAlpha(0.32, 1 - reveal.value).setFill;
            path.fill;
            const colours = track?.playing && palette ? palette : defaultPalette;
            const reduced = Boolean($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion);
            const phase = !reduced && track?.playing ? Date.now() / 9000 : 0;
            const key = `${colours.flat().join(",")}:${reveal.value.toFixed(3)}`;
            if (key !== gradientKey) {
              const stops = $.NSMutableArray.array;
              stops.addObject(colour(colours[0], 0.24 * reveal.value));
              stops.addObject(colour(colours[1], 0.05 * reveal.value));
              stops.addObject(colour(colours[2], 0.2 * reveal.value));
              gradient = $.NSGradient.alloc.initWithColors(stops);
              gradientKey = key;
            }
            gradient.drawInRectAngle(bounds, 25 + Math.sin(phase) * 70);
            if (cameraWidth > 0) {
              $.NSColor.blackColor.setFill;
              $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect((panelWidth - cameraWidth) / 2, height - contentTop, cameraWidth, contentTop + 10), 10, 10).fill;
            }
          } catch (error) {
            if (drawingError !== String(error))
              console.log("termi companion drawing: " + String(error));
            drawingError = String(error);
          } finally {
            $.NSGraphicsContext.restoreGraphicsState;
          }
        } }
      }
    });
    ObjC.registerSubclass({
      name: "TermiAgentAvatar",
      superclass: "NSView",
      methods: {
        "drawRect:": { implementation() {
          if (!avatar?.commands)
            return;
          $.NSGraphicsContext.saveGraphicsState;
          try {
            const ink = (rgba) => $.NSColor.colorWithCalibratedRedGreenBlueAlpha(rgba[0] / 255, rgba[1] / 255, rgba[2] / 255, rgba[3] / 255);
            for (const command of avatar.commands) {
              let path;
              if (command.kind === "rect") {
                path = $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect(command.x, 22 - command.y - command.h, command.w, command.h), command.radius, command.radius);
              } else if (command.kind === "circle") {
                path = $.NSBezierPath.bezierPathWithOvalInRect($.NSMakeRect(command.x - command.radius, 22 - command.y - command.radius, command.radius * 2, command.radius * 2));
              } else {
                path = $.NSBezierPath.bezierPath;
                command.points.forEach((point, index) => {
                  const position = $.NSMakePoint(point[0], 22 - point[1]);
                  if (index === 0)
                    path.moveToPoint(position);
                  else
                    path.lineToPoint(position);
                });
                if (command.kind === "path")
                  path.closePath;
              }
              if (command.fill?.[3] > 0) {
                ink(command.fill).setFill;
                path.fill;
              }
              if (command.lineWidth > 0 && command.stroke?.[3] > 0) {
                ink(command.stroke).setStroke;
                path.lineWidth = command.lineWidth;
                path.stroke;
              }
            }
          } catch (error) {
            avatarError = String(error);
            console.log("termi avatar: " + avatarError);
          } finally {
            $.NSGraphicsContext.restoreGraphicsState;
          }
        } }
      }
    });
    const panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0, 0, 352, 44), $.NSWindowStyleMaskBorderless | $.NSWindowStyleMaskNonactivatingPanel, $.NSBackingStoreBuffered, false);
    panel.title = "Termi companion";
    panel.opaque = false;
    panel.backgroundColor = $.NSColor.clearColor;
    panel.hasShadow = true;
    panel.level = $.NSStatusWindowLevel;
    panel.hidesOnDeactivate = false;
    panel.collectionBehavior = $.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorFullScreenAuxiliary;
    const surface = $.TermiCompanionSurface.alloc.initWithFrame($.NSMakeRect(0, 0, 352, 44));
    const hasLiquidGlass = !$.NSClassFromString("NSGlassEffectView").isNil();
    const material = hasLiquidGlass ? $.NSGlassEffectView.alloc.initWithFrame(surface.frame) : $.NSVisualEffectView.alloc.initWithFrame(surface.frame);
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
      const field = $.NSTextField.labelWithString("");
      field.font = size === 11 ? font : $.NSFont.systemFontOfSizeWeight(size, $.NSFontWeightSemibold);
      field.textColor = $.NSColor.whiteColor;
      field.lineBreakMode = $.NSLineBreakByTruncatingTail;
      surface.addSubview(field);
      return field;
    };
    const symbolImage = (name, description, size = 16) => {
      const image = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription(name, description);
      return image.imageWithSymbolConfiguration($.NSImageSymbolConfiguration.configurationWithPointSizeWeight(size, $.NSFontWeightMedium));
    };
    const button = (title2, tag, tip, symbol) => {
      const control = $.NSButton.buttonWithTitleTargetAction(title2, actions, "act:");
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
    const missingArtwork = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription("music.note", "No album artwork");
    cover.image = missingArtwork;
    surface.addSubview(cover);
    const title = label(15);
    const compactAwake = label();
    compactAwake.font = $.NSFont.monospacedDigitSystemFontOfSizeWeight(11, $.NSFontWeightMedium);
    const taskTimer = label();
    taskTimer.font = $.NSFont.monospacedDigitSystemFontOfSizeWeight(11, $.NSFontWeightMedium);
    taskTimer.alignment = $.NSTextAlignmentCenter;
    taskTimer.toolTip = "Agent task elapsed time";
    const agentAvatar = $.TermiAgentAvatar.alloc.initWithFrame($.NSMakeRect(0, 0, 32, 22));
    surface.addSubview(agentAvatar);
    const compactMusic = $.NSImageView.alloc.initWithFrame($.NSMakeRect(0, 0, 18, 18));
    compactMusic.image = symbolImage("waveform", "Music");
    surface.addSubview(compactMusic);
    const artist = label();
    artist.textColor = $.NSColor.colorWithCalibratedWhiteAlpha(1, 0.65);
    const awakeLabel = label();
    awakeLabel.textColor = $.NSColor.colorWithCalibratedWhiteAlpha(1, 0.65);
    const connect = button("connect music", 1, "Allow Termi to read Apple Music and Spotify playback");
    const previous = button("", 10, "Previous track", "backward.end.fill");
    const play = button("", 11, "Play or pause", "play.fill");
    const next = button("", 12, "Next track", "forward.end.fill");
    const pin = button("", 30, "Keep panel expanded", "pin");
    const quit = button("", 31, "Hide companion until Termi restarts", "xmark");
    const playImage = symbolImage("play.fill", "Play", 20);
    const pauseImage = symbolImage("pause.fill", "Pause", 20);
    const pinImage = symbolImage("pin", "Keep panel expanded", 12);
    const pinnedImage = symbolImage("pin.fill", "Allow panel to collapse", 12);
    const awakeButtons = [
      button("", 20, "Keep Mac and display awake until turned off", "cup.and.saucer.fill"),
      button("25m", 21, "Keep awake for 25 minutes"),
      button("1h", 22, "Keep awake for one hour"),
      button("2h", 23, "Keep awake for two hours"),
      button("", 24, "Allow normal sleep", "power")
    ];
    const detailed = [artist, awakeLabel, connect, previous, play, next, quit, ...awakeButtons];
    const frame = (view, x, top, width, h) => {
      view.frame = $.NSMakeRect(x + contentShift, height - contentTop - top - h, width, h);
    };
    const loadArtwork = () => {
      if (!artworkTask || artworkTask.task.isRunning)
        return;
      const result = artworkTask;
      artworkTask = undefined;
      if (result.task.terminationStatus !== 0 || artworkOwner !== artworkKey)
        return;
      try {
        const image = $.NSImage.alloc.initWithContentsOfFile(artworkFile);
        if (!image || image.isNil())
          return;
        const bitmap = $.NSBitmapImageRep.imageRepWithData(image.TIFFRepresentation);
        if (!bitmap || bitmap.isNil())
          return;
        const samples = [];
        for (let y = 0;y < 12; y++)
          for (let x = 0;x < 12; x++) {
            const c = bitmap.colorAtXY(Math.floor((x + 0.5) * Number(bitmap.pixelsWide) / 12), Math.floor((y + 0.5) * Number(bitmap.pixelsHigh) / 12)).colorUsingColorSpace($.NSColorSpace.sRGBColorSpace);
            samples.push([Number(c.redComponent) * 255, Number(c.greenComponent) * 255, Number(c.blueComponent) * 255].map((value) => Math.max(0, Math.min(255, Math.round(value)))));
          }
        palette = artworkPalette(samples);
        cover.image = image;
      } catch {
        palette = undefined;
      }
    };
    const requestArtwork = () => {
      const key = track ? `${track.source}:${track.id}:${track.artwork ?? ""}` : "";
      if (key === artworkKey)
        return;
      artworkKey = key;
      stop(artworkTask?.task);
      artworkTask = undefined;
      palette = undefined;
      cover.image = missingArtwork;
      $.NSFileManager.defaultManager.removeItemAtPathError(artworkFile, null);
      artworkFile = `${directory}/artwork-${++artworkGeneration}`;
      if (!track)
        return;
      artworkOwner = key;
      artworkStarted = Date.now();
      if (track.source === "Spotify" && track.artwork?.startsWith("https://")) {
        artworkTask = launch("/usr/bin/curl", [
          "--fail",
          "--silent",
          "--max-time",
          "8",
          "--max-filesize",
          "10000000",
          "--proto",
          "=https",
          "--output",
          artworkFile,
          track.artwork
        ]);
      } else if (track.source === "Music") {
        const path = JSON.stringify(artworkFile);
        artworkTask = launch("/usr/bin/osascript", ["-e", `with timeout of 3 seconds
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
      track = { source: "Music", id: "preview", title: "Everything In Its Right Place", artist: "Radiohead · Kid A", playing: true };
      palette = [[213, 92, 48], [45, 93, 123], [138, 72, 131]];
      status = "Preview · no player connection";
      const savedState = argv.find((value) => value.startsWith("--state="))?.slice("--state=".length);
      if (savedState) {
        const state = JSON.parse(ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(savedState, $.NSUTF8StringEncoding, null)));
        track = state.track;
        palette = state.palette;
      }
      const fixture = argv.find((value) => value.startsWith("--artwork="))?.slice("--artwork=".length);
      if (fixture) {
        artworkTask = launch("/bin/cp", [fixture, `${directory}/artwork`]);
        artworkOwner = artworkKey;
        artworkStarted = Date.now();
      }
    }
    panel.orderFrontRegardless;
    try {
      while (!stopped && Date.now() < reviewDeadline && $.kill(parentPid, 0) === 0) {
        const now = Date.now();
        if (now - lastTaskPoll > 250) {
          try {
            const data = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/tasks`, $.NSUTF8StringEncoding, null);
            taskSnapshot = parseTasks(data && !data.isNil() ? ObjC.unwrap(data) : "");
            taskClocks = reconcileTasks(taskClocks, taskSnapshot, now);
          } catch {
            taskClocks = new Map;
          }
          lastTaskPoll = now;
        }
        const taskDuration = elapsedTask(activeTask(taskClocks, taskSnapshot.active), now);
        if (taskDuration) {
          try {
            const data = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/avatar`, $.NSUTF8StringEncoding, null);
            avatar = data && !data.isNil() ? JSON.parse(ObjC.unwrap(data)) : undefined;
          } catch {
            avatar = undefined;
          }
        } else
          avatar = undefined;
        let screen = $.NSScreen.mainScreen;
        const screens = $.NSScreen.screens;
        for (let i = 0;i < Number(screens.count); i++) {
          const candidate = screens.objectAtIndex(i);
          if (candidate.respondsToSelector("safeAreaInsets") && Number(candidate.safeAreaInsets.top) > 0) {
            screen = candidate;
            break;
          }
        }
        if (!screen || screen.isNil())
          break;
        const rect = (r) => ({ x: Number(r.origin.x), y: Number(r.origin.y), width: Number(r.size.width), height: Number(r.size.height) });
        const hasSafeArea = screen.respondsToSelector("safeAreaInsets");
        const empty = { x: 0, y: 0, width: 0, height: 0 };
        const anchor = islandAnchor({
          frame: rect(screen.frame),
          visible: rect(screen.visibleFrame),
          inset: hasSafeArea ? Number(screen.safeAreaInsets.top) : 0,
          left: hasSafeArea ? rect(screen.auxiliaryTopLeftArea) : empty,
          right: hasSafeArea ? rect(screen.auxiliaryTopRightArea) : empty
        });
        const current = islandGeometry(anchor, reveal.value);
        const pointer = $.NSEvent.mouseLocation;
        if (Number(pointer.x) >= current.x && Number(pointer.x) <= current.x + current.width && Number(pointer.y) >= current.y && Number(pointer.y) <= anchor.top) {
          hoverUntil = now + 350;
        }
        expanded = pinned || now < hoverUntil;
        const dt = Math.min((now - lastFrame) / 1000, 0.04);
        lastFrame = now;
        const reduced = Boolean($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion);
        reveal = advanceReveal(reveal, expanded, dt, reduced);
        const geometry = islandGeometry(anchor, reveal.value);
        height = geometry.height;
        panelWidth = geometry.width;
        contentTop = geometry.contentTop;
        cameraWidth = anchor.notchWidth;
        contentShift = (panelWidth - 352) / 2;
        const draw = `${geometry.x}:${anchor.top}:${panelWidth.toFixed(2)}:${height.toFixed(2)}:${reveal.value.toFixed(3)}:${Math.floor(now / 1000)}:${paletteWire(track, palette)}`;
        if (draw !== lastDraw || expanded && track?.playing && !reduced) {
          panel.setFrameDisplay($.NSMakeRect(geometry.x, geometry.y, panelWidth, height), true);
          material.frame = $.NSMakeRect(0, 0, panelWidth, height);
          if (hasLiquidGlass)
            material.cornerRadius = 14 + 14 * reveal.value;
          else
            material.layer.cornerRadius = 14 + 14 * reveal.value;
          surface.frame = $.NSMakeRect(0, 0, panelWidth, height);
          surface.needsDisplay = true;
          lastDraw = draw;
        }
        if (awake && (!awakeTask?.isRunning || awake.until !== null && now >= awake.until)) {
          stop(awakeTask);
          awake = undefined;
          awakeTask = undefined;
        }
        title.stringValue = track?.title || "termi / music";
        title.toolTip = track?.title || "Termi companion";
        artist.stringValue = track?.artist || "Your music, within reach.";
        awakeLabel.stringValue = `Keep awake · ${remaining(awake, now)}`;
        connect.toolTip = status;
        play.toolTip = track ? "Play or pause" : status;
        play.image = track?.playing ? pauseImage : playImage;
        pin.image = pinned ? pinnedImage : pinImage;
        pin.toolTip = awake ? `Caffeinate ${remaining(awake, now)}. Click to pin panel.` : "Keep panel expanded";
        compactAwake.stringValue = awake?.until === null ? "awake" : remaining(awake, now);
        compactAwake.hidden = !awake || Boolean(taskDuration);
        compactAwake.toolTip = "Caffeinate remaining time";
        frame(cover, 20, 12, 48, 48);
        frame(title, 84, 16, 208, 21);
        frame(compactAwake, 248, 14, 56, 18);
        frame(pin, 307, 15, 30, 24);
        frame(artist, 84, 39, 220, 18);
        frame(previous, 82, 77, 48, 36);
        frame(play, 152, 77, 48, 36);
        frame(next, 222, 77, 48, 36);
        frame(awakeLabel, 20, 122, 316, 18);
        awakeButtons.forEach((b, i) => frame(b, 12 + i * 58, 145, 54, 28));
        frame(quit, 306, 145, 34, 28);
        frame(connect, 12, 69, 190, 30);
        const contentOpacity = Math.max(0, Math.min(1, (reveal.value - 0.3) / 0.6));
        detailed.forEach((view) => {
          view.hidden = contentOpacity === 0;
          view.alphaValue = contentOpacity;
        });
        title.hidden = pin.hidden = anchor.notchHeight > 0 && contentOpacity === 0;
        title.alphaValue = pin.alphaValue = anchor.notchHeight > 0 ? contentOpacity : 1;
        connect.hidden = contentOpacity === 0 || connected;
        if (anchor.notchHeight > 0) {
          const coverSize = 22 + 26 * reveal.value;
          const coverTop = (anchor.notchHeight - 22) / 2 * (1 - reveal.value) + (anchor.notchHeight + 12) * reveal.value;
          cover.frame = $.NSMakeRect(16 + (4 + contentShift) * reveal.value, height - coverTop - coverSize, coverSize, coverSize);
          cover.layer.cornerRadius = 5 + 3 * reveal.value;
          compactAwake.frame = $.NSMakeRect(panelWidth - 52, height - (anchor.notchHeight + 18) / 2, 44, 18);
          compactAwake.alphaValue = 1 - reveal.value;
          compactMusic.frame = $.NSMakeRect(panelWidth - 36, height - (anchor.notchHeight + 18) / 2, 18, 18);
          compactMusic.hidden = Boolean(awake) || Boolean(taskDuration) || !track?.playing || reveal.value > 0.9;
          compactMusic.alphaValue = 1 - reveal.value;
        } else {
          compactAwake.alphaValue = 1;
          compactMusic.hidden = true;
        }
        taskTimer.stringValue = taskDuration;
        taskTimer.hidden = !taskDuration;
        agentAvatar.hidden = !taskDuration || !avatar;
        const timerTop = anchor.notchHeight > 0 ? (anchor.notchHeight - 18) / 2 : 13;
        taskTimer.frame = $.NSMakeRect(panelWidth - 50, height - timerTop - 18, 44, 18);
        agentAvatar.frame = $.NSMakeRect(panelWidth - 83, height - timerTop - 20, 32, 22);
        agentAvatar.needsDisplay = Boolean(taskDuration);
        previous.enabled = play.enabled = next.enabled = Boolean(track);
        if (!preview && connected && now - lastPoll > 1800 && !mediaTask) {
          mediaTask = launch("/usr/bin/osascript", ["-l", "JavaScript", `${directory}/media.js`], true);
          mediaStarted = now;
          lastPoll = now;
        }
        if (mediaTask && !mediaTask.task.isRunning) {
          try {
            const result = JSON.parse(text(mediaTask));
            track = settlePlayback(result.errors.length && !result.tracks.length ? undefined : result.tracks, track);
            status = result.errors.length ? "Music access denied · check Automation settings" : "No music playing";
          } catch {
            track = settlePlayback(undefined, track);
            status = "Player unavailable";
          }
          mediaTask = undefined;
          requestArtwork();
        }
        if (mediaTask && now - mediaStarted > 6000) {
          stop(mediaTask.task);
          mediaTask = undefined;
          track = settlePlayback(undefined, track);
          status = "Player timed out · retrying";
          requestArtwork();
        }
        if (artworkTask && now - artworkStarted > 1e4) {
          stop(artworkTask.task);
          artworkTask = undefined;
        }
        loadArtwork();
        if (selfTest && testStage === 0) {
          awakeButtons[1].performClick(null);
          if (!awake || awake.until === null)
            throw new Error("Timed caffeinate action failed");
          testStarted = now;
          testStage = 1;
        } else if (selfTest && testStage === 1 && now - testStarted > 600) {
          if (!awakeTask?.isRunning)
            throw new Error("Caffeinate did not stay alive");
          if (argv.some((value) => value.startsWith("--artwork=")) && !palette)
            throw new Error("Artwork extraction failed");
          if (argv.includes("--test-agent") && (!taskDuration || !avatar?.commands?.length || avatarError)) {
            throw new Error("Agent timer or shared avatar failed: " + avatarError);
          }
          awakeButtons[4].performClick(null);
          if (awake)
            throw new Error("Caffeinate off action failed");
          write(`${directory}/smoke-test`, "native buttons, caffeinate, artwork, agent timer and shared avatar: passed");
          stopped = true;
        }
        const wire = paletteWire(track, palette);
        if (wire !== lastWire) {
          write(`${directory}/palette`, wire);
          lastWire = wire;
        }
        if (argv.includes("--snapshot") && now - lastSnapshot > 1500) {
          const bitmap = material.bitmapImageRepForCachingDisplayInRect(material.bounds);
          material.cacheDisplayInRectToBitmapImageRep(material.bounds, bitmap);
          bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary).writeToFileAtomically(`${directory}/panel.png`, true);
          write(`${directory}/state.json`, JSON.stringify({ track, palette, expanded, height, hasLiquidGlass, anchor, geometry, nativeFrame: panel.frame, reveal: reveal.value, taskDuration, avatarCommands: avatar?.commands?.length ?? 0 }));
          lastSnapshot = now;
        }
        for (let i = tasks.length - 1;i >= 0; i--)
          if (!tasks[i].task.isRunning)
            tasks.splice(i, 1);
        const event = app.nextEventMatchingMaskUntilDateInModeDequeue($.NSEventMaskAny, $.NSDate.dateWithTimeIntervalSinceNow(1 / (expanded && track?.playing && !reduced ? 30 : 20)), $.NSDefaultRunLoopMode, true);
        if (event && !event.isNil())
          app.sendEvent(event);
        app.updateWindows;
      }
    } finally {
      stop(awakeTask);
      tasks.forEach((result) => stop(result.task));
      write(`${directory}/palette`, "");
      panel.orderOut(null);
    }
  }
  globalThis.runCompanion = run;
})();

function run(argv) { return globalThis.runCompanion(argv); }
