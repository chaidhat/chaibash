import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Runs a program without a shell and returns its stdout. Throws with the program's stderr on failure. */
export async function run(program: string, args: string[], cwd?: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync(program, args, { cwd, maxBuffer: 16 * 1024 * 1024 });
    return stdout;
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === "ENOENT") {
      throw new Error(`\`${program}\` is not installed or not on PATH`);
    }
    const detail = err.stderr?.trim() || err.message;
    throw new Error(`\`${program} ${args.join(" ")}\` failed: ${detail}`);
  }
}
