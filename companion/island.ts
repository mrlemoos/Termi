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
    top: display.visible.y + display.visible.height - 8, notchHeight: 0, notchWidth: 0 };
}

export function islandGeometry(anchor: Anchor, reveal: number) {
  const progress = Math.max(0, Math.min(1, reveal));
  const compactWidth = anchor.notchWidth ? anchor.notchWidth + 168 : 300;
  const compactHeight = anchor.notchHeight ? anchor.notchHeight + 4 : 44;
  const expandedWidth = Math.max(352, compactWidth);
  const width = compactWidth + (expandedWidth - compactWidth) * progress;
  const height = compactHeight + (196 + anchor.notchHeight - compactHeight) * progress;
  return { x: anchor.centre - width / 2, y: anchor.top - height, width, height,
    contentTop: anchor.notchHeight, greyOpacity: 1 - progress, glassOpacity: progress };
}

export type Reveal = { value: number; velocity: number };
export function advanceReveal(state: Reveal, expanded: boolean, seconds: number, reduced: boolean): Reveal {
  const target = expanded ? 1 : 0;
  if (reduced) return { value: target, velocity: 0 };
  // Critically damped, about one second to settle. Carries velocity on reversal.
  const omega = 7;
  const dt = Math.max(0, Math.min(seconds, 0.1));
  const displacement = state.value - target;
  const spring = state.velocity + omega * displacement;
  const decay = Math.exp(-omega * dt);
  const value = target + (displacement + spring * dt) * decay;
  const velocity = (state.velocity - omega * spring * dt) * decay;
  if (Math.abs(value - target) < 0.001 && Math.abs(velocity) < 0.01) return { value: target, velocity: 0 };
  return { value: Math.max(0, Math.min(1, value)), velocity };
}
