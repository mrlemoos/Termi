import { expect, test } from 'bun:test';
import { activeTask, elapsedTask, parseTasks, reconcileTasks } from './tasks';

test('task timer counts work, pauses for input, resumes, and resets on the next task', () => {
  let clocks = reconcileTasks(new Map(), parseTasks('active 7\n7 working'), 1000);
  expect(elapsedTask(activeTask(clocks, '7')?.[1], 6500)).toBe('0:05');
  clocks = reconcileTasks(clocks, parseTasks('7 waiting'), 6500);
  expect(activeTask(clocks)).toBeUndefined();
  clocks = reconcileTasks(clocks, parseTasks('7 working'), 20000);
  expect(elapsedTask(activeTask(clocks)?.[1], 22500)).toBe('0:08');
  clocks = reconcileTasks(clocks, parseTasks('7 idle'), 23000);
  expect(clocks.size).toBe(0);
  clocks = reconcileTasks(clocks, parseTasks('7 working'), 30000);
  expect(elapsedTask(activeTask(clocks)?.[1], 31000)).toBe('0:01');
  expect(reconcileTasks(clocks, parseTasks(''), 32000).size).toBe(0);
});

test('tab switching preserves timers and chooses another running agent when the selected tab is idle', () => {
  const clocks = reconcileTasks(new Map(), parseTasks('active 8\n7 working\n8 working\n9 idle'), 1000);
  const continued = reconcileTasks(clocks, parseTasks('active 7\n7 working\n8 working'), 5000);
  expect(activeTask(continued, '8')?.[0]).toBe('8');
  expect(activeTask(continued, '9')?.[0]).toBe('7');
  expect(elapsedTask(activeTask(continued, '7')?.[1], 65000)).toBe('1:04');
  expect(elapsedTask(activeTask(continued, '7')?.[1], 3665000)).toBe('1:01:04');
});
