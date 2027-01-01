import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(pkgRoot, '..', '..');
const distEntry = path.join(pkgRoot, 'dist', 'index.js');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

test('CLI --help and -h exit 0 and list nextjs-tuwa as the default template', () => {
  for (const flag of ['--help', '-h']) {
    const output = execFileSync(process.execPath, [distEntry, flag], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    assert.ok(output.startsWith('Usage: npm create @tuwaio/tuwa-app\n\nCreate a new TUWA app from a template.\n'), output);
    assert.match(output, /nextjs-tuwa \(default\)/);

    const tuwaIdx = output.indexOf('nextjs-tuwa (default)');
    const quasarIdx = output.indexOf('nextjs-tuwa-quasar');
    assert.ok(tuwaIdx !== -1 && quasarIdx !== -1 && tuwaIdx < quasarIdx, 'nextjs-tuwa must appear before nextjs-tuwa-quasar');
  }
});

// `npm create @tuwaio/tuwa-app` runs the one program of `@tuwaio/create-tuwa-app`, and release-please finds the package by
// its folder: a name changed in one place alone is a command that runs nothing, or a version nobody publishes
test('the command, the package, its program, its folder and its release have one name', () => {
  const pkg = readJson(path.join(pkgRoot, 'package.json'));
  assert.equal(pkg.name, '@tuwaio/create-tuwa-app');
  assert.deepEqual(pkg.bin, { 'create-tuwa-app': 'dist/index.js' });
  assert.deepEqual(pkg.publishConfig, { access: 'public' });
  const folder = path.relative(repoRoot, pkgRoot).split(path.sep).join('/');
  assert.equal(folder, 'packages/create-tuwa-app');
  assert.deepEqual(readJson(path.join(repoRoot, 'release-please-config.json')).packages, {
    [folder]: { 'package-name': pkg.name, 'release-type': 'node' },
  });
  assert.deepEqual(readJson(path.join(repoRoot, '.release-please-manifest.json')), { [folder]: pkg.version });
});

test('every page and template names the command as it is, and none its earlier name', () => {
  const tracked = execFileSync('git', ['ls-files', '-z', '--', '*.md', '*.tsx', '*.ts', '*.mjs', '*.json', '*.yml'], {
    cwd: repoRoot,
    encoding: 'utf-8',
  })
    .split('\0')
    // The changelog tells of the releases under the earlier name, and this test names it
    .filter((file) => file && !file.endsWith('CHANGELOG.md') && !file.endsWith('cli.test.mjs'));
  const text = (file) => fs.readFileSync(path.join(repoRoot, file), 'utf-8');
  const there = tracked.filter((file) => fs.existsSync(path.join(repoRoot, file)));
  assert.deepEqual(
    there.filter((file) => text(file).includes('create-cosmos-playground')),
    [],
  );
  for (const template of fs.readdirSync(path.join(repoRoot, 'examples'))) {
    assert.ok(
      text(`examples/${template}/README.md`).includes(`npm create @tuwaio/tuwa-app   # choose ${template}\n`),
      `${template} README names the command and the template to choose`,
    );
  }
});

test('Built CLI entrypoint emits native ESM for ESM-only dependencies', () => {
  const source = fs.readFileSync(distEntry, 'utf-8');

  assert.ok(source.startsWith('#!/usr/bin/env node\n'), 'dist/index.js must preserve the Node shebang');
  assert.match(source, /import\s+\{\s*execa\s*\}\s+from\s+['"]execa['"]/);
  assert.doesNotMatch(source, /require\(['"]execa['"]\)/);
  assert.doesNotMatch(source, /require\(['"]degit['"]\)/);
});

test('CLI package.json and tsconfig.json enforce ESM packaging and Node types', () => {
  const pkg = readJson(path.join(pkgRoot, 'package.json'));
  const tsconfig = readJson(path.join(pkgRoot, 'tsconfig.json'));

  assert.equal(pkg.type, 'module');
  assert.deepEqual(pkg.files, ['dist']);
  assert.equal(pkg.sideEffects, false);
  assert.equal(pkg.engines?.node, '>=22.12.0');

  assert.equal(tsconfig.compilerOptions?.module, 'NodeNext');
  assert.equal(tsconfig.compilerOptions?.moduleResolution, 'NodeNext');
  assert.ok(
    Array.isArray(tsconfig.compilerOptions?.types) && tsconfig.compilerOptions.types.includes('node'),
    'tsconfig.json must explicitly include "node" in compilerOptions.types',
  );
});

test('npm pack --dry-run ships dist output without src, tsconfig.json, or test files', () => {
  const raw = execFileSync('npm', ['pack', '--dry-run', '--json'], {
    cwd: pkgRoot,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const parsed = JSON.parse(raw);
  const packInfo = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
  const paths = packInfo.files.map((file) => file.path);

  assert.ok(paths.includes('dist/index.js'), `tarball must contain dist/index.js, got: ${paths.join(', ')}`);
  assert.ok(
    !paths.some((filePath) => filePath.startsWith('src/') || filePath.startsWith('test/') || filePath === 'tsconfig.json'),
    `tarball must not ship source, test, or tsconfig files, got: ${paths.join(', ')}`,
  );
});

test('Workspace templates avoid placeholder names and align engines and packageManager', () => {
  const rootPkg = readJson(path.join(repoRoot, 'package.json'));
  const expectedPm = 'pnpm@12.18.0';

  assert.equal(rootPkg.engines?.node, '>=22.12.0');
  assert.equal(rootPkg.packageManager, expectedPm);

  const examplesDir = path.join(repoRoot, 'examples');
  const templates = fs
    .readdirSync(examplesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  assert.ok(templates.length > 0, 'examples directory must contain templates');

  for (const template of templates) {
    const templatePkg = readJson(path.join(examplesDir, template, 'package.json'));
    assert.equal(templatePkg.engines?.node, '>=22.12.0', `${template} engines.node must be >=22.12.0`);
    assert.equal(templatePkg.packageManager, expectedPm, `${template} packageManager must be ${expectedPm}`);

    // What the README asks for is what `engines` and ESLint ask for: an update of ESLint is an update of this sentence
    const readme = fs.readFileSync(path.join(examplesDir, template, 'README.md'), 'utf-8');
    assert.match(templatePkg.devDependencies.eslint, /^\^10\./, `${template} README names the Node.js of ESLint 10`);
    assert.ok(
      readme.includes(
        'Node.js 22.12 or newer is required (the `engines` field), and `pnpm lint` needs `^22.13.0 || >=24`, as ESLint 10 does.',
      ),
      `${template} README must name the Node.js its engines field and ESLint ask for`,
    );
    assert.equal(readme.match(/Node\.js \d/g)?.length, 1, `${template} README must name one version of Node.js`);

    const appConfigPath = path.join(examplesDir, template, 'src', 'configs', 'appConfig.ts');
    if (fs.existsSync(appConfigPath)) {
      const content = fs.readFileSync(appConfigPath, 'utf-8');
      assert.ok(
        !content.includes('Satellite EVM Test App'),
        `${template} appConfig.ts must not contain the "Satellite EVM Test App" placeholder`,
      );
    }
  }
});

test('Non-Quasar, non-SIWX Solana templates register the view-only impersonated Solana wallet idempotently', () => {
  const examplesDir = path.join(repoRoot, 'examples');
  const impersonatedSolanaTemplates = ['nextjs-tuwa', 'nextjs-tuwa-not-sdk', 'vite-tuwa'];
  const excludedTemplates = ['nextjs-tuwa-quasar', 'nextjs-tuwa-payments', 'nextjs-solana', 'nextjs-evm'];

  for (const template of impersonatedSolanaTemplates) {
    const providerPath = path.join(examplesDir, template, 'src', 'providers', 'SatelliteConnectProviders.tsx');
    const source = fs.readFileSync(providerPath, 'utf-8');

    assert.match(
      source,
      /registerImpersonatedSolanaWallet\(\)/,
      `${template} must register the view-only impersonated Solana wallet`,
    );
    assert.match(
      source,
      /typeof window !== ['"]undefined['"]/,
      `${template} must guard Solana impersonated wallet registration for SSR`,
    );
    assert.match(
      source,
      /globalThis/,
      `${template} must guard Solana impersonated wallet registration via globalThis against duplicate registration`,
    );
    assert.match(source, /\bwithImpersonated\b/, `${template} must enable withImpersonated on NovaConnectProvider`);
  }

  for (const template of excludedTemplates) {
    const providerPath = path.join(examplesDir, template, 'src', 'providers', 'SatelliteConnectProviders.tsx');
    const source = fs.readFileSync(providerPath, 'utf-8');

    assert.doesNotMatch(
      source,
      /registerImpersonatedSolanaWallet/,
      `${template} must not register the impersonated Solana wallet`,
    );
    assert.doesNotMatch(source, /\bwithImpersonated\b/, `${template} must not enable withImpersonated`);
  }
});

// People put their own code where the comment says to fulfil the order. A paid invoice names the order and says nothing of
// what it costs, so the comparison with what the shop issued stands before that place
test('the shop template compares a paid invoice with the one it issued before it fulfils the order', () => {
  const shop = path.join(repoRoot, 'examples', 'nextjs-tuwa-payments', 'src', 'app');
  const route = fs.readFileSync(path.join(shop, 'api', 'webhooks', 'quasar', 'route.ts'), 'utf-8');
  const place = route.indexOf('// Fulfil the order here');
  assert.notEqual(place, -1, 'the route says where to fulfil the order');
  const before = route.slice(route.indexOf("event.type === 'invoice.paid'"), place);
  for (const compared of [
    'invoice?.total === issued.total',
    'invoice.currency === issued.currency',
    'event.environment === issued.environment',
    // Never `=== 'api'`: Quasar leaves the field out where it does not know
    "invoice.issuedBy !== 'dashboard'",
  ]) {
    assert.ok(before.includes(compared), `${compared} stands before the place to fulfil the order`);
  }
  const actions = fs.readFileSync(path.join(shop, 'actions.ts'), 'utf-8');
  assert.match(actions, /payments\.createInvoice\([\s\S]*?rememberIssued\(orderId, invoice\)/);
});

// A version published to npm cannot be replaced, and its tag comes with the release: the tests run before both
test('the release workflow tags and publishes only what the tests have passed', () => {
  assert.equal(readJson(path.join(repoRoot, 'package.json')).scripts.test, 'pnpm --filter "./packages/**" test');

  const workflow = fs.readFileSync(path.join(repoRoot, '.github', 'workflows', 'release.yml'), 'utf-8');
  const jobs = Object.fromEntries(
    workflow
      .slice(workflow.indexOf('\njobs:\n'))
      .split(/\n(?= {2}[\w-]+:\n)/)
      .slice(1)
      .map((job) => [job.trim().split(':')[0], job]),
  );
  assert.deepEqual(Object.keys(jobs), ['test', 'release-please', 'call-stable-publish']);
  assert.match(jobs.test, /\n {8}run: pnpm test\n/);
  assert.match(jobs.test, /\n {4}permissions:\n {6}contents: read\n {4}steps:/);
  assert.match(jobs['release-please'], /\n {4}needs: test\n/);
  assert.match(jobs['call-stable-publish'], /\n {4}needs: release-please\n/);
  assert.doesNotMatch(workflow, /continue-on-error|always\(\)|!cancelled\(\)/);
});
