export type Rect = { x: number; y: number; width: number; height: number };
export type Display = {
  frame: Rect;
  visible: Rect;
  inset: number;
  left: Rect;
  right: Rect;
};
export type Anchor = { centre: number; top: number; notchHeight: number; notchWidth: number };

export function islandAnchor(display: Display): Anchor {
  const leftEdge = display.left.x + display.left.width;
  const rightEdge = display.right.x;
  if (display.inset > 0 && display.left.width > 0 && display.right.width > 0 && rightEdge > leftEdge) {
    return { centre: (leftEdge + rightEdge) / 2, top: display.frame.y + display.frame.height,
      notchHeight: display.inset, notchWidth: rightEdge - leftEdge };
  }
  return { centre: display.frame.x + display.frame.width / 2,
    top: display.frame.y + display.frame.height, notchHeight: 0, notchWidth: 0 };
}

export function islandGeometry(anchor: Anchor, reveal: number, options: { music?: boolean; activity?: boolean; statusWidth?: number; statusHeight?: number; sessions?: boolean } = {}) {
  const progress = Math.max(0, Math.min(1, reveal));
  const compactWidth = anchor.notchWidth
    ? anchor.notchWidth + (options.activity === false ? 0 : Math.max(84, options.statusWidth ?? 0) * 2)
    : options.music === false ? options.activity === false ? 72 : Math.max(112, (options.statusWidth ?? 0) + 24) : 300;
  const compactHeight = anchor.notchHeight ? anchor.notchHeight + (options.activity === false ? 0 : 4) : 44;
  const expandedWidth = Math.max(352, compactWidth);
  const width = compactWidth + (expandedWidth - compactWidth) * progress;
  const expandedInset = anchor.notchHeight || options.statusHeight || 0;
  const height = compactHeight + ((options.music === false ? 94 : 196) + (options.sessions ? 28 : 0) + expandedInset - compactHeight) * progress;
  return { x: anchor.centre - width / 2, y: anchor.top - height, width, height,
    contentTop: anchor.notchHeight || expandedInset * progress, greyOpacity: 1 - progress, glassOpacity: progress };
}

export function agentStatusLayout(width: number, measuredTextWidth: number, notchHeight: number, reveal: number) {
  const timerWidth = Math.max(44, Math.ceil(measuredTextWidth) + 4);
  return { timerWidth, timerX: width - 6 - timerWidth,
    avatarX: width - 6 - timerWidth - 33,
    top: notchHeight > 0 ? (notchHeight - 18) / 2 : 13 - 9 * reveal,
    requiredWing: timerWidth + 39 };
}

export type Reveal = { value: number; velocity: number };
export function advanceReveal(state: Reveal, expanded: boolean, seconds: number, reduced: boolean, omega = 20): Reveal {
  const target = expanded ? 1 : 0;
  if (reduced) return { value: target, velocity: 0 };
  // Fast geometry by default. A lower frequency can fade material independently.
  const dt = Math.max(0, Math.min(seconds, 0.25));
  const displacement = state.value - target;
  const spring = state.velocity + omega * displacement;
  const decay = Math.exp(-omega * dt);
  const value = target + (displacement + spring * dt) * decay;
  const velocity = (state.velocity - omega * spring * dt) * decay;
  if (Math.abs(value - target) < 0.001 && Math.abs(velocity) < 0.01) return { value: target, velocity: 0 };
  return { value: Math.max(0, Math.min(1, value)), velocity };
}
