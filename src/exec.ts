import { execFile, spawn, type StdioOptions } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Runs a program without a shell and returns its stdout. Throws with its stderr on any exit code but 0 and `okExitCode`. */
export async function run(program: string, args: string[], cwd?: string, okExitCode = 0): Promise<string> {
  try {
    const { stdout } = await execFileAsync(program, args, { cwd, maxBuffer: 16 * 1024 * 1024 });
    return stdout;
  } catch (error) {
    const err = error as Omit<NodeJS.ErrnoException, "code"> & { code?: string | number; stdout?: string; stderr?: string };
    if (err.code === okExitCode) return err.stdout ?? "";
    if (err.code === "ENOENT") {
      throw new Error(`\`${program}\` is not installed or not on PATH`);
    }
    const detail = err.stderr?.trim() || err.message;
    throw new Error(`\`${program} ${args.join(" ")}\` failed: ${detail}`);
  }
}

/**
 * Runs a program without a shell, showing its output live in the terminal.
 * Use it for slow steps like installs, where the user should see progress. Throws when the program fails.
 * The program's output goes to stderr, so `chai`'s own stdout stays clean for results like a path.
 */
export async function runLive(program: string, args: string[], cwd?: string): Promise<void> {
  await runAttached(program, args, cwd, ["inherit", process.stderr, process.stderr]);
}

/** Runs a full-screen program like an editor without a shell, handing it this terminal until it exits. Throws when it fails. */
export async function runInteractive(program: string, args: string[], cwd?: string): Promise<void> {
  await runAttached(program, args, cwd, "inherit");
}

async function runAttached(program: string, args: string[], cwd: string | undefined, stdio: StdioOptions): Promise<void> {
  const child = spawn(program, args, { cwd, stdio });
  const exitCode = await new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") throw new Error(`\`${program}\` is not installed or not on PATH`);
    throw error;
  });
  if (exitCode !== 0) {
    throw new Error(`\`${program} ${args.join(" ")}\` failed with exit code ${exitCode ?? "unknown (killed by a signal)"}`);
  }
}
