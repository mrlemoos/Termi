import { expect, test } from 'bun:test';
import { sessionBoardLayout } from './board-layout';
import { advanceReveal, agentStatusLayout, islandAnchor, islandGeometry, type Display } from './island';

const builtIn: Display = {
  frame: { x: 0, y: 0, width: 1800, height: 1169 },
  visible: { x: 0, y: 61, width: 1800, height: 1069 }, inset: 38,
  left: { x: 0, y: 1131, width: 790, height: 38 },
  right: { x: 1010, y: 1131, width: 790, height: 38 },
};

test('attaches to the physical notch, above the menu bar safe area', () => {
  expect(islandAnchor(builtIn)).toEqual({ centre: 900, top: 1169, notchHeight: 38, notchWidth: 220 });
});

test('uses global camera housing coordinates on an offset display', () => {
  expect(islandAnchor({ ...builtIn, frame: { ...builtIn.frame, x: -1800, y: 200 },
    left: { ...builtIn.left, x: -1800, y: 1331 }, right: { ...builtIn.right, x: -790, y: 1331 },
  })).toEqual({ centre: -900, top: 1369, notchHeight: 38, notchWidth: 220 });
});

test('anchors the fallback at menu-bar level on displays without a notch', () => {
  const zero = { x: 0, y: 0, width: 0, height: 0 };
  expect(islandAnchor({ ...builtIn, inset: 0, left: zero, right: zero }))
    .toEqual({ centre: 900, top: 1169, notchHeight: 0, notchWidth: 0 });
});

test('fallback stays at the screen top with offset displays and hidden menu bars', () => {
  const zero = { x: 0, y: 0, width: 0, height: 0 };
  for (const visible of [builtIn.visible, builtIn.frame]) {
    const anchor = islandAnchor({ ...builtIn, frame: { ...builtIn.frame, x: -1800, y: 200 },
      visible, inset: 0, left: zero, right: zero });
    expect(anchor).toEqual({ centre: -900, top: 1369, notchHeight: 0, notchWidth: 0 });
    for (const reveal of [0, 1]) {
      const geometry = islandGeometry(anchor, reveal);
      expect(geometry.y + geometry.height).toBe(1369);
    }
  }
});

test('compact island straddles the camera and expanded controls sit below it', () => {
  const anchor = islandAnchor(builtIn);
  const compact = islandGeometry(anchor, 0);
  const expanded = islandGeometry(anchor, 1);
  expect(compact.width).toBe(388);
  expect(compact.y + compact.height).toBe(1169);
  expect(expanded.y + expanded.height).toBe(1169);
  expect(expanded.contentTop).toBe(38);
  expect(compact.greyOpacity).toBe(1);
  expect(expanded.greyOpacity).toBe(0);
});

test('material fades independently, reverses continuously, and respects reduced motion', () => {
  let state = { value: 0, velocity: 0 };
  for (let i = 0; i < 9; i++) state = advanceReveal(state, true, 1 / 30, false, 7);
  expect(state.value).toBeGreaterThan(0.5);
  expect(state.value).toBeLessThan(0.8);
  const reversed = advanceReveal(state, false, 1 / 30, false, 7);
  expect(Math.abs(reversed.value - state.value)).toBeLessThan(0.1);
  for (let i = 0; i < 60; i++) state = advanceReveal(state, true, 1 / 30, false);
  expect(state.value).toBe(1);
  expect(advanceReveal(state, false, 1 / 30, true)).toEqual({ value: 0, velocity: 0 });
});

test('idle hides wings and music-free expansion leaves no empty music section', () => {
  const anchor = islandAnchor(builtIn);
  expect(islandGeometry(anchor, 0, { activity: false }).width).toBe(220);
  expect(islandGeometry(anchor, 0, { activity: false }).height).toBe(38);
  expect(islandGeometry(anchor, 1, { music: false }).height).toBe(132);
});

test('hover geometry reaches 90 percent within 220 milliseconds', () => {
  let state = { value: 0, velocity: 0 };
  for (let frame = 0; frame < 13; frame++) state = advanceReveal(state, true, 1 / 60, false);
  expect(state.value).toBeGreaterThan(0.9);
});

test('hour-long timers fit beside avatars, above expanded controls on displays without a notch', () => {
  const anchor = { centre: 1680, top: 1852, notchHeight: 0, notchWidth: 0 };
  for (const measuredWidth of [32, 49, 63, 77]) {
    const required = agentStatusLayout(300, measuredWidth, 0, 0).requiredWing;
    const compactGeometry = islandGeometry(anchor, 0, { music: false, activity: true, statusWidth: required });
    const compact = agentStatusLayout(compactGeometry.width, measuredWidth, 0, 0);
    expect(compact.avatarX).toBeGreaterThanOrEqual(12);
    expect(compact.timerWidth).toBeGreaterThan(measuredWidth);
    expect(compact.avatarX + 32).toBeLessThan(compact.timerX);
    expect(compact.timerX + compact.timerWidth).toBeLessThan(compactGeometry.width);
    const geometry = islandGeometry(anchor, 1, { statusHeight: 26 });
    const expanded = agentStatusLayout(geometry.width, measuredWidth, 0, 1);
    expect(expanded.top + 22).toBeLessThanOrEqual(geometry.contentTop);
  }
});

test('wider timers stay clear of a real camera cutout', () => {
  const anchor = islandAnchor(builtIn);
  const measured = agentStatusLayout(388, 77, 38, 0);
  const geometry = islandGeometry(anchor, 0, { statusWidth: measured.requiredWing });
  const status = agentStatusLayout(geometry.width, 77, 38, 0);
  expect(status.avatarX).toBeGreaterThanOrEqual(geometry.width / 2 + anchor.notchWidth / 2);
});

test('glass session cards and command actions fit short displays without empty session rows', () => {
  expect(sessionBoardLayout(1).height).toBeLessThan(sessionBoardLayout(5).height);
  expect(sessionBoardLayout(1).sessionRows).toHaveLength(1);
  for (const available of [{ width: 720, height: 640 }, { width: 640, height: 480 }, { width: 480, height: 400 }]) {
    const layout = sessionBoardLayout(20, available);
    expect(layout.width).toBeLessThanOrEqual(available.width - 32);
    expect(layout.height).toBeLessThanOrEqual(available.height - 32);
    expect(layout.preview.height).toBeGreaterThanOrEqual(40);
    expect(layout.sessionRows.length).toBe(layout.rowsPerPage);
    const frames = [layout.header, layout.close, ...layout.sessionRows, layout.previous, layout.next, layout.page,
      layout.request, layout.info, layout.preview, layout.message, layout.allow, layout.deny, layout.focus];
    for (const rect of frames) {
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(layout.width);
      expect(rect.y + rect.height).toBeLessThanOrEqual(layout.height);
    }
    expect(layout.preview.y).toBeGreaterThanOrEqual(layout.message.y + layout.message.height);
    expect(layout.allow.y).toBeGreaterThanOrEqual(layout.message.y + layout.message.height);
    expect(layout.preview.y).toBeGreaterThanOrEqual(layout.allow.y + layout.allow.height);
    expect(layout.allow.height).toBeGreaterThanOrEqual(32);
  }
});
