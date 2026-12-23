import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const distEntry = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'index.js');

/** The commit the stand-in for GitHub answers with, and the one an earlier download was of. */
export const LATEST = '1'.repeat(40);
export const EARLIER = '2'.repeat(40);

/** The keys a person presses. */
export const ENTER = '\r';
export const CTRL_C = '\x03';

/**
 * A folder of its own for one run of the CLI, removed after the test: `outer/inner`, where it runs, with a file of
 * somebody in each; its home and caches; and stand-ins for `git`, `pnpm` and `npx`, which write down how they are called.
 * No host has an address there, so nothing reaches the network.
 */
export function sandbox(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'create-cosmos-playground-')));
  t.after(() => {
    fs.chmodSync(path.join(root, 'outer', 'inner'), 0o755);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const box = {
    root,
    outer: path.join(root, 'outer'),
    inner: path.join(root, 'outer', 'inner'),
    home: path.join(root, 'home'),
    bin: path.join(root, 'bin'),
    calls: path.join(root, 'calls.log'),
  };
  for (const folder of [box.inner, box.home, box.bin]) fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(box.outer, 'keep.txt'), 'outer');
  fs.writeFileSync(path.join(box.inner, 'keep.txt'), 'inner');
  fs.writeFileSync(box.calls, '');
  fs.symlinkSync(process.execPath, path.join(box.bin, 'node'));
  fs.writeFileSync(
    path.join(root, 'offline.mjs'),
    `import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';
const refuse = (host) => Object.assign(new Error('getaddrinfo ENOTFOUND ' + host), { code: 'ENOTFOUND' });
dns.lookup = (host, options, callback) => (callback ?? options)(refuse(host));
dns.promises.lookup = async (host) => { throw refuse(host); };
syncBuiltinESMExports();
`,
  );
  const command = (name, body) => {
    const log = `require('node:fs').appendFileSync(${JSON.stringify(box.calls)}, JSON.stringify([${JSON.stringify(name)}, ...process.argv.slice(2)]) + '\\n');`;
    fs.writeFileSync(path.join(box.bin, name), `#!/usr/bin/env node\n${log}\n${body}\n`, { mode: 0o755 });
  };
  return { ...box, command };
}

/** What was called, a line each. */
export const callsOf = (box) =>
  fs
    .readFileSync(box.calls, 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line).join(' '));

/** GitHub answers which commit is the latest one, says that it cannot be reached, or never answers. */
export function github(box, state) {
  box.command(
    'git',
    {
      up: `console.log(['ref: refs/heads/main\\tHEAD', '${LATEST}\\tHEAD', '${LATEST}\\trefs/heads/main'].join('\\n'));`,
      down: `console.error("fatal: unable to access 'https://github.com/': Could not resolve host"); process.exit(128);`,
      silent: `setTimeout(() => {}, 10_000);`,
    }[state],
  );
}

/**
 * A disk that refuses to give a folder the name of the project: the one the CLI made, or any one, so that what was there
 * cannot be put back either.
 */
export function refuseRename(box, which) {
  fs.appendFileSync(
    path.join(box.root, 'offline.mjs'),
    `import fs from 'node:fs';
const rename = fs.renameSync;
fs.renameSync = (from, to) => {
  if (to !== ${JSON.stringify(path.join(box.inner, 'my-app'))} || !(${which === 'any'} || from.endsWith('template'))) return rename(from, to);
  throw new Error("EPERM: operation not permitted, rename '" + from + "' -> '" + to + "'");
};
syncBuiltinESMExports();
`,
  );
}

/** Puts the archive of a commit where degit looks before it downloads one. */
export function archive(box, commit, files, { latestKnown = false } = {}) {
  const source = path.join(box.root, `archive-${commit}`);
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(source, `cosmos-playground-${commit}`, 'examples', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  // The place of the cache by platform
  for (const cache of [path.join(box.home, 'Library', 'Caches'), path.join(box.home, '.cache')]) {
    const folder = path.join(cache, 'degit', 'github', 'TuwaIO', 'cosmos-playground');
    fs.mkdirSync(folder, { recursive: true });
    execFileSync('tar', ['-czf', path.join(folder, `${commit}.tar.gz`), '-C', source, `cosmos-playground-${commit}`], {
      // tar of macOS would add a file of attributes beside each one
      env: { ...process.env, COPYFILE_DISABLE: '1' },
    });
    if (latestKnown) fs.writeFileSync(path.join(folder, 'map.json'), JSON.stringify({ HEAD: commit }));
  }
}

/**
 * pnpm that installs, that does not run the build scripts of `esbuild` until they are approved, or that cannot install
 * for another reason, a version that knows no list of builds included (`old`). The project refuses the builds of `sharp`
 * on purpose. The words are those of pnpm 12.
 */
export function pnpm(box, state) {
  const approved = `require('node:fs').readFileSync(${JSON.stringify(box.calls)}, 'utf-8').includes('approve-builds')`;
  box.command(
    'pnpm',
    `const state = ${JSON.stringify(state)};
const [name] = process.argv.slice(2);
if (name === '--version') console.log('12.18.0');
if (name === 'install' && state === 'ignored' && !${approved}) {
  console.error('Error: ERR_PNPM_IGNORED_BUILDS\\n\\n  Ignored build scripts: esbuild@0.28.2');
  process.exit(1);
}
if (name === 'install' && (state === 'broken' || state === 'old')) {
  console.error('Error: ERR_PNPM_FETCH_404  GET https://registry.npmjs.org/no-such-package: Not Found - 404');
  process.exit(1);
}
if (name === 'ignored-builds' && state === 'old') {
  console.error(' ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL  Command "ignored-builds" not found');
  process.exit(1);
}
if (name === 'ignored-builds') {
  console.log('Automatically ignored builds during installation:');
  console.log(state === 'ignored' ? '  esbuild' : '  None');
  if (state === 'ignored') console.log('hint: To allow the execution of build scripts for a package, add its name to "allowBuilds"');
  console.log('\\nExplicitly ignored package builds (via allowBuilds):\\n  sharp');
}`,
  );
}

/**
 * Runs the built CLI and answers its questions as they appear: each step waits for its words, then presses its keys. A
 * step with `signal` sends it to the whole group of processes, as a terminal does, once the command `during` was called.
 *
 * @returns {Promise<{ code: number | null, output: string }>} The exit code and what was printed, without the colors.
 */
export function runCli(box, steps) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [distEntry], {
      cwd: box.inner,
      detached: true,
      env: {
        HOME: box.home,
        XDG_CACHE_HOME: path.join(box.home, '.cache'),
        PATH: [box.bin, '/usr/bin', '/bin'].join(path.delimiter),
        NODE_OPTIONS: `--import=${pathToFileURL(path.join(box.root, 'offline.mjs')).href}`,
        NO_COLOR: '1',
      },
    });
    let output = '';
    let read = 0;
    let next = 0;
    const plain = () => output.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
    const late = setTimeout(() => {
      process.kill(-child.pid, 'SIGKILL');
      reject(new Error(`Still waiting for ${steps[next]?.after ?? 'the end'}, having seen:\n${plain()}`));
    }, 15_000);
    const onOutput = (chunk) => {
      output += chunk;
      const step = steps[next];
      if (!step || !step.after.test(plain().slice(read))) return;
      next += 1;
      read = plain().length;
      if (step.signal) {
        const waiting = setInterval(() => {
          if (!callsOf(box).some((call) => call.startsWith(step.during))) return;
          clearInterval(waiting);
          process.kill(-child.pid, step.signal);
        }, 10);
      } else child.stdin.write(step.press);
      // Nobody types after the last answer; an open pipe would hold the process, as a terminal does not
      if (next === steps.length) child.stdin.end();
    };
    child.stdout.on('data', onOutput);
    child.stderr.on('data', onOutput);
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(late);
      resolve({ code, output: plain(), answered: next });
    });
  });
}
