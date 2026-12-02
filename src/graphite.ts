import { run } from "./exec.js";

/** Tracks `branch` in Graphite with `parent` as the branch it is stacked on. Runs without prompts. */
export async function trackBranch(branch: string, parent: string, cwd: string): Promise<void> {
  await run("gt", ["track", branch, "--parent", parent, "--no-interactive"], cwd);
}
