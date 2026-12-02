import { run } from "./exec.js";

export interface Worktree {
  path: string;
  /** Short branch name, or null when the worktree has a detached HEAD or is bare. */
  branch: string | null;
  head: string | null;
}

/** Returns the top-level folder of the git worktree that contains `cwd`. */
export async function repoTopLevel(cwd: string): Promise<string> {
  try {
    return (await run("git", ["rev-parse", "--show-toplevel"], cwd)).trim();
  } catch (error) {
    throw new Error(`${cwd} is not inside a git repository`, { cause: error });
  }
}

/** Lists every worktree of the repo that contains `cwd`, using git's stable porcelain format. */
export async function listWorktrees(cwd: string): Promise<Worktree[]> {
  const output = await run("git", ["worktree", "list", "--porcelain"], cwd);
  return parseWorktreePorcelain(output);
}

/** Parses `git worktree list --porcelain`: blocks separated by blank lines, one `key value` per line. */
export function parseWorktreePorcelain(output: string): Worktree[] {
  const worktrees: Worktree[] = [];
  for (const block of output.split("\n\n")) {
    let worktree: Worktree | null = null;
    for (const line of block.split("\n")) {
      const [key, ...rest] = line.split(" ");
      const value = rest.join(" ");
      if (key === "worktree") worktree = { path: value, branch: null, head: null };
      else if (worktree && key === "HEAD") worktree.head = value;
      else if (worktree && key === "branch") worktree.branch = value.replace(/^refs\/heads\//, "");
    }
    if (worktree) worktrees.push(worktree);
  }
  return worktrees;
}
