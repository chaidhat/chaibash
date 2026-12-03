import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Puts `text` on the macOS clipboard with `pbcopy`, which ships with macOS. */
export async function copyToClipboard(text: string): Promise<void> {
  const copying = execFileAsync("pbcopy", []);
  copying.child.stdin?.end(text);
  try {
    await copying;
  } catch (error) {
    throw new Error(`could not copy to the clipboard: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}
