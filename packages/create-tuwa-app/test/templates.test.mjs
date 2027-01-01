import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const EXAMPLES = fileURLToPath(new URL('../../../examples', import.meta.url));

/** The files of the templates that run on a server, with their code: the Vite one has none. */
function* serverFiles() {
  for (const template of fs.readdirSync(EXAMPLES).filter((name) => name.startsWith('nextjs-'))) {
    const src = path.join(EXAMPLES, template, 'src');
    for (const name of fs.readdirSync(src, { recursive: true })) {
      if (!/\.tsx?$/.test(name)) continue;
      const code = fs.readFileSync(path.join(src, name), 'utf-8');
      if (!/^['"]use client['"]/m.test(code)) yield { file: path.join(template, 'src', name), code };
    }
  }
}

/** Every `catch` of a file: the name it gives the error, and its block. */
function* caught(code) {
  for (const { 0: head, 1: name, index } of code.matchAll(/catch \((\w+)\) \{/g)) {
    const from = index + head.length;
    let to = from;
    for (let depth = 1; depth > 0; to += 1) {
      if (code[to] === '{') depth += 1;
      if (code[to] === '}') depth -= 1;
    }
    yield { name, block: code.slice(from, to - 1) };
  }
}

// The message of an error of the SDK names the address of the Quasar node, and a refusal speaks to whoever runs the app:
// the browser gets words of the template, the log of the server gets the reason. A code (`error.code`) says no address
test('the templates send no error of the server to the browser, and write it to the log', () => {
  let answers = 0;
  const sent = [];
  const untold = [];
  for (const { file, code } of serverFiles()) {
    for (const { name, block } of caught(code)) {
      for (const [answer] of block.matchAll(/\breturn\b[^;]*;/g)) {
        answers += 1;
        if (new RegExp(`\\b${name}\\b(?!:|\\.code\\b)`).test(answer)) sent.push(`${file}: ${answer}`);
        if (!/console\.(error|warn)\(/.test(block)) untold.push(`${file}: ${answer}`);
      }
    }
  }
  assert.deepEqual(sent, []);
  assert.deepEqual(untold, []);
  assert.ok(answers > 0, 'no server file of a template was looked at');
});
