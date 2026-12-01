// Generated JavaScript is embedded in the Rust binary. Bun is only a build tool.
export {};
const result = await Bun.build({
  entrypoints: ['companion/native.ts'],
  target: 'browser',
  format: 'iife',
  minify: false,
});
if (!result.success) throw new AggregateError(result.logs, 'Companion build failed');
await Bun.write('companion/generated/companion.js',
  `${await result.outputs[0].text()}\nfunction run(argv) { return globalThis.runCompanion(argv); }\n`);
