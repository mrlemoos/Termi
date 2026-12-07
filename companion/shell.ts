export type ShellKind = 'plain' | 'command' | 'argument' | 'flag' | 'string' | 'variable' | 'operator' | 'comment';
export type ShellToken = { start: number; length: number; kind: ShellKind };

// Presentation only. Offsets use UTF-16, matching NSString ranges; source text is never rewritten.
export function shellTokens(source: string): ShellToken[] {
  const tokens: ShellToken[] = [];
  let index = 0;
  let command = true;
  while (index < source.length) {
    const start = index;
    let kind: ShellKind = 'plain';
    const rest = source.slice(index);
    const whitespace = /^\s+/.exec(rest);
    const variable = /^\$(?:\{[^}]*\}|[A-Za-z_]\w*|\d+|[?@#!$*-])/.exec(rest);
    const operator = /^(?:&&|\|\||>>|<<|\$\(|[|;&()<>])/.exec(rest);
    if (whitespace) {
      index += whitespace[0].length;
      if (whitespace[0].includes('\n') && source[start - 1] !== '\\') command = true;
    } else if (source[index] === '#' && (index === 0 || /[\s;|&]/.test(source[index - 1]))) {
      const end = source.indexOf('\n', index);
      index = end < 0 ? source.length : end;
      kind = 'comment';
    } else if (source[index] === '"' || source[index] === "'") {
      const quote = source[index++];
      while (index < source.length) {
        if (source[index] === '\\' && quote === '"') { index = Math.min(source.length, index + 2); continue; }
        if (source[index++] === quote) break;
      }
      kind = 'string'; command = false;
    } else if (variable) {
      index += variable[0].length; kind = 'variable';
    } else if (operator) {
      index += operator[0].length; kind = 'operator';
      command = ['&&', '||', '|', ';', '(', '$(', '&'].includes(operator[0]);
    } else {
      while (index < source.length && !/[\s'"$|;&()<>]/.test(source[index])) {
        if (source[index] === '\\' && index + 1 < source.length) index++;
        index++;
      }
      if (index === start) index++;
      const word = source.slice(start, index);
      if (/^[A-Za-z_]\w*=/.test(word)) kind = 'variable';
      else if (/^-{1,2}[^-]/.test(word)) kind = 'flag';
      else { kind = command ? 'command' : 'argument'; command = ['sudo', 'env'].includes(word) && command; }
    }
    tokens.push({ start, length: index - start, kind });
  }
  return tokens;
}
