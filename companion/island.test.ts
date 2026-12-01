import { expect, test } from 'bun:test';
import { advanceReveal, islandAnchor, islandGeometry, type Display } from './island';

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

test('keeps a top-centred fallback on displays without a notch', () => {
  const zero = { x: 0, y: 0, width: 0, height: 0 };
  expect(islandAnchor({ ...builtIn, inset: 0, left: zero, right: zero }))
    .toEqual({ centre: 900, top: 1122, notchHeight: 0, notchWidth: 0 });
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

test('grey fades gradually into glass, reverses continuously, and respects reduced motion', () => {
  let state = { value: 0, velocity: 0 };
  for (let i = 0; i < 9; i++) state = advanceReveal(state, true, 1 / 30, false);
  expect(state.value).toBeGreaterThan(0.5);
  expect(state.value).toBeLessThan(0.8);
  const reversed = advanceReveal(state, false, 1 / 30, false);
  expect(Math.abs(reversed.value - state.value)).toBeLessThan(0.1);
  for (let i = 0; i < 60; i++) state = advanceReveal(state, true, 1 / 30, false);
  expect(state.value).toBe(1);
  expect(advanceReveal(state, false, 1 / 30, true)).toEqual({ value: 0, velocity: 0 });
});
