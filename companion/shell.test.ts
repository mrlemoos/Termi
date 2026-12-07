import { expect, test } from 'bun:test';
import { shellTokens } from './shell';

test('shell highlighting distinguishes executables, flags, quotes and pipeline commands', () => {
  const source = 'bun test companion/sessions.test.ts --filter "permission checks" && echo $RESULT | cat';
  const tokens = shellTokens(source).filter(token => token.kind !== 'plain')
    .map(token => [source.slice(token.start, token.start + token.length), token.kind]);
  expect(tokens).toEqual([
    ['bun', 'command'], ['test', 'argument'], ['companion/sessions.test.ts', 'argument'], ['--filter', 'flag'],
    ['"permission checks"', 'string'], ['&&', 'operator'], ['echo', 'command'], ['$RESULT', 'variable'],
    ['|', 'operator'], ['cat', 'command'],
  ]);
});

test('highlighting preserves every character, including line continuations and UTF-16 ranges', () => {
  for (const source of ['', 'FOO=bar bun test', 'echo "two \\"quotes\\""', "printf '%s' café 🐇", 'bun test \\\n --timeout 10000',
    'echo $(pwd) > "output file" # comment\ncat "output file"', "echo 'unfinished", 'echo $']) {
    const tokens = shellTokens(source);
    expect(tokens.map(token => source.slice(token.start, token.start + token.length)).join('')).toBe(source);
    let end = 0;
    for (const token of tokens) { expect(token.start).toBe(end); expect(token.length).toBeGreaterThan(0); end += token.length; }
    expect(end).toBe(source.length);
  }
});
