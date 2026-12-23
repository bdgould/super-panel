import path from 'node:path';

// Programs we start directly. Everything else (shortcuts, scripts, documents)
// goes to the Windows shell handler, which knows how to open it.
const DIRECT_EXTENSIONS = new Set(['.exe', '.com']);

// Starts the target and resolves as soon as it is running, never waiting for
// it to exit. No shell is involved, so arguments are passed verbatim and
// cannot be interpreted as extra commands.
export async function launchApp(appPath, args = [], { spawn, openPath }) {
  if (!appPath || typeof appPath !== 'string') {
    throw new Error('Invalid application path');
  }
  if (!Array.isArray(args) || args.some(arg => typeof arg !== 'string')) {
    throw new Error('Invalid arguments');
  }

  if (!DIRECT_EXTENSIONS.has(path.extname(appPath).toLowerCase())) {
    if (args.length > 0) {
      throw new Error('Arguments are supported only for .exe programs');
    }
    // openPath resolves to an error message, or '' on success
    const error = await openPath(appPath);
    if (error) throw new Error(error);
    return;
  }

  await new Promise((resolve, reject) => {
    const child = spawn(appPath, args, {
      detached: true,
      stdio: 'ignore',
      shell: false,
      cwd: path.dirname(appPath),
    });
    child.once('error', reject);
    child.once('spawn', () => {
      // Let the program outlive SuperPanel and don't keep a handle to it
      child.unref();
      resolve();
    });
  });
}
