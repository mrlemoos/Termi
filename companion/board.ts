import { approvalFor, freshSessions, permissionDetails, type Session, type Sessions } from './sessions';
import { advanceReveal, type Rect } from './island';
import { sessionBoardLayout } from './board-layout';
import { shellTokens, type ShellKind } from './shell';

declare const ObjC: any;
declare const $: any;

export function createSessionBoard(writeAction: (action: object) => void) {
  let snapshot: Sessions = { updated: 0, sessions: [] };
  let selected: Session | undefined;
  let submitted = '';
  let outcome = '';
  let page = 0;
  let rowsPerPage = 3;
  let open = false;
  let reveal = { value: 0, velocity: 0 };
  let lastFrame = 0;
  let anchor: { centre: number; top: number } | undefined;
  let origin = { x: 0, y: 0 };
  let layoutKey = '';
  let writeError = '';
  let lastFocus = -1;
  let frameKey = '';
  let commandKey = '';
  let commandRect: Rect | undefined;
  let showingCommand = false;
  const white = (alpha = 1) => $.NSColor.colorWithCalibratedWhiteAlpha(1, alpha);
  const colour = (r: number, g: number, b: number, a = 1) => $.NSColor.colorWithCalibratedRedGreenBlueAlpha(r / 255, g / 255, b / 255, a);
  const blue = () => colour(74, 155, 255);
  const statusColour = (session: Session) => session.state === 'waiting' ? colour(255, 190, 85)
    : session.state === 'working' ? colour(113, 219, 167) : white(0.55);
  const providerName = (session: Session) => ({ claude: 'Claude', codex: 'Codex', cursor: 'Cursor', grok: 'Grok' })[session.agent] ?? session.agent;
  const providerColour = (session: Session) => session.agent === 'claude' ? colour(233, 157, 121) : session.agent === 'codex' ? colour(170, 212, 255) : white(0.9);
  const attributes = (size: number, weight: any, ink: any) => {
    const values = $.NSMutableDictionary.dictionary;
    values.setObjectForKey($.NSFont.systemFontOfSizeWeight(size, weight), $.NSFontAttributeName);
    values.setObjectForKey(ink, $.NSForegroundColorAttributeName);
    const paragraph = $.NSMutableParagraphStyle.alloc.init;
    paragraph.lineBreakMode = $.NSLineBreakByTruncatingTail;
    values.setObjectForKey(paragraph, $.NSParagraphStyleAttributeName);
    return values;
  };
  const drawText = (text: string, rect: any, size: number, weight: any, ink: any) => $(text).drawInRectWithAttributes(rect, attributes(size, weight, ink));
  const rounded = (rect: any, radius: number) => $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(rect, radius, radius);
  const symbolPalette = $.NSMutableArray.array;
  symbolPalette.addObject(white());
  const symbol = (name: string, size = 16) => $.NSImage.imageWithSystemSymbolNameAccessibilityDescription(name, name)
    .imageWithSymbolConfiguration($.NSImageSymbolConfiguration.configurationWithPointSizeWeight(size, $.NSFontWeightMedium))
    .imageWithSymbolConfiguration($.NSImageSymbolConfiguration.configurationWithPaletteColors(symbolPalette));
  const symbols = { close: symbol('xmark', 10), previous: symbol('chevron.left', 11), next: symbol('chevron.right', 11),
    claude: symbol('sparkles', 17), codex: symbol('terminal', 17), cursor: symbol('cursorarrow', 17), grok: symbol('bolt', 17) };

  ObjC.registerSubclass({ name: 'TermiSessionPanel', superclass: 'NSPanel', methods: {
    canBecomeKeyWindow: { types: ['bool', []], implementation() { return true; } },
  } });
  const panel = $.TermiSessionPanel.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(0, 0, 480, 564), $.NSWindowStyleMaskBorderless | $.NSWindowStyleMaskNonactivatingPanel,
    $.NSBackingStoreBuffered, false);
  panel.title = 'Termi agents';
  panel.backgroundColor = $.NSColor.clearColor;
  panel.opaque = false;
  panel.hasShadow = true;
  panel.level = $.NSStatusWindowLevel;
  panel.hidesOnDeactivate = false;
  panel.collectionBehavior = $.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorFullScreenAuxiliary;
  let detailRect: Rect | undefined;
  ObjC.registerSubclass({ name: 'TermiSessionSurface', superclass: 'NSView', methods: {
    'drawRect:': { implementation(this: any) {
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
          $.NSColor.colorWithCalibratedWhiteAlpha(0, solid ? 0.3 : 0.16).setFill; detail.fill;
          white(contrast ? 0.5 : 0.09).setStroke; detail.lineWidth = 0.5; detail.stroke;
        }
        if (showingCommand && commandRect) {
          const well = rounded($.NSMakeRect(commandRect.x, commandRect.y, commandRect.width, commandRect.height), 10);
          $.NSColor.colorWithCalibratedWhiteAlpha(0, 0.22).setFill; well.fill;
          white(contrast ? 0.4 : 0.07).setStroke; well.lineWidth = 0.5; well.stroke;
        }
        white(contrast ? 0.8 : 0.17).setStroke; path.lineWidth = contrast ? 1.5 : 0.7; path.stroke;
      } finally { $.NSGraphicsContext.restoreGraphicsState; }
    } },
  } });
  const surface = $.TermiSessionSurface.alloc.initWithFrame($.NSMakeRect(0, 0, 480, 564));
  const hasLiquidGlass = !$.NSClassFromString('NSGlassEffectView').isNil();
  const material = hasLiquidGlass ? $.NSGlassEffectView.alloc.initWithFrame(surface.frame)
    : $.NSVisualEffectView.alloc.initWithFrame(surface.frame);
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

  ObjC.registerSubclass({ name: 'TermiSessionButton', superclass: 'NSButton', methods: {
    'drawRect:': { implementation(this: any) {
      try {
      const bounds = this.bounds;
      const w = Number(bounds.size.width), h = Number(bounds.size.height), tag = Number(this.tag);
      const pressed = Boolean(this.cell.isHighlighted);
      const enabled = Boolean(this.enabled);
      const focused = panel.isKeyWindow && panel.firstResponder && panel.firstResponder.isEqual(this);
      if (tag >= 100) {
        const session = snapshot.sessions[page * rowsPerPage + tag - 100];
        if (!session) return;
        const chosen = session.id === selected?.id;
        const path = rounded($.NSInsetRect(bounds, 0.7, 0.7), 16);
        (chosen ? colour(100, 160, 240, pressed ? 0.3 : 0.17) : white(pressed ? 0.13 : 0.045)).setFill; path.fill;
        (chosen ? colour(140, 191, 255, 0.55) : white(0.06)).setStroke; path.lineWidth = chosen ? 1 : 0.5; path.stroke;
        const iconRect = $.NSMakeRect(12, (h - 34) / 2, 34, 34);
        providerColour(session).colorWithAlphaComponent(0.12).setFill; rounded(iconRect, 11).fill;
        const image = (symbols as Record<string, any>)[session.agent] || symbols.codex;
        image.drawInRectFromRectOperationFraction($.NSMakeRect(21, (h - 18) / 2, 18, 18), $.NSZeroRect, $.NSCompositingOperationSourceOver, 0.92);
        const status = session.state === 'waiting' ? 'Needs you' : session.state === 'working' ? 'Working' : 'Ready';
        const statusWidth = session.state === 'waiting' ? 77 : 67;
        const badge = rounded($.NSMakeRect(w - statusWidth - 12, 12, statusWidth, 22), 11);
        statusColour(session).colorWithAlphaComponent(0.12).setFill; badge.fill;
        drawText(status, $.NSMakeRect(w - statusWidth - 5, 15, statusWidth - 12, 17), 11, $.NSFontWeightSemibold, statusColour(session));
        drawText(providerName(session), $.NSMakeRect(58, 11, w - statusWidth - 82, 20), 14, $.NSFontWeightSemibold, white(enabled ? 0.98 : 0.5));
        drawText(session.label, $.NSMakeRect(58, 33, w - 76, 17), 12, $.NSFontWeightRegular, white(enabled ? 0.65 : 0.4));
      } else {
        const primary = tag === 1;
        const quiet = tag === 3;
        const path = rounded($.NSInsetRect(bounds, 0.5, 0.5), h / 2);
        if (!quiet) {
          (primary ? colour(48, 132, 246, enabled ? pressed ? 0.72 : 1 : 0.22) : white(pressed ? 0.18 : 0.08)).setFill; path.fill;
          if (!primary) { white(0.09).setStroke; path.lineWidth = 0.5; path.stroke; }
        }
        const image = tag === 4 ? symbols.close : tag === 5 ? symbols.previous : tag === 6 ? symbols.next : undefined;
        if (image) image.drawInRectFromRectOperationFraction($.NSMakeRect((w - 12) / 2, (h - 12) / 2, 12, 12), $.NSZeroRect, $.NSCompositingOperationSourceOver, enabled ? 0.75 : 0.25);
        else {
          const text = ObjC.unwrap(this.title);
          const attrs = attributes(13, primary ? $.NSFontWeightSemibold : $.NSFontWeightMedium, white(enabled ? primary ? 1 : 0.83 : 0.3));
          const size = $(text).sizeWithAttributes(attrs);
          $(text).drawInRectWithAttributes($.NSMakeRect((w - Number(size.width)) / 2, (h - Number(size.height)) / 2, Number(size.width) + 1, Number(size.height)), attrs);
        }
      }
      if (focused) { const path = rounded($.NSInsetRect(bounds, 1.5, 1.5), tag >= 100 ? 15 : h / 2); blue().setStroke; path.lineWidth = 2; path.stroke; }
      } catch (error) { console.log('termi session drawing: ' + String(error)); }
    } },
  } });
  const label = (size: number, weight: any, alpha = 1) => {
    const field = $.NSTextField.labelWithString('');
    field.font = $.NSFont.systemFontOfSizeWeight(size, weight);
    field.textColor = white(alpha);
    field.lineBreakMode = $.NSLineBreakByTruncatingTail;
    surface.addSubview(field);
    return field;
  };
  const heading = label(22, $.NSFontWeightSemibold);
  heading.stringValue = 'Agent sessions';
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
  scroll.setAccessibilityLabel('Requested command');
  surface.addSubview(scroll);

  const dismiss = () => { open = false; };
  const send = (action: object) => {
    try { writeAction(action); writeError = ''; return true; }
    catch { writeError = 'Connection unavailable'; refresh(); return false; }
  };
  const select = (session: Session | undefined) => {
    if (!session) return;
    selected = session;
    page = Math.floor(snapshot.sessions.indexOf(session) / rowsPerPage);
    writeError = '';
    command.scrollRangeToVisible($.NSMakeRange(0, 0));
  };
  const respond = (choice: 'allow' | 'deny') => {
    const current = snapshot.sessions.find(session => session.id === selected?.id);
    const approval = current && approvalFor(current);
    if (!open || !selected || !current || current.token !== selected.token || submitted === current.token
      || !approval || !permissionDetails(current) || !freshSessions(snapshot, Date.now())) return;
    if (!send({ kind: 'respond', id: current.id, token: current.token, screen: current.screen, keys: approval[choice] })) return;
    submitted = current.token;
    outcome = 'Sending response…';
    refresh();
  };
  ObjC.registerSubclass({ name: 'TermiSessionActions', superclass: 'NSObject', methods: {
    'act:': { types: ['void', ['id']], implementation(sender: any) {
      const tag = Number(sender.tag);
      if (tag >= 100 && tag < 103) select(snapshot.sessions[page * rowsPerPage + tag - 100]);
      else if (tag === 1) respond('allow');
      else if (tag === 2) respond('deny');
      else if (tag === 3 && selected) { if (send({ kind: 'focus', id: selected.id })) dismiss(); }
      else if (tag === 4) dismiss();
      else if (tag === 5) page = Math.max(0, page - 1);
      else if (tag === 6) page = Math.min(Math.max(0, Math.ceil(snapshot.sessions.length / rowsPerPage) - 1), page + 1);
      refresh();
      if (tag >= 100) focusSelected();
    } },
  } });
  const actions = $.TermiSessionActions.alloc.init;
  const button = (title: string, tag: number, accessibility = title) => {
    const control = $.TermiSessionButton.buttonWithTitleTargetAction(title, actions, 'act:');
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
  const rows = Array.from({ length: 3 }, (_, i) => button('', 100 + i));
  const allow = button('Allow once  ⌘↵', 1, 'Allow this permission once, Command Return');
  const deny = button('Deny  ⌘⌫', 2, 'Deny this permission, Command Delete');
  allow.keyEquivalent = '\r'; allow.keyEquivalentModifierMask = $.NSEventModifierFlagCommand;
  deny.keyEquivalent = '\u0008'; deny.keyEquivalentModifierMask = $.NSEventModifierFlagCommand;
  const focus = button('Open in Termi ↗', 3, 'Open selected pane in Termi');
  const close = button('', 4, 'Close agent sessions, Escape');
  const previous = button('', 5, 'Previous agent sessions');
  const next = button('', 6, 'Next agent sessions');
  const controls = [close, ...rows, previous, next, command, allow, deny, focus];
  const position = (view: any, rect: Rect) => { view.frame = $.NSMakeRect(rect.x, rect.y, rect.width, rect.height); };
  const texts = new WeakMap<object, string>();
  const text = (field: any, value: string) => { if (texts.get(field) !== value) { field.stringValue = value; texts.set(field, value); } };
  const arrange = () => {
    let display = $.NSScreen.mainScreen;
    const displays = $.NSScreen.screens;
    if (anchor) for (let i = 0; i < Number(displays.count); i++) {
      const candidate = displays.objectAtIndex(i), bounds = candidate.frame;
      if (anchor.centre >= Number(bounds.origin.x) && anchor.centre < Number(bounds.origin.x) + Number(bounds.size.width)
        && anchor.top > Number(bounds.origin.y) && anchor.top <= Number(bounds.origin.y) + Number(bounds.size.height)) display = candidate;
    }
    const visible = display.visibleFrame;
    const available = { width: Number(visible.size.width), height: anchor
      ? Math.min(Number(visible.size.height), anchor.top - Number(visible.origin.y)) : Number(visible.size.height) };
    const layout = sessionBoardLayout(snapshot.sessions.length, available);
    rowsPerPage = layout.rowsPerPage;
    origin = { x: Math.max(Number(visible.origin.x) + 16, Math.min((anchor?.centre ?? Number(visible.origin.x) + Number(visible.size.width) / 2) - layout.width / 2,
      Number(visible.origin.x) + Number(visible.size.width) - layout.width - 16)),
      y: anchor ? anchor.top - layout.height - 8 : Number(visible.origin.y) + (Number(visible.size.height) - layout.height) / 2 };
    const key = `${layout.width}:${layout.height}:${layout.sessionRows.length}:${layout.rowsPerPage}`;
    if (key !== layoutKey) {
      panel.setContentSize($.NSMakeSize(layout.width, layout.height));
      material.frame = surface.frame = $.NSMakeRect(0, 0, layout.width, layout.height);
      for (const [view, rect] of [[heading, layout.header], [subtitle, layout.subtitle], [close, layout.close], [previous, layout.previous],
        [next, layout.next], [pageLabel, layout.page], [info, layout.info], [scroll, layout.preview], [message, layout.message],
        [allow, layout.allow], [deny, layout.deny], [focus, layout.focus]] as [any, Rect][]) position(view, rect);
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
    const waiting = sessions.filter(session => session.state === 'waiting').length;
    text(subtitle, !fresh ? 'Connection unavailable' : waiting ? `${waiting} ${waiting === 1 ? 'session needs' : 'sessions need'} your attention` : `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} · Everything up to date`);
    text(pageLabel, `${page * rowsPerPage + 1}–${Math.min(sessions.length, (page + 1) * rowsPerPage)} of ${sessions.length}`);
    rows.forEach((row, i) => {
      const session = sessions[page * rowsPerPage + i];
      row.hidden = !session || i >= layout.sessionRows.length;
      row.enabled = fresh;
      row.needsDisplay = true;
      row.setAccessibilityLabel(session ? `${session.id === selected?.id ? 'Selected, ' : ''}${providerName(session)}, ${session.label}, ${session.state}, ${session.cwd}` : '');
      row.toolTip = session ? `${session.label}\n${session.cwd}` : '';
    });
    const current = sessions.find(session => session.id === selected?.id);
    const unchanged = current && current.token === selected?.token;
    const details = selected && permissionDetails(selected);
    const actionable = Boolean(fresh && unchanged && submitted !== current?.token && details);
    allow.enabled = deny.enabled = actionable;
    allow.hidden = deny.hidden = !details;
    focus.enabled = Boolean(fresh && current);
    previous.enabled = page > 0;
    next.enabled = (page + 1) * rowsPerPage < sessions.length;
    text(info, !sessions.length ? 'No active sessions' : !selected ? 'Choose a session' : details ? details.title
      : current?.state === 'working' ? `${providerName(current)} is working` : current?.state === 'waiting' ? 'Your input is needed' : 'Ready when you are');
    const body = details ? details.command : !sessions.length ? 'Start an agent in Termi. It will appear here automatically.'
      : !selected ? 'Follow progress and review requests without switching windows.'
      : current?.state === 'waiting' ? 'Open this session in Termi to respond to the request.'
      : current?.state === 'working' ? `${selected.label}\n\nYou can keep working. We’ll let you know when you’re needed.`
      : `${selected.label}\n\nOpen the session to continue your work.`;
    const nextCommandKey = `${details ? 'shell' : 'text'}:${body}`;
    if (nextCommandKey !== commandKey) {
      showingCommand = Boolean(details);
      const base = $.NSMutableDictionary.dictionary;
      base.setObjectForKey(details ? $.NSFont.monospacedSystemFontOfSizeWeight(13, $.NSFontWeightRegular)
        : $.NSFont.systemFontOfSizeWeight(13, $.NSFontWeightRegular), $.NSFontAttributeName);
      base.setObjectForKey(white(0.9), $.NSForegroundColorAttributeName);
      command.textStorage.beginEditing;
      command.textStorage.setAttributedString($.NSAttributedString.alloc.init.initWithStringAttributes(body, base));
      if (details) {
        const colours: Record<ShellKind, any> = { plain: white(0.9), command: colour(131, 203, 255), argument: white(0.9),
          flag: colour(210, 180, 255), string: colour(255, 211, 142), variable: colour(128, 224, 184),
          operator: colour(255, 160, 169), comment: colour(160, 174, 191) };
        for (const token of shellTokens(body)) command.textStorage.addAttributeValueRange(
          $.NSForegroundColorAttributeName, colours[token.kind], $.NSMakeRange(token.start, token.length));
      }
      command.textStorage.endEditing;
      commandKey = nextCommandKey;
      surface.needsDisplay = true;
    }
    text(message, writeError || (!fresh ? 'Reconnecting…' : !current && selected ? 'Session closed'
      : submitted === selected?.token ? outcome : selected && !unchanged ? 'Request changed. Review again.' : selected ? selected.cwd : 'All sessions in one place'));
    message.toolTip = selected?.cwd || '';
    controls.filter(control => control !== command).forEach(control => { control.needsDisplay = true; });
  }
  function focusSelected() {
    const index = snapshot.sessions.findIndex(session => session.id === selected?.id);
    if (index >= 0) panel.makeFirstResponder(rows[index % rowsPerPage]);
  }
  const api = {
    update(value: Sessions) { snapshot = value; refresh(); },
    result(value: { token: string; sent: boolean }) { if (value.token === submitted) { outcome = value.sent ? 'Response sent' : 'Response rejected'; refresh(); } },
    show(value?: { centre: number; top: number }) {
      anchor = value;
      if (!selected || !snapshot.sessions.some(session => session.id === selected?.id)) select(snapshot.sessions.find(session => session.state === 'waiting') || snapshot.sessions[0]);
      open = true; refresh(); lastFrame = Date.now();
      panel.alphaValue = reveal.value;
      panel.setFrameOrigin($.NSMakePoint(origin.x, origin.y + 8 * (1 - reveal.value)));
      panel.makeKeyAndOrderFront(null); focusSelected();
    },
    anchor(value: { centre: number; top: number }) {
      if (panel.isVisible && (anchor?.centre !== value.centre || anchor?.top !== value.top)) { anchor = value; arrange(); }
    },
    isVisible() { return Boolean(panel.isVisible); },
    tick(now: number, reduced: boolean) {
      if (!panel.isVisible) return false;
      reveal = advanceReveal(reveal, open, (now - (lastFrame || now)) / 1000, reduced, 24); lastFrame = now;
      const frame = `${origin.x}:${origin.y}:${reveal.value}`;
      if (frame !== frameKey) {
        panel.alphaValue = reveal.value;
        panel.setFrameOrigin($.NSMakePoint(origin.x, origin.y + (reduced ? 0 : 8 * (1 - reveal.value))));
        frameKey = frame;
      }
      const focus = controls.findIndex(control => panel.firstResponder && panel.firstResponder.isEqual(control));
      if (focus !== lastFocus) { controls.filter(control => control !== command).forEach(control => { control.needsDisplay = true; }); lastFocus = focus; }
      if (!open && reveal.value === 0) panel.orderOut(null);
      return reveal.value !== (open ? 1 : 0);
    },
    close() { open = false; reveal = { value: 0, velocity: 0 }; panel.orderOut(null); },
    snapshot(path: string) {
      const bitmap = material.bitmapImageRepForCachingDisplayInRect(material.bounds);
      material.cacheDisplayInRectToBitmapImageRep(material.bounds, bitmap);
      bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary).writeToFileAtomically(path, true);
    },
    smokeSelect(index: number) { rows[index].performClick(null); },
    smokePress(path: string) { allow.highlight(true); api.snapshot(path); allow.highlight(false); },
    smokeState() { return { allow: Boolean(allow.enabled), deny: Boolean(deny.enabled), message: ObjC.unwrap(message.stringValue), selected: selected?.id,
      height: Number(panel.frame.size.height), rowsPerPage, previousHidden: Boolean(previous.hidden), alpha: Number(panel.alphaValue), visible: Boolean(panel.isVisible),
      focused: controls.findIndex(control => panel.firstResponder && panel.firstResponder.isEqual(control)), hasLiquidGlass, terminalPreview: false }; },
    handleEvent(event: any): boolean {
      const window = Number(event.windowNumber);
      if (!panel.isVisible || (window !== Number(panel.windowNumber) && !(window === 0 && panel.isKeyWindow))
        || Number(event.type) !== Number($.NSEventTypeKeyDown)) return false;
      const key = Number(event.keyCode);
      const modifiers = Number(event.modifierFlags) & (Number($.NSEventModifierFlagCommand) | Number($.NSEventModifierFlagShift)
        | Number($.NSEventModifierFlagControl) | Number($.NSEventModifierFlagOption));
      if (key === 53 || (modifiers === Number($.NSEventModifierFlagCommand) && key === 13)) { dismiss(); return true; }
      if (modifiers === 0 && [125, 126].includes(key) && !panel.firstResponder.isEqual(command) && freshSessions(snapshot, Date.now())) {
        const index = snapshot.sessions.findIndex(session => session.id === selected?.id);
        select(snapshot.sessions[Math.max(0, Math.min(snapshot.sessions.length - 1, index + (key === 125 ? 1 : -1)))]);
        refresh(); focusSelected(); return true;
      }
      if ((modifiers === 0 || modifiers === Number($.NSEventModifierFlagShift)) && key === 48) {
        const available = controls.filter(control => !control.hidden && (control === command || control.enabled));
        const index = available.findIndex(control => panel.firstResponder.isEqual(control));
        panel.makeFirstResponder(available[(index + (modifiers ? -1 : 1) + available.length) % available.length]); return true;
      }
      if (modifiers !== Number($.NSEventModifierFlagCommand)) return false;
      if (key === 36) { respond('allow'); return true; }
      if (key === 51) { respond('deny'); return true; }
      return false;
    },
  };
  return api;
}
