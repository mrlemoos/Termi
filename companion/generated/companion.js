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
  function musicPresentation(track, artwork) {
    const visible = track?.playing === true;
    return { visible, artworkVisible: visible && artwork };
  }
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
      top: display.frame.y + display.frame.height,
      notchHeight: 0,
      notchWidth: 0
    };
  }
  function islandGeometry(anchor, reveal, options = {}) {
    const progress = Math.max(0, Math.min(1, reveal));
    const compactWidth = anchor.notchWidth ? anchor.notchWidth + (options.activity === false ? 0 : Math.max(84, options.statusWidth ?? 0) * 2) : options.music === false ? options.activity === false ? 72 : Math.max(112, (options.statusWidth ?? 0) + 24) : 300;
    const compactHeight = anchor.notchHeight ? anchor.notchHeight + (options.activity === false ? 0 : 4) : 44;
    const expandedWidth = Math.max(352, compactWidth);
    const width = compactWidth + (expandedWidth - compactWidth) * progress;
    const expandedInset = anchor.notchHeight || options.statusHeight || 0;
    const height = compactHeight + ((options.music === false ? 94 : 196) + (options.sessions ? 28 : 0) + expandedInset - compactHeight) * progress;
    return {
      x: anchor.centre - width / 2,
      y: anchor.top - height,
      width,
      height,
      contentTop: anchor.notchHeight || expandedInset * progress,
      greyOpacity: 1 - progress,
      glassOpacity: progress
    };
  }
  function agentStatusLayout(width, measuredTextWidth, notchHeight, reveal) {
    const timerWidth = Math.max(44, Math.ceil(measuredTextWidth) + 4);
    return {
      timerWidth,
      timerX: width - 6 - timerWidth,
      avatarX: width - 6 - timerWidth - 33,
      top: notchHeight > 0 ? (notchHeight - 18) / 2 : 13 - 9 * reveal,
      requiredWing: timerWidth + 39
    };
  }
  function advanceReveal(state, expanded, seconds, reduced, omega = 20) {
    const target = expanded ? 1 : 0;
    if (reduced)
      return { value: target, velocity: 0 };
    const dt = Math.max(0, Math.min(seconds, 0.25));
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
    if (active !== undefined) {
      const clock = clocks.get(active);
      if (clock?.since != null)
        return [active, clock];
    }
    for (const entry of clocks) {
      if (entry[1].since !== null)
        return entry;
    }
  }
  function elapsedTask(clock, now) {
    if (!clock || clock.since === null)
      return "";
    const seconds = Math.floor(Math.max(0, clock.elapsed + now - clock.since) / 1000);
    const minutes = Math.floor(seconds / 60);
    return minutes < 60 ? `${minutes}:${String(seconds % 60).padStart(2, "0")}` : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  // companion/sessions.ts
  function permissionDetails(session) {
    if (!approvalFor(session))
      return;
    const lines = session.screen.split(`
`).map((line) => line.trimEnd());
    const question = lines.reduce((last, line, index) => /^(Would you like to run the following command\?|Do you want to proceed\?)$/i.test(line.trim()) ? index : last, -1);
    if (question < 0)
      return;
    const option = lines.findIndex((line, index) => index > question && /^[❯›>]?\s*[1-9]\.\s+/.test(line.trim()));
    if (option < 0)
      return;
    const after = lines.slice(question + 1, option);
    const start = after.findIndex((line) => /^\s*\$ /.test(line));
    if (start >= 0)
      return { title: "Run this command?", command: after.slice(start).join(`
`).replace(/^\s*\$ /, "").trimEnd() };
    const before = lines.slice(Math.max(0, question - 12), question);
    const heading = before.reduce((last, line, index) => /^\s*Bash command\s*$/i.test(line) ? index : last, -1);
    if (heading >= 0) {
      const command = before.slice(heading + 1).join(`
`).trim();
      if (command)
        return { title: "Run this command?", command };
    }
  }
  function parseSessions(text) {
    const data = JSON.parse(text);
    if (!Number.isFinite(data.updated) || !Array.isArray(data.sessions))
      throw new Error("Invalid sessions");
    const sessions = [];
    const ids = new Set;
    for (const session of data.sessions) {
      if (!session || !["id", "agent", "label", "cwd", "screen", "token"].every((key) => typeof session[key] === "string") || !/^\d+$/.test(session.id) || !session.token || ids.has(session.id) || !["working", "waiting", "idle"].includes(session.state) || typeof session.done !== "boolean") {
        throw new Error("Invalid session");
      }
      ids.add(session.id);
      sessions.push(session);
    }
    return { updated: data.updated, sessions, speech: data.speech === true };
  }
  function freshSessions(snapshot, now) {
    return now >= snapshot.updated && now - snapshot.updated < 1500;
  }
  function approvalFor(session) {
    if (session.state !== "waiting" || !["claude", "codex"].includes(session.agent))
      return;
    const lines = session.screen.split(`
`).map((line) => line.trim()).filter(Boolean);
    const tail = lines.slice(-16);
    const question = tail.findIndex((line) => session.agent === "codex" ? /^Would you like to run the following command\?$/i.test(line) : /^Do you want to proceed\?$/i.test(line));
    if (question < 0)
      return;
    const lastOption = tail.reduce((last, line, index) => /^[❯›>]?\s*[1-9]\.\s+/.test(line) ? index : last, -1);
    if (lastOption < 0 || tail.slice(lastOption + 1).some((line) => line.toLowerCase().replace(/^press /, "").split(/ · | or /).some((hint) => !["enter to confirm", "esc to cancel", "tab to amend"].includes(hint))))
      return;
    const options = tail.slice(question + 1).map((line) => /^([❯›>])?\s*([1-9])\.\s+(.+)$/.exec(line)).filter((match) => match !== null);
    const allow = options.filter((match) => /^(Yes|Yes, proceed|Yes, just this once)(\s*\(y\))?$/i.test(match[3]));
    const deny = options.filter((match) => /^(No|No, continue without running it|No, and tell (Codex|Claude) what to do differently)(\s*\((n|esc)\))?$/i.test(match[3]));
    const selected = options.filter((match) => match[1]);
    if (allow.length !== 1 || deny.length !== 1 || selected.length !== 1 || options.length < 2 || options.some((match, index) => Number(match[2]) !== index + 1))
      return;
    const keys = (option) => {
      const distance = options.indexOf(option) - options.indexOf(selected[0]);
      return (distance > 0 ? "\x1B[B" : "\x1B[A").repeat(Math.abs(distance)) + "\r";
    };
    return { allow: keys(allow[0]), deny: keys(deny[0]) };
  }
  function spokenUpdates(previous, current) {
    if (!previous)
      return [];
    return current.sessions.flatMap((session) => {
      const before = previous.sessions.find((item) => item.id === session.id && item.agent === session.agent);
      if (!before)
        return [];
      const name = `${session.agent}, ${session.label === session.agent ? session.cwd.split("/").filter(Boolean).pop() || "session" : session.label}`;
      if (session.state === "waiting" && before.state !== "waiting")
        return [`${name} needs your input.`];
      if (session.state === "idle" && before.state === "working")
        return [`${name} finished.`];
      return [];
    });
  }

  // companion/board-layout.ts
  function sessionBoardLayout(count, available = { width: 720, height: 720 }) {
    const width = Math.min(480, available.width - 32);
    const compact = available.height < 520;
    const padding = compact ? 16 : 20;
    const row = compact ? 56 : 64;
    const gap = compact ? 6 : 8;
    const headerHeight = compact ? 50 : 68;
    const detailHeight = compact ? 144 : 184;
    const footerHeight = compact ? 32 : 44;
    const fixed = padding * 2 + headerHeight + 12 + detailHeight + footerHeight;
    const rowsPerPage = Math.max(1, Math.min(3, Math.floor((available.height - 32 - fixed - 24) / (row + gap))));
    const rows = Math.min(rowsPerPage, Math.max(1, count));
    const paginated = count > rowsPerPage;
    const height = fixed + rows * (row + gap) + (paginated ? 24 : 0);
    let top = padding;
    const rect = (x, offset, w, h) => ({ x, y: height - offset - h, width: w, height: h });
    const header = rect(padding + 2, top, width - padding * 2 - 40, 28);
    const subtitle = rect(padding + 2, top + 32, width - padding * 2 - 40, 20);
    const close = rect(width - padding - 28, top + 2, 28, 28);
    top += headerHeight;
    const sessionRows = Array.from({ length: rows }, (_, i) => rect(padding, top + i * (row + gap), width - padding * 2, row));
    top += rows * (row + gap);
    const previous = rect(width - padding - 60, top, 28, paginated ? 24 : 0);
    const next = rect(width - padding - 28, top, 28, paginated ? 24 : 0);
    const page = rect(padding + 2, top, width - padding * 2 - 80, paginated ? 20 : 0);
    top += paginated ? 24 : 0;
    top += 12;
    const request = rect(padding, top, width - padding * 2, detailHeight);
    const info = rect(padding + 16, top + 12, width - padding * 2 - 32, 24);
    const preview = rect(padding + 16, top + 44, width - padding * 2 - 32, detailHeight - 100);
    const allow = rect(width - padding - 16 - 128, top + detailHeight - 46, 128, 34);
    const deny = rect(allow.x - 100, top + detailHeight - 46, 92, 34);
    const message = rect(padding + 2, height - padding - 28, width - padding * 2 - 160, 24);
    const focus = rect(width - padding - 144, height - padding - 32, 144, 32);
    return { width, height, rowsPerPage, header, subtitle, close, sessionRows, previous, next, page, request, info, preview, message, allow, deny, focus };
  }

  // companion/shell.ts
  function shellTokens(source) {
    const tokens = [];
    let index = 0;
    let command = true;
    while (index < source.length) {
      const start = index;
      let kind = "plain";
      const rest = source.slice(index);
      const whitespace = /^\s+/.exec(rest);
      const variable = /^\$(?:\{[^}]*\}|[A-Za-z_]\w*|\d+|[?@#!$*-])/.exec(rest);
      const operator = /^(?:&&|\|\||>>|<<|\$\(|[|;&()<>])/.exec(rest);
      if (whitespace) {
        index += whitespace[0].length;
        if (whitespace[0].includes(`
`) && source[start - 1] !== "\\")
          command = true;
      } else if (source[index] === "#" && (index === 0 || /[\s;|&]/.test(source[index - 1]))) {
        const end = source.indexOf(`
`, index);
        index = end < 0 ? source.length : end;
        kind = "comment";
      } else if (source[index] === '"' || source[index] === "'") {
        const quote = source[index++];
        while (index < source.length) {
          if (source[index] === "\\" && quote === '"') {
            index = Math.min(source.length, index + 2);
            continue;
          }
          if (source[index++] === quote)
            break;
        }
        kind = "string";
        command = false;
      } else if (variable) {
        index += variable[0].length;
        kind = "variable";
      } else if (operator) {
        index += operator[0].length;
        kind = "operator";
        command = ["&&", "||", "|", ";", "(", "$(", "&"].includes(operator[0]);
      } else {
        while (index < source.length && !/[\s'"$|;&()<>]/.test(source[index])) {
          if (source[index] === "\\" && index + 1 < source.length)
            index++;
          index++;
        }
        if (index === start)
          index++;
        const word = source.slice(start, index);
        if (/^[A-Za-z_]\w*=/.test(word))
          kind = "variable";
        else if (/^-{1,2}[^-]/.test(word))
          kind = "flag";
        else {
          kind = command ? "command" : "argument";
          command = ["sudo", "env"].includes(word) && command;
        }
      }
      tokens.push({ start, length: index - start, kind });
    }
    return tokens;
  }

  // companion/board.ts
  function createSessionBoard(writeAction) {
    let snapshot = { updated: 0, sessions: [] };
    let selected;
    let submitted = "";
    let outcome = "";
    let page = 0;
    let rowsPerPage = 3;
    let open = false;
    let reveal = { value: 0, velocity: 0 };
    let lastFrame = 0;
    let anchor;
    let origin = { x: 0, y: 0 };
    let layoutKey = "";
    let writeError = "";
    let lastFocus = -1;
    let frameKey = "";
    let commandKey = "";
    let commandRect;
    let showingCommand = false;
    const white = (alpha = 1) => $.NSColor.colorWithCalibratedWhiteAlpha(1, alpha);
    const colour = (r, g, b, a = 1) => $.NSColor.colorWithCalibratedRedGreenBlueAlpha(r / 255, g / 255, b / 255, a);
    const blue = () => colour(74, 155, 255);
    const statusColour = (session) => session.state === "waiting" ? colour(255, 190, 85) : session.state === "working" ? colour(113, 219, 167) : white(0.55);
    const providerName = (session) => ({ claude: "Claude", codex: "Codex", cursor: "Cursor", grok: "Grok" })[session.agent] ?? session.agent;
    const providerColour = (session) => session.agent === "claude" ? colour(233, 157, 121) : session.agent === "codex" ? colour(170, 212, 255) : white(0.9);
    const attributes = (size, weight, ink) => {
      const values = $.NSMutableDictionary.dictionary;
      values.setObjectForKey($.NSFont.systemFontOfSizeWeight(size, weight), $.NSFontAttributeName);
      values.setObjectForKey(ink, $.NSForegroundColorAttributeName);
      const paragraph = $.NSMutableParagraphStyle.alloc.init;
      paragraph.lineBreakMode = $.NSLineBreakByTruncatingTail;
      values.setObjectForKey(paragraph, $.NSParagraphStyleAttributeName);
      return values;
    };
    const drawText = (text2, rect, size, weight, ink) => $(text2).drawInRectWithAttributes(rect, attributes(size, weight, ink));
    const rounded = (rect, radius) => $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(rect, radius, radius);
    const symbolPalette = $.NSMutableArray.array;
    symbolPalette.addObject(white());
    const symbol = (name, size = 16) => $.NSImage.imageWithSystemSymbolNameAccessibilityDescription(name, name).imageWithSymbolConfiguration($.NSImageSymbolConfiguration.configurationWithPointSizeWeight(size, $.NSFontWeightMedium)).imageWithSymbolConfiguration($.NSImageSymbolConfiguration.configurationWithPaletteColors(symbolPalette));
    const symbols = {
      close: symbol("xmark", 10),
      previous: symbol("chevron.left", 11),
      next: symbol("chevron.right", 11),
      claude: symbol("sparkles", 17),
      codex: symbol("terminal", 17),
      cursor: symbol("cursorarrow", 17),
      grok: symbol("bolt", 17)
    };
    ObjC.registerSubclass({ name: "TermiSessionPanel", superclass: "NSPanel", methods: {
      canBecomeKeyWindow: { types: ["bool", []], implementation() {
        return true;
      } }
    } });
    const panel = $.TermiSessionPanel.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0, 0, 480, 564), $.NSWindowStyleMaskBorderless | $.NSWindowStyleMaskNonactivatingPanel, $.NSBackingStoreBuffered, false);
    panel.title = "Termi agents";
    panel.backgroundColor = $.NSColor.clearColor;
    panel.opaque = false;
    panel.hasShadow = true;
    panel.level = $.NSStatusWindowLevel;
    panel.hidesOnDeactivate = false;
    panel.collectionBehavior = $.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorFullScreenAuxiliary;
    let detailRect;
    ObjC.registerSubclass({ name: "TermiSessionSurface", superclass: "NSView", methods: {
      "drawRect:": { implementation() {
        $.NSGraphicsContext.saveGraphicsState;
        try {
          const path = rounded(this.bounds, 28);
          path.addClip;
          const solid = Boolean($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency);
          const contrast = Boolean($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldIncreaseContrast);
          (solid ? $.NSColor.colorWithCalibratedWhiteAlpha(0.12, 1) : $.NSColor.colorWithCalibratedWhiteAlpha(0.06, 0.18)).setFill;
          path.fill;
          if (detailRect) {
            const detail = rounded($.NSMakeRect(detailRect.x, detailRect.y, detailRect.width, detailRect.height), 18);
            $.NSColor.colorWithCalibratedWhiteAlpha(0, solid ? 0.3 : 0.16).setFill;
            detail.fill;
            white(contrast ? 0.5 : 0.09).setStroke;
            detail.lineWidth = 0.5;
            detail.stroke;
          }
          if (showingCommand && commandRect) {
            const well = rounded($.NSMakeRect(commandRect.x, commandRect.y, commandRect.width, commandRect.height), 10);
            $.NSColor.colorWithCalibratedWhiteAlpha(0, 0.22).setFill;
            well.fill;
            white(contrast ? 0.4 : 0.07).setStroke;
            well.lineWidth = 0.5;
            well.stroke;
          }
          white(contrast ? 0.8 : 0.17).setStroke;
          path.lineWidth = contrast ? 1.5 : 0.7;
          path.stroke;
        } finally {
          $.NSGraphicsContext.restoreGraphicsState;
        }
      } }
    } });
    const surface = $.TermiSessionSurface.alloc.initWithFrame($.NSMakeRect(0, 0, 480, 564));
    const hasLiquidGlass = !$.NSClassFromString("NSGlassEffectView").isNil();
    const material = hasLiquidGlass ? $.NSGlassEffectView.alloc.initWithFrame(surface.frame) : $.NSVisualEffectView.alloc.initWithFrame(surface.frame);
    material.appearance = $.NSAppearance.appearanceNamed($.NSAppearanceNameDarkAqua);
    if (hasLiquidGlass) {
      material.style = $.NSGlassEffectViewStyleRegular;
      material.cornerRadius = 28;
      material.contentView = surface;
    } else {
      material.material = $.NSVisualEffectMaterialHUDWindow;
      material.blendingMode = $.NSVisualEffectBlendingModeBehindWindow;
      material.state = $.NSVisualEffectStateActive;
      material.wantsLayer = true;
      material.layer.cornerRadius = 28;
      material.layer.masksToBounds = true;
      material.addSubview(surface);
    }
    panel.contentView = material;
    ObjC.registerSubclass({ name: "TermiSessionButton", superclass: "NSButton", methods: {
      "drawRect:": { implementation() {
        try {
          const bounds = this.bounds;
          const w = Number(bounds.size.width), h = Number(bounds.size.height), tag = Number(this.tag);
          const pressed = Boolean(this.cell.isHighlighted);
          const enabled = Boolean(this.enabled);
          const focused = panel.isKeyWindow && panel.firstResponder && panel.firstResponder.isEqual(this);
          if (tag >= 100) {
            const session = snapshot.sessions[page * rowsPerPage + tag - 100];
            if (!session)
              return;
            const chosen = session.id === selected?.id;
            const path = rounded($.NSInsetRect(bounds, 0.7, 0.7), 16);
            (chosen ? colour(100, 160, 240, pressed ? 0.3 : 0.17) : white(pressed ? 0.13 : 0.045)).setFill;
            path.fill;
            (chosen ? colour(140, 191, 255, 0.55) : white(0.06)).setStroke;
            path.lineWidth = chosen ? 1 : 0.5;
            path.stroke;
            const iconRect = $.NSMakeRect(12, (h - 34) / 2, 34, 34);
            providerColour(session).colorWithAlphaComponent(0.12).setFill;
            rounded(iconRect, 11).fill;
            const image = symbols[session.agent] || symbols.codex;
            image.drawInRectFromRectOperationFraction($.NSMakeRect(21, (h - 18) / 2, 18, 18), $.NSZeroRect, $.NSCompositingOperationSourceOver, 0.92);
            const status = session.state === "waiting" ? "Needs you" : session.state === "working" ? "Working" : "Ready";
            const statusWidth = session.state === "waiting" ? 77 : 67;
            const badge = rounded($.NSMakeRect(w - statusWidth - 12, 12, statusWidth, 22), 11);
            statusColour(session).colorWithAlphaComponent(0.12).setFill;
            badge.fill;
            drawText(status, $.NSMakeRect(w - statusWidth - 5, 15, statusWidth - 12, 17), 11, $.NSFontWeightSemibold, statusColour(session));
            drawText(providerName(session), $.NSMakeRect(58, 11, w - statusWidth - 82, 20), 14, $.NSFontWeightSemibold, white(enabled ? 0.98 : 0.5));
            drawText(session.label, $.NSMakeRect(58, 33, w - 76, 17), 12, $.NSFontWeightRegular, white(enabled ? 0.65 : 0.4));
          } else {
            const primary = tag === 1;
            const quiet = tag === 3;
            const path = rounded($.NSInsetRect(bounds, 0.5, 0.5), h / 2);
            if (!quiet) {
              (primary ? colour(48, 132, 246, enabled ? pressed ? 0.72 : 1 : 0.22) : white(pressed ? 0.18 : 0.08)).setFill;
              path.fill;
              if (!primary) {
                white(0.09).setStroke;
                path.lineWidth = 0.5;
                path.stroke;
              }
            }
            const image = tag === 4 ? symbols.close : tag === 5 ? symbols.previous : tag === 6 ? symbols.next : undefined;
            if (image)
              image.drawInRectFromRectOperationFraction($.NSMakeRect((w - 12) / 2, (h - 12) / 2, 12, 12), $.NSZeroRect, $.NSCompositingOperationSourceOver, enabled ? 0.75 : 0.25);
            else {
              const text2 = ObjC.unwrap(this.title);
              const attrs = attributes(13, primary ? $.NSFontWeightSemibold : $.NSFontWeightMedium, white(enabled ? primary ? 1 : 0.83 : 0.3));
              const size = $(text2).sizeWithAttributes(attrs);
              $(text2).drawInRectWithAttributes($.NSMakeRect((w - Number(size.width)) / 2, (h - Number(size.height)) / 2, Number(size.width) + 1, Number(size.height)), attrs);
            }
          }
          if (focused) {
            const path = rounded($.NSInsetRect(bounds, 1.5, 1.5), tag >= 100 ? 15 : h / 2);
            blue().setStroke;
            path.lineWidth = 2;
            path.stroke;
          }
        } catch (error) {
          console.log("termi session drawing: " + String(error));
        }
      } }
    } });
    const label = (size, weight, alpha = 1) => {
      const field = $.NSTextField.labelWithString("");
      field.font = $.NSFont.systemFontOfSizeWeight(size, weight);
      field.textColor = white(alpha);
      field.lineBreakMode = $.NSLineBreakByTruncatingTail;
      surface.addSubview(field);
      return field;
    };
    const heading = label(22, $.NSFontWeightSemibold);
    heading.stringValue = "Agent sessions";
    const subtitle = label(13, $.NSFontWeightMedium, 0.62);
    const info = label(15, $.NSFontWeightSemibold);
    const message = label(11, $.NSFontWeightMedium, 0.6);
    const pageLabel = label(11, $.NSFontWeightMedium, 0.55);
    const command = $.NSTextView.alloc.initWithFrame($.NSMakeRect(0, 0, 400, 84));
    command.editable = false;
    command.selectable = true;
    command.drawsBackground = false;
    command.font = $.NSFont.monospacedSystemFontOfSizeWeight(12, $.NSFontWeightRegular);
    command.textColor = white(0.85);
    command.textContainerInset = $.NSMakeSize(10, 8);
    command.textContainer.lineFragmentPadding = 0;
    command.horizontallyResizable = false;
    command.verticallyResizable = true;
    command.autoresizingMask = $.NSViewWidthSizable;
    command.textContainer.widthTracksTextView = true;
    const scroll = $.NSScrollView.alloc.initWithFrame(command.frame);
    scroll.documentView = command;
    scroll.drawsBackground = false;
    scroll.hasVerticalScroller = true;
    scroll.autohidesScrollers = true;
    scroll.borderType = $.NSNoBorder;
    scroll.setAccessibilityLabel("Requested command");
    surface.addSubview(scroll);
    const dismiss = () => {
      open = false;
    };
    const send = (action) => {
      try {
        writeAction(action);
        writeError = "";
        return true;
      } catch {
        writeError = "Connection unavailable";
        refresh();
        return false;
      }
    };
    const select = (session) => {
      if (!session)
        return;
      selected = session;
      page = Math.floor(snapshot.sessions.indexOf(session) / rowsPerPage);
      writeError = "";
      command.scrollRangeToVisible($.NSMakeRange(0, 0));
    };
    const respond = (choice) => {
      const current = snapshot.sessions.find((session) => session.id === selected?.id);
      const approval = current && approvalFor(current);
      if (!open || !selected || !current || current.token !== selected.token || submitted === current.token || !approval || !permissionDetails(current) || !freshSessions(snapshot, Date.now()))
        return;
      if (!send({ kind: "respond", id: current.id, token: current.token, screen: current.screen, keys: approval[choice] }))
        return;
      submitted = current.token;
      outcome = "Sending response…";
      refresh();
    };
    ObjC.registerSubclass({ name: "TermiSessionActions", superclass: "NSObject", methods: {
      "act:": { types: ["void", ["id"]], implementation(sender) {
        const tag = Number(sender.tag);
        if (tag >= 100 && tag < 103)
          select(snapshot.sessions[page * rowsPerPage + tag - 100]);
        else if (tag === 1)
          respond("allow");
        else if (tag === 2)
          respond("deny");
        else if (tag === 3 && selected) {
          if (send({ kind: "focus", id: selected.id }))
            dismiss();
        } else if (tag === 4)
          dismiss();
        else if (tag === 5)
          page = Math.max(0, page - 1);
        else if (tag === 6)
          page = Math.min(Math.max(0, Math.ceil(snapshot.sessions.length / rowsPerPage) - 1), page + 1);
        refresh();
        if (tag >= 100)
          focusSelected();
      } }
    } });
    const actions = $.TermiSessionActions.alloc.init;
    const button = (title, tag, accessibility = title) => {
      const control = $.TermiSessionButton.buttonWithTitleTargetAction(title, actions, "act:");
      control.tag = tag;
      control.bordered = false;
      control.refusesFirstResponder = false;
      control.focusRingType = $.NSFocusRingTypeNone;
      control.setButtonType($.NSButtonTypeMomentaryChange);
      control.cell.highlightsBy = $.NSChangeBackgroundCellMask;
      control.setAccessibilityLabel(accessibility);
      surface.addSubview(control);
      return control;
    };
    const rows = Array.from({ length: 3 }, (_, i) => button("", 100 + i));
    const allow = button("Allow once  ⌘↵", 1, "Allow this permission once, Command Return");
    const deny = button("Deny  ⌘⌫", 2, "Deny this permission, Command Delete");
    allow.keyEquivalent = "\r";
    allow.keyEquivalentModifierMask = $.NSEventModifierFlagCommand;
    deny.keyEquivalent = "\b";
    deny.keyEquivalentModifierMask = $.NSEventModifierFlagCommand;
    const focus = button("Open in Termi ↗", 3, "Open selected pane in Termi");
    const close = button("", 4, "Close agent sessions, Escape");
    const previous = button("", 5, "Previous agent sessions");
    const next = button("", 6, "Next agent sessions");
    const controls = [close, ...rows, previous, next, command, allow, deny, focus];
    const position = (view, rect) => {
      view.frame = $.NSMakeRect(rect.x, rect.y, rect.width, rect.height);
    };
    const texts = new WeakMap;
    const text = (field, value) => {
      if (texts.get(field) !== value) {
        field.stringValue = value;
        texts.set(field, value);
      }
    };
    const arrange = () => {
      let display = $.NSScreen.mainScreen;
      const displays = $.NSScreen.screens;
      if (anchor)
        for (let i = 0;i < Number(displays.count); i++) {
          const candidate = displays.objectAtIndex(i), bounds = candidate.frame;
          if (anchor.centre >= Number(bounds.origin.x) && anchor.centre < Number(bounds.origin.x) + Number(bounds.size.width) && anchor.top > Number(bounds.origin.y) && anchor.top <= Number(bounds.origin.y) + Number(bounds.size.height))
            display = candidate;
        }
      const visible = display.visibleFrame;
      const available = { width: Number(visible.size.width), height: anchor ? Math.min(Number(visible.size.height), anchor.top - Number(visible.origin.y)) : Number(visible.size.height) };
      const layout = sessionBoardLayout(snapshot.sessions.length, available);
      rowsPerPage = layout.rowsPerPage;
      origin = {
        x: Math.max(Number(visible.origin.x) + 16, Math.min((anchor?.centre ?? Number(visible.origin.x) + Number(visible.size.width) / 2) - layout.width / 2, Number(visible.origin.x) + Number(visible.size.width) - layout.width - 16)),
        y: anchor ? anchor.top - layout.height - 8 : Number(visible.origin.y) + (Number(visible.size.height) - layout.height) / 2
      };
      const key = `${layout.width}:${layout.height}:${layout.sessionRows.length}:${layout.rowsPerPage}`;
      if (key !== layoutKey) {
        panel.setContentSize($.NSMakeSize(layout.width, layout.height));
        material.frame = surface.frame = $.NSMakeRect(0, 0, layout.width, layout.height);
        for (const [view, rect] of [
          [heading, layout.header],
          [subtitle, layout.subtitle],
          [close, layout.close],
          [previous, layout.previous],
          [next, layout.next],
          [pageLabel, layout.page],
          [info, layout.info],
          [scroll, layout.preview],
          [message, layout.message],
          [allow, layout.allow],
          [deny, layout.deny],
          [focus, layout.focus]
        ])
          position(view, rect);
        command.setFrameSize($.NSMakeSize(layout.preview.width, Math.max(layout.preview.height, Number(command.frame.size.height))));
        layout.sessionRows.forEach((rect, i) => position(rows[i], rect));
        detailRect = layout.request;
        commandRect = layout.preview;
        surface.needsDisplay = true;
        layoutKey = key;
      }
      previous.hidden = next.hidden = pageLabel.hidden = snapshot.sessions.length <= rowsPerPage;
      return layout;
    };
    function refresh() {
      const layout = arrange(), fresh = freshSessions(snapshot, Date.now()), sessions = snapshot.sessions;
      page = Math.min(page, Math.max(0, Math.ceil(sessions.length / rowsPerPage) - 1));
      const waiting = sessions.filter((session) => session.state === "waiting").length;
      text(subtitle, !fresh ? "Connection unavailable" : waiting ? `${waiting} ${waiting === 1 ? "session needs" : "sessions need"} your attention` : `${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} · Everything up to date`);
      text(pageLabel, `${page * rowsPerPage + 1}–${Math.min(sessions.length, (page + 1) * rowsPerPage)} of ${sessions.length}`);
      rows.forEach((row, i) => {
        const session = sessions[page * rowsPerPage + i];
        row.hidden = !session || i >= layout.sessionRows.length;
        row.enabled = fresh;
        row.needsDisplay = true;
        row.setAccessibilityLabel(session ? `${session.id === selected?.id ? "Selected, " : ""}${providerName(session)}, ${session.label}, ${session.state}, ${session.cwd}` : "");
        row.toolTip = session ? `${session.label}
${session.cwd}` : "";
      });
      const current = sessions.find((session) => session.id === selected?.id);
      const unchanged = current && current.token === selected?.token;
      const details = selected && permissionDetails(selected);
      const actionable = Boolean(fresh && unchanged && submitted !== current?.token && details);
      allow.enabled = deny.enabled = actionable;
      allow.hidden = deny.hidden = !details;
      focus.enabled = Boolean(fresh && current);
      previous.enabled = page > 0;
      next.enabled = (page + 1) * rowsPerPage < sessions.length;
      text(info, !sessions.length ? "No active sessions" : !selected ? "Choose a session" : details ? details.title : current?.state === "working" ? `${providerName(current)} is working` : current?.state === "waiting" ? "Your input is needed" : "Ready when you are");
      const body = details ? details.command : !sessions.length ? "Start an agent in Termi. It will appear here automatically." : !selected ? "Follow progress and review requests without switching windows." : current?.state === "waiting" ? "Open this session in Termi to respond to the request." : current?.state === "working" ? `${selected.label}

You can keep working. We’ll let you know when you’re needed.` : `${selected.label}

Open the session to continue your work.`;
      const nextCommandKey = `${details ? "shell" : "text"}:${body}`;
      if (nextCommandKey !== commandKey) {
        showingCommand = Boolean(details);
        const base = $.NSMutableDictionary.dictionary;
        base.setObjectForKey(details ? $.NSFont.monospacedSystemFontOfSizeWeight(13, $.NSFontWeightRegular) : $.NSFont.systemFontOfSizeWeight(13, $.NSFontWeightRegular), $.NSFontAttributeName);
        base.setObjectForKey(white(0.9), $.NSForegroundColorAttributeName);
        command.textStorage.beginEditing;
        command.textStorage.setAttributedString($.NSAttributedString.alloc.init.initWithStringAttributes(body, base));
        if (details) {
          const colours = {
            plain: white(0.9),
            command: colour(131, 203, 255),
            argument: white(0.9),
            flag: colour(210, 180, 255),
            string: colour(255, 211, 142),
            variable: colour(128, 224, 184),
            operator: colour(255, 160, 169),
            comment: colour(160, 174, 191)
          };
          for (const token of shellTokens(body))
            command.textStorage.addAttributeValueRange($.NSForegroundColorAttributeName, colours[token.kind], $.NSMakeRange(token.start, token.length));
        }
        command.textStorage.endEditing;
        commandKey = nextCommandKey;
        surface.needsDisplay = true;
      }
      text(message, writeError || (!fresh ? "Reconnecting…" : !current && selected ? "Session closed" : submitted === selected?.token ? outcome : selected && !unchanged ? "Request changed. Review again." : selected ? selected.cwd : "All sessions in one place"));
      message.toolTip = selected?.cwd || "";
      controls.filter((control) => control !== command).forEach((control) => {
        control.needsDisplay = true;
      });
    }
    function focusSelected() {
      const index = snapshot.sessions.findIndex((session) => session.id === selected?.id);
      if (index >= 0)
        panel.makeFirstResponder(rows[index % rowsPerPage]);
    }
    const api = {
      update(value) {
        snapshot = value;
        refresh();
      },
      result(value) {
        if (value.token === submitted) {
          outcome = value.sent ? "Response sent" : "Response rejected";
          refresh();
        }
      },
      show(value) {
        anchor = value;
        if (!selected || !snapshot.sessions.some((session) => session.id === selected?.id))
          select(snapshot.sessions.find((session) => session.state === "waiting") || snapshot.sessions[0]);
        open = true;
        refresh();
        lastFrame = Date.now();
        panel.alphaValue = reveal.value;
        panel.setFrameOrigin($.NSMakePoint(origin.x, origin.y + 8 * (1 - reveal.value)));
        panel.makeKeyAndOrderFront(null);
        focusSelected();
      },
      anchor(value) {
        if (panel.isVisible && (anchor?.centre !== value.centre || anchor?.top !== value.top)) {
          anchor = value;
          arrange();
        }
      },
      isVisible() {
        return Boolean(panel.isVisible);
      },
      tick(now, reduced) {
        if (!panel.isVisible)
          return false;
        reveal = advanceReveal(reveal, open, (now - (lastFrame || now)) / 1000, reduced, 24);
        lastFrame = now;
        const frame = `${origin.x}:${origin.y}:${reveal.value}`;
        if (frame !== frameKey) {
          panel.alphaValue = reveal.value;
          panel.setFrameOrigin($.NSMakePoint(origin.x, origin.y + (reduced ? 0 : 8 * (1 - reveal.value))));
          frameKey = frame;
        }
        const focus2 = controls.findIndex((control) => panel.firstResponder && panel.firstResponder.isEqual(control));
        if (focus2 !== lastFocus) {
          controls.filter((control) => control !== command).forEach((control) => {
            control.needsDisplay = true;
          });
          lastFocus = focus2;
        }
        if (!open && reveal.value === 0)
          panel.orderOut(null);
        return reveal.value !== (open ? 1 : 0);
      },
      close() {
        open = false;
        reveal = { value: 0, velocity: 0 };
        panel.orderOut(null);
      },
      snapshot(path) {
        const bitmap = material.bitmapImageRepForCachingDisplayInRect(material.bounds);
        material.cacheDisplayInRectToBitmapImageRep(material.bounds, bitmap);
        bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary).writeToFileAtomically(path, true);
      },
      smokeSelect(index) {
        rows[index].performClick(null);
      },
      smokePress(path) {
        allow.highlight(true);
        api.snapshot(path);
        allow.highlight(false);
      },
      smokeState() {
        return {
          allow: Boolean(allow.enabled),
          deny: Boolean(deny.enabled),
          message: ObjC.unwrap(message.stringValue),
          selected: selected?.id,
          height: Number(panel.frame.size.height),
          rowsPerPage,
          previousHidden: Boolean(previous.hidden),
          alpha: Number(panel.alphaValue),
          visible: Boolean(panel.isVisible),
          focused: controls.findIndex((control) => panel.firstResponder && panel.firstResponder.isEqual(control)),
          hasLiquidGlass,
          terminalPreview: false
        };
      },
      handleEvent(event) {
        const window = Number(event.windowNumber);
        if (!panel.isVisible || window !== Number(panel.windowNumber) && !(window === 0 && panel.isKeyWindow) || Number(event.type) !== Number($.NSEventTypeKeyDown))
          return false;
        const key = Number(event.keyCode);
        const modifiers = Number(event.modifierFlags) & (Number($.NSEventModifierFlagCommand) | Number($.NSEventModifierFlagShift) | Number($.NSEventModifierFlagControl) | Number($.NSEventModifierFlagOption));
        if (key === 53 || modifiers === Number($.NSEventModifierFlagCommand) && key === 13) {
          dismiss();
          return true;
        }
        if (modifiers === 0 && [125, 126].includes(key) && !panel.firstResponder.isEqual(command) && freshSessions(snapshot, Date.now())) {
          const index = snapshot.sessions.findIndex((session) => session.id === selected?.id);
          select(snapshot.sessions[Math.max(0, Math.min(snapshot.sessions.length - 1, index + (key === 125 ? 1 : -1)))]);
          refresh();
          focusSelected();
          return true;
        }
        if ((modifiers === 0 || modifiers === Number($.NSEventModifierFlagShift)) && key === 48) {
          const available = controls.filter((control) => !control.hidden && (control === command || control.enabled));
          const index = available.findIndex((control) => panel.firstResponder.isEqual(control));
          panel.makeFirstResponder(available[(index + (modifiers ? -1 : 1) + available.length) % available.length]);
          return true;
        }
        if (modifiers !== Number($.NSEventModifierFlagCommand))
          return false;
        if (key === 36) {
          respond("allow");
          return true;
        }
        if (key === 51) {
          respond("deny");
          return true;
        }
        return false;
      }
    };
    return api;
  }

  // companion/native.ts
  function run(argv) {
    ObjC.import("AppKit");
    ObjC.bindFunction("kill", ["int", ["int", "int"]]);
    const [directory, parent] = argv;
    const preview = argv.includes("--preview");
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
    let sessionSnapshot;
    let speechTask;
    let pendingSpeech = "";
    let taskAgeSeeded = false;
    let measuredDuration = "";
    let timerTextWidth = 0;
    let taskClocks = new Map;
    let taskSnapshot = { states: new Map };
    let avatar;
    let avatarTarget;
    let avatarError = "";
    let lastWire = "initial";
    let status = "No music playing";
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
    const motionMetrics = {};
    let lastSnapshot = 0;
    let lastDraw = "";
    let lastWindowFrame = "";
    let gradient;
    let gradientKey = "";
    let drawingError = "";
    let stopped = false;
    let testStage = 0;
    let testButton = 0;
    let testStarted = 0;
    let boardTested = false;
    const selfTest = argv.includes("--self-test");
    const reviewDeadline = argv.includes("--review") ? Date.now() + (argv.includes("--recording-preview") ? 600000 : 60000) : Infinity;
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
    const sendAction = (action) => write(`${directory}/action`, JSON.stringify(action));
    const board = createSessionBoard(sendAction);
    ObjC.registerSubclass({
      name: "TermiCompanionActions",
      superclass: "NSObject",
      methods: {
        "act:": { types: ["void", ["id"]], implementation(sender) {
          try {
            const action = Number(sender.tag);
            if (action >= 10 && action <= 12 && track) {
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
            else if (action === 32)
              board.show({
                centre: Number(panel.frame.origin.x) + Number(panel.frame.size.width) / 2,
                top: Number(panel.frame.origin.y)
              });
            else if (action === 33 && avatarTarget !== undefined)
              sendAction({ kind: "focus", id: avatarTarget });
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
            $.NSColor.blackColor.setFill;
            path.fill;
            const colours = track?.playing && palette ? palette : defaultPalette;
            const reduced = Boolean($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion);
            const phase = !reduced && track?.playing ? Date.now() / 9000 : 0;
            const key = `${colours.flat().join(",")}:${materialReveal.value.toFixed(3)}`;
            if (key !== gradientKey) {
              const stops = $.NSMutableArray.array;
              const tint = track?.playing && palette ? materialReveal.value : 0;
              stops.addObject(colour(colours[0], 0.24 * tint));
              stops.addObject(colour(colours[1], 0.05 * tint));
              stops.addObject(colour(colours[2], 0.2 * tint));
              gradient = $.NSGradient.alloc.initWithColors(stops);
              gradientKey = key;
            }
            gradient.drawInRectAngle(bounds, 25 + Math.sin(phase) * 70);
            if ($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency || $.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldIncreaseContrast) {
              $.NSColor.blackColor.setFill;
              path.fill;
            }
            if (cameraWidth > 0) {
              $.NSColor.blackColor.setFill;
              $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect((panelWidth - cameraWidth) / 2, height - contentTop, cameraWidth, contentTop + 10), 10, 10).fill;
            }
            if ($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldIncreaseContrast) {
              $.NSColor.whiteColor.setStroke;
              path.lineWidth = 1;
              path.stroke;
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
      superclass: "NSButton",
      methods: {
        "acceptsFirstMouse:": { types: ["bool", ["id"]], implementation() {
          return true;
        } },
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
                  const position2 = $.NSMakePoint(point[0], 22 - point[1]);
                  if (index === 0)
                    path.moveToPoint(position2);
                  else
                    path.lineToPoint(position2);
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
    const blankArtwork = $.NSImage.alloc.initWithSize($.NSMakeSize(1, 1));
    surface.addSubview(cover);
    const title = label(15);
    const compactAwake = label();
    compactAwake.font = $.NSFont.monospacedDigitSystemFontOfSizeWeight(11, $.NSFontWeightMedium);
    const taskTimer = label();
    taskTimer.font = $.NSFont.monospacedDigitSystemFontOfSizeWeight(11, $.NSFontWeightMedium);
    taskTimer.alignment = $.NSTextAlignmentCenter;
    taskTimer.toolTip = "Agent task elapsed time";
    const waitingButton = button("", 32, "Review agents that need your input");
    waitingButton.font = taskTimer.font;
    waitingButton.alignment = $.NSTextAlignmentCenter;
    const timerAttributes = $.NSMutableDictionary.dictionary;
    timerAttributes.setObjectForKey(taskTimer.font, $.NSFontAttributeName);
    const agentAvatar = $.TermiAgentAvatar.buttonWithTitleTargetAction("", actions, "act:");
    agentAvatar.tag = 33;
    agentAvatar.bordered = false;
    agentAvatar.toolTip = "Open running agent in Termi";
    agentAvatar.setAccessibilityLabel("Open running agent in Termi");
    surface.addSubview(agentAvatar);
    const compactMusic = $.NSImageView.alloc.initWithFrame($.NSMakeRect(0, 0, 18, 18));
    compactMusic.image = symbolImage("waveform", "Music");
    surface.addSubview(compactMusic);
    const artist = label();
    artist.textColor = $.NSColor.colorWithCalibratedWhiteAlpha(1, 0.65);
    const awakeLabel = label();
    awakeLabel.textColor = $.NSColor.colorWithCalibratedWhiteAlpha(1, 0.65);
    const previous = button("", 10, "Previous track", "backward.end.fill");
    const play = button("", 11, "Play or pause", "play.fill");
    const next = button("", 12, "Next track", "forward.end.fill");
    const pin = button("", 30, "Keep panel expanded", "pin");
    const quit = button("", 31, "Hide companion until Termi restarts", "xmark");
    const sessionsButton = button("agents", 32, "Inspect agent sessions and permissions");
    sessionsButton.font = $.NSFont.monospacedSystemFontOfSizeWeight(11, $.NSFontWeightRegular);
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
    const detailed = [artist, awakeLabel, previous, play, next, quit, ...awakeButtons];
    const frames = new WeakMap;
    const position = (view, x, y, width, h) => {
      const values = [x, y, width, h].map((value) => Math.round(value * 2) / 2);
      const key = values.join(",");
      if (frames.get(view) === key)
        return;
      view.frame = $.NSMakeRect(...values);
      frames.set(view, key);
    };
    const texts = new WeakMap;
    const textValue = (view, value) => {
      if (texts.get(view) !== value) {
        view.stringValue = value;
        texts.set(view, value);
      }
    };
    const frame = (view, x, top, width, h) => {
      position(view, x + contentShift, height - contentTop - top - h, width, h);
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
        hasArtwork = true;
      } catch {
        palette = undefined;
      }
    };
    const requestArtwork = () => {
      const key = track?.playing ? `${track.source}:${track.id}:${track.artwork ?? ""}` : "";
      if (key === artworkKey)
        return;
      artworkKey = key;
      stop(artworkTask?.task);
      artworkTask = undefined;
      palette = undefined;
      cover.image = blankArtwork;
      hasArtwork = false;
      $.NSFileManager.defaultManager.removeItemAtPathError(artworkFile, null);
      artworkFile = `${directory}/artwork-${++artworkGeneration}`;
      if (!track?.playing)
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
      if (argv.includes("--self-test-no-music")) {
        track = undefined;
        artworkKey = "previous-track";
        requestArtwork();
      }
    }
    panel.orderFrontRegardless;
    try {
      while (!stopped && Date.now() < reviewDeadline && $.kill(parentPid, 0) === 0) {
        const now = Date.now();
        if (argv.includes("--self-test-motion") && motionStarted === 0)
          motionStarted = now;
        if (now - lastTaskPoll > 250) {
          try {
            const data = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/sessions`, $.NSUTF8StringEncoding, null);
            const next2 = parseSessions(data && !data.isNil() ? ObjC.unwrap(data) : "{}");
            if (!freshSessions(next2, now))
              throw new Error("Stale sessions");
            if (next2.speech) {
              const updates = spokenUpdates(sessionSnapshot, next2);
              if (updates.length)
                pendingSpeech = updates.slice(0, 3).join(" ").slice(0, 320);
            } else {
              pendingSpeech = "";
              stop(speechTask);
              speechTask = undefined;
            }
            sessionSnapshot = next2;
            board.update(next2);
            const result = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/action-result`, $.NSUTF8StringEncoding, null);
            if (result && !result.isNil())
              board.result(JSON.parse(ObjC.unwrap(result)));
          } catch {
            sessionSnapshot = undefined;
            pendingSpeech = "";
            stop(speechTask);
            speechTask = undefined;
            board.update({ updated: 0, sessions: [] });
          }
          try {
            const data = $.NSString.stringWithContentsOfFileEncodingError(`${directory}/tasks`, $.NSUTF8StringEncoding, null);
            taskSnapshot = parseTasks(data && !data.isNil() ? ObjC.unwrap(data) : "");
            taskClocks = reconcileTasks(taskClocks, taskSnapshot, now);
            const age = Number(argv.find((value) => value.startsWith("--task-age="))?.slice("--task-age=".length) ?? 0);
            if (preview && !taskAgeSeeded && Number.isFinite(age) && age > 0 && taskClocks.size > 0) {
              for (const clock2 of taskClocks.values())
                if (clock2.since !== null)
                  clock2.since -= age * 1000;
              taskAgeSeeded = true;
            }
          } catch {
            taskClocks = new Map;
          }
          lastTaskPoll = now;
        }
        if (argv.includes("--self-test-sessions") && !boardTested && sessionSnapshot) {
          const fixture = sessionSnapshot;
          board.show();
          const key = (code, modifiers = 0, characters = "") => $.NSEvent.keyEventWithTypeLocationModifierFlagsTimestampWindowNumberContextCharactersCharactersIgnoringModifiersIsARepeatKeyCode($.NSEventTypeKeyDown, $.NSMakePoint(0, 0), modifiers, $.NSProcessInfo.processInfo.systemUptime, $.NSApp.keyWindow.windowNumber, null, characters, characters, false, code);
          board.tick(now + 80, false);
          const appearing = board.smokeState().alpha;
          if (!(appearing > 0 && appearing < 1))
            throw new Error("Board entrance did not spring from its current value");
          board.handleEvent(key(53));
          board.tick(now + 96, false);
          if (Math.abs(board.smokeState().alpha - appearing) > 0.3)
            throw new Error("Interrupted board entrance jumped");
          board.show();
          board.tick(now + 112, true);
          if (board.smokeState().alpha !== 1)
            throw new Error("Reduce Motion must present board without travel");
          if (!board.smokeState().previousHidden)
            throw new Error("One session must not show pagination");
          board.handleEvent(key(125));
          if (board.smokeState().selected !== fixture.sessions[0].id)
            throw new Error("Arrow keys did not select a session");
          const focusBefore = board.smokeState().focused;
          board.handleEvent(key(48));
          if (board.smokeState().focused === focusBefore)
            throw new Error("Tab did not move keyboard focus");
          board.smokeSelect(0);
          if (!board.smokeState().allow || !board.smokeState().deny)
            throw new Error("Permission controls unavailable");
          board.smokePress(`${directory}/board-pressed.png`);
          if (!board.handleEvent(key(36, $.NSEventModifierFlagCommand, "\r")) || board.smokeState().allow)
            throw new Error("Keyboard permission not consumed once");
          const changed = { ...fixture, sessions: fixture.sessions.map((session) => ({ ...session, token: session.token + "-next" })) };
          board.update(changed);
          if (board.smokeState().allow)
            throw new Error("Changed prompt stayed enabled");
          board.smokeSelect(0);
          if (!board.smokeState().allow)
            throw new Error("Review did not enable next prompt");
          board.update({ ...changed, updated: now - 2000 });
          if (board.smokeState().allow || board.smokeState().deny)
            throw new Error("Stale connection stayed enabled");
          board.update(changed);
          board.smokeSelect(0);
          board.snapshot(`${directory}/board.png`);
          board.update({ ...changed, sessions: Array.from({ length: 8 }, (_, i) => ({ ...changed.sessions[0], id: String(i + 1), label: `Session ${i + 1}` })) });
          if (board.smokeState().previousHidden)
            throw new Error("Multiple pages must expose navigation");
          board.handleEvent(key(53));
          board.tick(now + 128, true);
          if (board.smokeState().visible)
            throw new Error("Escape did not dismiss board with Reduce Motion");
          write(`${directory}/sessions-smoke-test`, "native selection, keyboard focus, approvals, stale guards, pagination, interruptible motion and Reduce Motion: passed");
          boardTested = true;
          stopped = true;
        }
        if (pendingSpeech && !speechTask?.isRunning) {
          speechTask = launch("/usr/bin/say", ["--", pendingSpeech]).task;
          pendingSpeech = "";
        }
        const [taskId, clock] = activeTask(taskClocks, taskSnapshot.active) ?? [];
        const taskDuration = elapsedTask(clock, now);
        const waiting = sessionSnapshot?.sessions.filter((session) => session.state === "waiting").length ?? 0;
        const compactStatus = waiting ? `! ${waiting}` : taskDuration;
        if (compactStatus !== measuredDuration) {
          timerTextWidth = Number($(compactStatus).sizeWithAttributes(timerAttributes).width);
          measuredDuration = compactStatus;
        }
        const music = musicPresentation(track, hasArtwork);
        const hasSessions = Boolean(sessionSnapshot?.sessions.length);
        const geometryOptions = {
          music: music.visible,
          sessions: hasSessions,
          activity: music.visible || Boolean(taskDuration) || Boolean(awake) || hasSessions,
          statusWidth: compactStatus ? agentStatusLayout(352, timerTextWidth, 0, 0).requiredWing : 0,
          statusHeight: compactStatus ? 26 : 0
        };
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
        const current = islandGeometry(anchor, reveal.value, geometryOptions);
        const pointer = $.NSEvent.mouseLocation;
        if (Number(pointer.x) >= current.x && Number(pointer.x) <= current.x + current.width && Number(pointer.y) >= current.y && Number(pointer.y) <= anchor.top) {
          hoverUntil = now + 350;
        }
        expanded = pinned || board.isVisible() || now < hoverUntil;
        if (motionStarted)
          expanded = now - motionStarted >= 200 && now - motionStarted < 1600;
        const dt = (now - lastFrame) / 1000;
        lastFrame = now;
        const reduced = Boolean($.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion);
        reveal = advanceReveal(reveal, expanded, dt, reduced);
        materialReveal = advanceReveal(materialReveal, expanded, dt, reduced, 8);
        if (motionStarted && expanded) {
          const elapsed = now - motionStarted - 200;
          if (reveal.value > 0.01 && motionMetrics.firstResponse === undefined)
            motionMetrics.firstResponse = elapsed;
          if (reveal.value >= 0.9 && motionMetrics.geometry90 === undefined)
            motionMetrics.geometry90 = elapsed;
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
        const windowFrame = [geometry.x, geometry.y, panelWidth, height].map((value) => Math.round(value * 2) / 2).join(",");
        if (windowFrame !== lastWindowFrame) {
          panel.setFrameDisplay($.NSMakeRect(geometry.x, geometry.y, panelWidth, height), false);
          material.frame = $.NSMakeRect(0, 0, panelWidth, height);
          surface.frame = $.NSMakeRect(0, 0, panelWidth, height);
          lastWindowFrame = windowFrame;
        }
        board.anchor({ centre: geometry.x + panelWidth / 2, top: geometry.y });
        const boardAnimating = board.tick(now, reduced);
        const draw = `${windowFrame}:${reveal.value.toFixed(3)}:${materialReveal.value.toFixed(3)}:${Math.floor(now / 1000)}:${paletteWire(track, palette)}`;
        if (draw !== lastDraw || expanded && track?.playing && !reduced) {
          if (hasLiquidGlass)
            material.cornerRadius = 14 + 14 * reveal.value;
          else
            material.layer.cornerRadius = 14 + 14 * reveal.value;
          surface.needsDisplay = true;
          lastDraw = draw;
        }
        if (awake && (!awakeTask?.isRunning || awake.until !== null && now >= awake.until)) {
          stop(awakeTask);
          awake = undefined;
          awakeTask = undefined;
        }
        textValue(title, track?.title || "");
        title.toolTip = track?.title || "Termi companion";
        textValue(artist, track?.artist || "");
        textValue(awakeLabel, `Keep awake · ${remaining(awake, now)}`);
        play.toolTip = track ? "Play or pause" : status;
        play.image = track?.playing ? pauseImage : playImage;
        pin.image = pinned ? pinnedImage : pinImage;
        pin.toolTip = awake ? `Caffeinate ${remaining(awake, now)}. Click to pin panel.` : "Keep panel expanded";
        textValue(compactAwake, awake?.until === null ? "awake" : remaining(awake, now));
        compactAwake.hidden = !awake || Boolean(compactStatus);
        compactAwake.toolTip = "Caffeinate remaining time";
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
        sessionsButton.title = `agents ${sessionSnapshot?.sessions.length ?? 0}${waiting ? `  ! ${waiting} waiting` : ""}`;
        const contentOpacity = Math.max(0, Math.min(1, (reveal.value - 0.3) / 0.6));
        detailed.forEach((view) => {
          view.hidden = contentOpacity === 0;
          view.alphaValue = contentOpacity;
        });
        sessionsButton.hidden = !hasSessions || contentOpacity === 0;
        sessionsButton.alphaValue = contentOpacity;
        pin.hidden = contentOpacity === 0;
        title.hidden = !music.visible || anchor.notchHeight > 0 && contentOpacity === 0;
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
          const status2 = agentStatusLayout(panelWidth, timerTextWidth, 0, progress);
          const compactTitleX = music.artworkVisible ? 44 : 16;
          const right = compactStatus ? status2.avatarX - 8 : awake ? panelWidth - 86 : panelWidth - 12;
          const titleX = compactTitleX + (84 + contentShift - compactTitleX) * progress;
          const titleWidth = Math.max(0, right - compactTitleX) * (1 - progress) + 208 * progress;
          position(title, titleX, height - contentTop - (13 + 3 * progress) - 21, titleWidth, 21);
          const coverSize = 22 + 26 * progress;
          position(cover, 12 + (8 + contentShift) * progress, height - contentTop - (8 + 4 * progress) - coverSize, coverSize, coverSize);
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
          const control = testButton === awakeButtons.length ? agentAvatar : awakeButtons[testButton];
          const centre = $.NSMakePoint(Number(control.frame.origin.x) + Number(control.frame.size.width) / 2, Number(control.frame.origin.y) + Number(control.frame.size.height) / 2);
          const hit = material.hitTest(centre);
          if (!hit || !hit.isEqual(control))
            throw new Error("Companion mouse hit missed button: " + hit);
          const click = (type) => $.NSEvent.mouseEventWithTypeLocationModifierFlagsTimestampWindowNumberContextEventNumberClickCountPressure(type, centre, 0, $.NSProcessInfo.processInfo.systemUptime, panel.windowNumber, null, 1, 1, 1);
          app.postEventAtStart(click($.NSEventTypeLeftMouseUp), true);
          app.postEventAtStart(click($.NSEventTypeLeftMouseDown), true);
          testStarted = now;
          testStage = 1;
        } else if (selfTest && testStage === 1 && now - testStarted > 600) {
          if (testButton < 4) {
            const minutes = [undefined, 25, 60, 120][testButton];
            if (!awake || (minutes === undefined ? awake.until !== null : awake.until === null || Math.abs(awake.until - testStarted - minutes * 60000) > 500)) {
              throw new Error("Caffeinate mouse action failed for button " + testButton);
            }
            if (!awakeTask?.isRunning)
              throw new Error("Caffeinate did not stay alive");
          } else if (testButton === 4 && (awake || awakeTask?.isRunning))
            throw new Error("Caffeinate off mouse action failed");
          if (argv.some((value) => value.startsWith("--artwork=")) && !palette)
            throw new Error("Artwork extraction failed");
          if (argv.includes("--test-agent") && (!taskDuration || !avatar?.commands?.length || avatarError)) {
            throw new Error("Agent timer or shared avatar failed: " + avatarError);
          }
          if (argv.includes("--test-agent") && (Number(taskTimer.frame.size.width) < timerTextWidth || !pin.hidden && $.NSIntersectsRect(taskTimer.frame, pin.frame))) {
            throw new Error("Agent duration must fit without overlapping the pin");
          }
          if (argv.includes("--self-test-no-music") && (!cover.hidden || !title.hidden || !artist.hidden || !play.hidden)) {
            throw new Error("Empty playback must not show music controls or placeholders");
          }
          if (testButton < 4 || testButton === 4 && argv.includes("--test-agent")) {
            testButton++;
            testStage = 0;
          } else {
            write(`${directory}/smoke-test`, "native mouse events and all five caffeinate buttons: passed");
            stopped = true;
          }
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
          write(`${directory}/state.json`, JSON.stringify({ track, palette, expanded, height, hasLiquidGlass, anchor, geometry, nativeFrame: panel.frame, reveal: reveal.value, taskDuration, waiting, avatarCommands: avatar?.commands?.length ?? 0, musicVisible: music.visible, artworkVisible: music.artworkVisible }));
          lastSnapshot = now;
        }
        for (let i = tasks.length - 1;i >= 0; i--)
          if (!tasks[i].task.isRunning)
            tasks.splice(i, 1);
        const animating = boardAnimating || reveal.value !== (expanded ? 1 : 0) || materialReveal.value !== (expanded ? 1 : 0);
        const event = app.nextEventMatchingMaskUntilDateInModeDequeue(2 ** 41 - 1, $.NSDate.dateWithTimeIntervalSinceNow(1 / (animating && !reduced ? 60 : 30)), $.NSDefaultRunLoopMode, true);
        if (event && !event.isNil() && !board.handleEvent(event))
          app.sendEvent(event);
        app.updateWindows;
      }
    } finally {
      board.close();
      stop(awakeTask);
      tasks.forEach((result) => stop(result.task));
      write(`${directory}/palette`, "");
      panel.orderOut(null);
    }
  }
  globalThis.runCompanion = run;
})();

function run(argv) { return globalThis.runCompanion(argv); }
