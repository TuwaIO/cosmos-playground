import fs from 'node:fs';
import path from 'node:path';

import degit from 'degit';

const REPO_URL = 'TuwaIO/cosmos-playground/examples';

/**
 * What is wrong with the name of a project. The project is one folder in the current one, and its name is the name of
 * that folder: "." and ".." are folders that exist, and whoever agrees to replace one loses all that is in it.
 * @param name - What was typed.
 * @returns The words for the person, or undefined for a name that will do.
 */
export function projectNameProblem(name: string): string | undefined {
  const folder = name.trim();
  if (!folder) return 'Project name cannot be empty.';
  if (/[\\/]/.test(folder) || /^\.+$/.test(folder)) {
    return 'Enter the name of a folder, not a path: the project is created in the current folder.';
  }
  return undefined;
}

/**
 * Whether something is at a path, a link that leads nowhere included.
 * @param target - The path.
 * @returns True for a folder, a file or a link.
 */
export function isThere(target: string): boolean {
  return fs.lstatSync(target, { throwIfNoEntry: false }) !== undefined;
}

/**
 * What an error says, without the name of its class.
 * @param error - What was thrown.
 * @returns Its words.
 */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Downloads a template from GitHub, without the history of the repository.
 * @param template - Its folder in `examples`.
 * @param destination - A folder that does not exist yet.
 */
async function download(template: string, destination: string): Promise<void> {
  const emitter = degit(`${REPO_URL}/${template}`);
  emitter.on('info', ({ code }) => {
    if (code !== 'USING_CACHE') return;
    console.log(
      '⚠️  GitHub did not answer: this is the copy an earlier run saved on this computer. It may be out of date.',
    );
  });
  try {
    await emitter.clone(destination);
  } catch (error) {
    throw new Error(
      `The template could not be downloaded: ${messageOf(error)}. Check the connection to GitHub, then run this command again.`,
      { cause: error },
    );
  }
}

/**
 * Creates the folder of a project from a template. The template comes into a folder beside it first: a folder of that
 * name goes only once the new one is whole, and stays as it was when the download fails or is stopped with Ctrl+C.
 * @param template - Its folder in `examples`.
 * @param projectPath - The folder of the project.
 * @param replaces - The person agreed to lose what is there.
 */
export async function createProject(template: string, projectPath: string, replaces: boolean): Promise<void> {
  const staging = fs.mkdtempSync(path.join(path.dirname(projectPath), '.create-cosmos-playground-'));
  const downloaded = path.join(staging, 'template');
  const previous = path.join(staging, 'previous');
  // Never the whole of it: what the project replaces may be in there
  const clean = () => {
    fs.rmSync(downloaded, { recursive: true, force: true });
    if (!isThere(previous)) fs.rmSync(staging, { recursive: true, force: true });
  };
  const onInterrupt = () => {
    clean();
    process.exit(130);
  };
  process.once('SIGINT', onInterrupt);
  try {
    await download(template, downloaded);
    if (replaces) fs.renameSync(projectPath, previous);
    try {
      fs.renameSync(downloaded, projectPath);
    } catch (error) {
      if (replaces) fs.renameSync(previous, projectPath);
      throw error;
    }
  } catch (error) {
    clean();
    const kept = isThere(projectPath) ? `\n"${path.basename(projectPath)}" is as it was.` : '';
    throw new Error(`${messageOf(error)}${kept}`, { cause: error });
  } finally {
    process.removeListener('SIGINT', onInterrupt);
  }
  try {
    fs.rmSync(staging, { recursive: true, force: true });
  } catch {
    console.log(`⚠️  Not everything of the folder it replaced could be deleted. What is left is in ${previous}`);
  }
}
