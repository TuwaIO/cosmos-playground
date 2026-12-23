#!/usr/bin/env node

import path from 'node:path';

import { execa } from 'execa';
import fs from 'fs-extra';
import prompts from 'prompts';

import { createProject, isThere, messageOf, projectNameProblem } from './project.js';

// Client-only multi-chain template comes first so pressing Enter works without external API keys.
const AVAILABLE_TEMPLATES = [
  'nextjs-tuwa',
  'nextjs-tuwa-quasar',
  'nextjs-solana',
  'nextjs-evm',
  'vite-tuwa',
  'nextjs-tuwa-not-sdk',
  'nextjs-tuwa-payments',
] as const;

const DEFAULT_TEMPLATE = AVAILABLE_TEMPLATES[0];

type PackageManager = 'pnpm' | 'bun' | 'yarn' | 'npm' | null;

function printHelp(): void {
  const templates = AVAILABLE_TEMPLATES.map((template) =>
    template === DEFAULT_TEMPLATE ? `  - ${template} (default)` : `  - ${template}`,
  ).join('\n');

  console.log(
    [
      'Usage: create-cosmos-playground [options]',
      '',
      'Create a new TUWA Cosmos Playground project interactively.',
      '',
      'Options:',
      '  -h, --help  Show this help message and exit',
      '',
      'Available templates:',
      templates,
    ].join('\n'),
  );
}

/**
 * Checks whether a specific CLI command is executable in the current environment.
 * @param command - The executable command name to verify.
 * @returns A promise resolving to true if the command succeeded, false otherwise.
 */
async function isCommandAvailable(command: string): Promise<boolean> {
  try {
    await execa(command, ['--version']);
    return true;
  } catch {
    return false;
  }
}

/**
 * Detects the best available package manager installed on the host machine.
 * Priority order: pnpm > bun > yarn > npm.
 * @returns The detected package manager or null if none was found.
 */
async function detectPackageManager(): Promise<PackageManager> {
  if (await isCommandAvailable('pnpm')) return 'pnpm';
  if (await isCommandAvailable('bun')) return 'bun';
  if (await isCommandAvailable('yarn')) return 'yarn';
  if (await isCommandAvailable('npm')) return 'npm';
  return null;
}

/**
 * Lists the packages whose build scripts pnpm did not run, which is what makes its install fail without another fault.
 * @param projectPath - The folder of the project.
 * @returns Their names, or none when pnpm names none.
 */
async function ignoredBuilds(projectPath: string): Promise<string[]> {
  const { stdout } = await execa('pnpm', ['ignored-builds'], { cwd: projectPath });
  // The packages stand under this line, one a line. Those the project itself refuses are in a list of their own
  const [, list = ''] = stdout.split('Automatically ignored builds during installation:');
  const names: string[] = [];
  for (const line of list.split(/\r?\n/).slice(1)) {
    const name = /^ {2}(\S+)$/.exec(line)?.[1];
    if (!name) break;
    if (name !== 'None') names.push(name);
  }
  return names;
}

/**
 * Installs the dependencies of the project.
 * @param packageManager - The package manager to install with.
 * @param projectPath - The folder of the project.
 */
async function installDependencies(packageManager: NonNullable<PackageManager>, projectPath: string): Promise<void> {
  const install = () => execa(packageManager, ['install'], { cwd: projectPath, stdio: 'inherit' });
  if (packageManager !== 'pnpm') {
    console.log(`\n⚠️  Warning: pnpm is not detected on your system. Falling back to ${packageManager}.`);
    console.log(`💡 We recommend installing pnpm: https://pnpm.io/installation`);
    console.log(`\n📦 Installing dependencies with ${packageManager}...`);
    await install();
    return;
  }

  // Ensure pnpm-workspace.yaml pre-configures known build scripts to avoid ERR_PNPM_IGNORED_BUILDS
  const workspaceYamlPath = path.join(projectPath, 'pnpm-workspace.yaml');
  if (!fs.existsSync(workspaceYamlPath)) {
    const defaultWorkspaceConfig = ['allowBuilds:', "  '@reown/appkit': true", '  esbuild: true', ''].join('\n');
    await fs.writeFile(workspaceYamlPath, defaultWorkspaceConfig, 'utf-8');
  }

  console.log(`\n📦 Installing dependencies with pnpm...`);
  try {
    await install();
  } catch (error) {
    const ignored = await ignoredBuilds(projectPath).catch(() => []);
    if (ignored.length === 0) throw error;
    // A build script runs on the computer of the person, who chooses the ones that may
    console.log(`\n⚙️  pnpm did not run the build scripts of ${ignored.join(', ')}. Choose the ones to allow:`);
    await execa('pnpm', ['approve-builds'], { cwd: projectPath, stdio: 'inherit' });
    await install();
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }

  console.log('✨ Creating a new Cosmos Playground project...');

  // A question given up with Ctrl+C, Ctrl+D or Esc has no answer
  const { template } = await prompts({
    type: 'select',
    name: 'template',
    message: 'Which template would you like to use?',
    choices: AVAILABLE_TEMPLATES.map((name) => ({ title: name, value: name })),
    initial: 0,
  });
  if (!template) {
    console.log('Aborting...');
    return;
  }

  const { projectName } = await prompts({
    type: 'text',
    name: 'projectName',
    message: `What is the name of your new project? (e.g., my-new-app)`,
    validate: (name: string) => projectNameProblem(name) ?? true,
    format: (name: string) => name.trim(),
  });
  if (!projectName) {
    console.log('Aborting...');
    return;
  }

  const projectPath = path.join(process.cwd(), projectName);
  const replaces = isThere(projectPath);
  if (replaces) {
    const { agreed } = await prompts({
      type: 'confirm',
      name: 'agreed',
      message: `"${projectName}" already exists. Replace it? Everything in it will be deleted.`,
      initial: false,
    });
    if (!agreed) {
      console.log('Aborting...');
      return;
    }
  }

  console.log(`\n⬇️ Downloading template "${template}" from GitHub...`);
  await createProject(template, projectPath, replaces);
  console.log(`\n🎉 Your new project "${projectName}" has been created!`);

  const packageManager = await detectPackageManager();
  if (!packageManager) {
    console.log(`\n⚠️  Warning: No supported package manager (pnpm, npm, bun, yarn) detected on your system.`);
    console.log(`📁 Project template was successfully cloned into ./${projectName}`);
    console.log(`\n💡 To complete setup:`);
    console.log(`1. Install pnpm (recommended: https://pnpm.io/installation) or Node.js / npm`);
    console.log(`2. cd ./${projectName}`);
    console.log(`3. pnpm install && pnpm dev`);
    return;
  }
  try {
    await installDependencies(packageManager, projectPath);
  } catch (error) {
    const next = `cd ./${projectName}\n${packageManager} install`;
    throw new Error(
      `The dependencies were not installed: ${messageOf(error)}\nThe project itself is ready. To install them:\n${next}`,
      { cause: error },
    );
  }

  const devCommand = packageManager === 'npm' ? 'npm run dev' : `${packageManager} dev`;

  console.log(`\n✅ Done! Next steps:`);
  console.log(`cd ./${projectName}`);
  console.log(`cp .env.example .env   # then fill in the values you need (see README.md)`);
  console.log(`${devCommand}`);

  console.log(`\n---------------------------------------------------------`);
  console.log(`💡 Troubleshooting:`);
  console.log(`If the downloaded files are read-only, make them writable for your user:`);
  console.log(`chmod -R u+w "${projectPath}"`);

  console.log(`\n❤️  Support us:`);
  console.log(`If you enjoy using TUWA, please give us a star on GitHub:`);
  console.log(`https://github.com/TuwaIO/nova-uikit`);
  console.log(`---------------------------------------------------------`);
}

main().catch((error: unknown) => {
  console.error(`\n❌ ${messageOf(error)}`);
  process.exitCode = 1;
});
