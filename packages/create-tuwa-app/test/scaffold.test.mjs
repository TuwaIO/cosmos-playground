import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  archive,
  callsOf,
  CTRL_C,
  EARLIER,
  ENTER,
  github,
  LATEST,
  pnpm,
  refuseRename,
  runCli,
  sandbox,
} from './harness.mjs';

const TEMPLATE = { after: /Which template/, press: ENTER };
const named = (name) => ({ after: /name of your new project/, press: name + ENTER });
const REPLACE = { after: /already exists/, press: 'y' };

/** A run where GitHub answers and pnpm installs. */
function ready(t) {
  const box = sandbox(t);
  github(box, 'up');
  archive(box, LATEST, { 'nextjs-tuwa/package.json': '{ "name": "latest" }', 'nextjs-tuwa/src/app.ts': '' });
  box.command('npx', 'process.exit(1);');
  pnpm(box, 'installs');
  return box;
}
/** The names in the current folder, the ones left by a run that ended halfway included. */
const inFolder = (box) => fs.readdirSync(box.inner).sort();
const read = (box, ...names) => fs.readFileSync(path.join(box.inner, ...names), 'utf-8');
/** The project of an earlier day. */
function oldProject(box) {
  fs.mkdirSync(path.join(box.inner, 'my-app', 'src'), { recursive: true });
  fs.writeFileSync(path.join(box.inner, 'my-app', 'src', 'mine.ts'), 'my work');
}

test('creates the project in a new folder of the current one', async (t) => {
  const box = ready(t);
  const { code, output } = await runCli(box, [TEMPLATE, named('  my-app ')]);
  assert.equal(code, 0, output);
  assert.deepEqual(inFolder(box), ['keep.txt', 'my-app']);
  assert.match(read(box, 'my-app', 'package.json'), /latest/);
  assert.ok(output.startsWith('✨ Creating a new TUWA app...\n'), output);
  assert.match(output, /cd \.\/my-app\n/);
  assert.doesNotMatch(output, /saved/);
  assert.deepEqual(
    callsOf(box).filter((call) => call.startsWith('pnpm')),
    ['pnpm --version', 'pnpm install'],
  );
});

// "." and ".." are folders that exist: the answer "y" to the next question deleted them with all that was in them
test('takes the name of a folder for the project, never a path', async (t) => {
  for (const name of ['.', '..', ' .. ', '...', '', '   ', '../other', 'apps/shop', '/tmp', '..\\other']) {
    const box = ready(t);
    const { code, output, answered } = await runCli(box, [
      TEMPLATE,
      named(name),
      { after: /cannot be empty|name of a folder, not a path/, press: CTRL_C },
    ]);
    assert.equal(answered, 3, `"${name}" was taken:\n${output}`);
    assert.equal(code, 0, output);
    assert.deepEqual(callsOf(box), []);
    assert.deepEqual(inFolder(box), ['keep.txt']);
    assert.deepEqual(fs.readdirSync(box.outer).sort(), ['inner', 'keep.txt']);
  }
});

test('replaces a folder of that name once the template has come', async (t) => {
  const box = ready(t);
  oldProject(box);
  const { code, output } = await runCli(box, [TEMPLATE, named('my-app'), REPLACE]);
  assert.equal(code, 0, output);
  assert.match(output, /everything in it will be deleted/i);
  assert.deepEqual(inFolder(box), ['keep.txt', 'my-app']);
  assert.deepEqual(fs.readdirSync(path.join(box.inner, 'my-app')).sort(), [
    'package.json',
    'pnpm-workspace.yaml',
    'src',
  ]);
  assert.deepEqual(fs.readdirSync(path.join(box.inner, 'my-app', 'src')), ['app.ts']);
});

test('leaves the folder as it was when the template does not come', async (t) => {
  const box = ready(t);
  oldProject(box);
  github(box, 'down');
  const { code, output } = await runCli(box, [TEMPLATE, named('my-app'), REPLACE]);
  assert.equal(code, 1, output);
  assert.equal(read(box, 'my-app', 'src', 'mine.ts'), 'my work');
  assert.deepEqual(inFolder(box), ['keep.txt', 'my-app']);
  assert.match(
    output,
    /could not be downloaded: \S.*\. Check the connection to GitHub, then run this command again\.\n"my-app" is as it was\./,
  );
  // The same library again, as a command of its own: it waits over a minute more and has nothing else to try
  assert.deepEqual(
    callsOf(box).filter((call) => /^(npx|pnpm)/.test(call)),
    [],
  );
});

test('leaves nothing behind when there was no folder and the template does not come', async (t) => {
  const box = ready(t);
  github(box, 'down');
  const { code, output } = await runCli(box, [TEMPLATE, named('my-app')]);
  assert.equal(code, 1, output);
  assert.deepEqual(inFolder(box), ['keep.txt']);
  assert.doesNotMatch(output, /as it was/);
});

test('puts the folder back when the new one cannot take its place', async (t) => {
  const box = ready(t);
  oldProject(box);
  refuseRename(box, 'new');
  const { code, output } = await runCli(box, [TEMPLATE, named('my-app'), REPLACE]);
  assert.equal(code, 1, output);
  assert.match(output, /EPERM.*"my-app" is as it was/s);
  assert.equal(read(box, 'my-app', 'src', 'mine.ts'), 'my work');
  assert.deepEqual(inFolder(box), ['keep.txt', 'my-app']);
});

test('never deletes the folder it could neither replace nor put back, and says where it is', async (t) => {
  const box = ready(t);
  oldProject(box);
  refuseRename(box, 'any');
  const { code, output } = await runCli(box, [TEMPLATE, named('my-app'), REPLACE]);
  assert.equal(code, 1, output);
  const [staging] = inFolder(box).filter((name) => name.startsWith('.create-tuwa-app-'));
  assert.equal(read(box, staging, 'previous', 'src', 'mine.ts'), 'my work');
  assert.ok(output.includes(path.join(box.inner, staging, 'previous')), output);
  assert.doesNotMatch(output, /as it was/);
});

test('keeps the folder when the person does not want it replaced', async (t) => {
  for (const press of ['n', ENTER]) {
    const box = ready(t);
    oldProject(box);
    const { code, output } = await runCli(box, [TEMPLATE, named('my-app'), { ...REPLACE, press }]);
    assert.equal(code, 0, output);
    assert.match(output, /Aborting/);
    assert.equal(read(box, 'my-app', 'src', 'mine.ts'), 'my work');
    assert.deepEqual(callsOf(box), []);
  }
});

// existsSync follows a link: one that led nowhere was no folder for it, and the project went to where it led
test('asks before it replaces a link, and leaves what the link leads to', async (t) => {
  const box = ready(t);
  fs.symlinkSync(path.join(box.outer, 'nowhere'), path.join(box.inner, 'my-app'));
  const { code, output, answered } = await runCli(box, [TEMPLATE, named('my-app'), REPLACE]);
  assert.equal(answered, 3, output);
  assert.equal(code, 0, output);
  assert.ok(fs.lstatSync(path.join(box.inner, 'my-app')).isDirectory());
  assert.deepEqual(fs.readdirSync(box.outer).sort(), ['inner', 'keep.txt']);
});

test('ends quietly on Ctrl+C at any question', async (t) => {
  for (const steps of [
    [{ ...TEMPLATE, press: CTRL_C }],
    [TEMPLATE, { ...named(''), press: CTRL_C }],
    [TEMPLATE, named('my-app'), { ...REPLACE, press: CTRL_C }],
  ]) {
    const box = ready(t);
    oldProject(box);
    const { code, output, answered } = await runCli(box, steps);
    assert.equal(answered, steps.length, output);
    assert.match(output, /Aborting/);
    assert.doesNotMatch(output, /Error/);
    assert.equal(code, 0, output);
    assert.equal(read(box, 'my-app', 'src', 'mine.ts'), 'my work');
    assert.deepEqual(callsOf(box), []);
  }
});

test('leaves the folder as it was and nothing beside it on Ctrl+C during the download', async (t) => {
  const box = ready(t);
  oldProject(box);
  github(box, 'silent');
  const { code, output } = await runCli(box, [
    TEMPLATE,
    named('my-app'),
    REPLACE,
    { after: /Downloading template/, signal: 'SIGINT', during: 'git ls-remote' },
  ]);
  assert.equal(code, 130, output);
  assert.equal(read(box, 'my-app', 'src', 'mine.ts'), 'my work');
  assert.deepEqual(inFolder(box), ['keep.txt', 'my-app']);
});

test('says when GitHub did not answer and the template is of an earlier download', async (t) => {
  const box = ready(t);
  github(box, 'down');
  archive(box, EARLIER, { 'nextjs-tuwa/package.json': '{ "name": "earlier" }' }, { latestKnown: true });
  const { code, output } = await runCli(box, [TEMPLATE, named('my-app')]);
  assert.equal(code, 0, output);
  assert.match(read(box, 'my-app', 'package.json'), /earlier/);
  assert.match(output, /GitHub did not answer.*saved.*may be out of date/s);
});

test('offers approve-builds for the build scripts pnpm did not run, and installs again', async (t) => {
  const box = ready(t);
  pnpm(box, 'ignored');
  const { code, output } = await runCli(box, [TEMPLATE, named('my-app')]);
  assert.equal(code, 0, output);
  // Without `--all`: which scripts may run is the choice of the person
  assert.deepEqual(
    callsOf(box).filter((call) => call.startsWith('pnpm')),
    ['pnpm --version', 'pnpm install', 'pnpm ignored-builds', 'pnpm approve-builds', 'pnpm install'],
  );
  assert.match(output, /build scripts of esbuild/);
});

test('shows another failure of the install as it is and says what to run', async (t) => {
  for (const state of ['broken', 'old']) {
    const box = ready(t);
    pnpm(box, state);
    const { code, output } = await runCli(box, [TEMPLATE, named('my-app')]);
    assert.equal(code, 1, output);
    assert.deepEqual(
      callsOf(box).filter((call) => call.includes('approve')),
      [],
    );
    assert.match(output, /ERR_PNPM_FETCH_404/);
    assert.match(output, /were not installed: .*pnpm install\n.*\ncd \.\/my-app\npnpm install\n/);
    // The project itself is there
    assert.match(read(box, 'my-app', 'package.json'), /latest/);
  }
});

test('installs with another package manager when there is no pnpm, and says how to go on without any', async (t) => {
  const box = ready(t);
  for (const name of ['pnpm', 'bun', 'yarn']) box.command(name, 'process.exit(1);');
  box.command('npm', '');
  const npm = await runCli(box, [TEMPLATE, named('with-npm')]);
  assert.equal(npm.code, 0, npm.output);
  assert.deepEqual(
    callsOf(box).filter((call) => call.startsWith('npm')),
    ['npm --version', 'npm install'],
  );
  assert.match(npm.output, /pnpm is not detected.*npm run dev/s);
  // The file is for pnpm alone
  assert.deepEqual(fs.readdirSync(path.join(box.inner, 'with-npm')).sort(), ['package.json', 'src']);

  box.command('npm', 'process.exit(1);');
  const none = await runCli(box, [TEMPLATE, named('with-none')]);
  assert.equal(none.code, 0, none.output);
  assert.match(none.output, /No supported package manager.*cd \.\/with-none/s);
});

// Deleted before the download, a folder that could not be deleted whole stopped the run; now the project is there
test(
  'says where the rest is of a folder that could not be deleted whole',
  { skip: process.getuid?.() === 0 },
  async (t) => {
    const box = ready(t);
    oldProject(box);
    fs.chmodSync(path.join(box.inner, 'my-app', 'src'), 0o555);
    const { code, output } = await runCli(box, [TEMPLATE, named('my-app'), REPLACE]);
    const [left] = inFolder(box).filter((name) => name.startsWith('.create-tuwa-app-'));
    fs.chmodSync(path.join(box.inner, left, 'previous', 'src'), 0o755);
    assert.equal(code, 0, output);
    assert.match(read(box, 'my-app', 'package.json'), /latest/);
    assert.ok(output.includes(path.join(box.inner, left, 'previous')), output);
  },
);

test('ends with an error where it cannot write', { skip: process.getuid?.() === 0 }, async (t) => {
  const box = ready(t);
  fs.chmodSync(box.inner, 0o555);
  const { code, output } = await runCli(box, [TEMPLATE, named('my-app')]);
  assert.equal(code, 1, output);
  assert.match(output, /EACCES/);
});
