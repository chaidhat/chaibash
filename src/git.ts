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

/** Checks a proposed branch name with git's own rules, and returns git's normalized form of it. */
export async function validBranchName(name: string, cwd: string): Promise<string> {
  try {
    return (await run("git", ["check-ref-format", "--branch", name], cwd)).trim();
  } catch (error) {
    throw new Error(`\`${name}\` is not a valid branch name`, { cause: error });
  }
}

/** Returns true when `branch` exists as a local branch. */
export async function localBranchExists(branch: string, cwd: string): Promise<boolean> {
  try {
    await run("git", ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], cwd);
    return true;
  } catch {
    return false;
  }
}

/** Creates a new worktree at `worktreePath` with a new branch `branch` that starts from `base`. */
export async function addWorktree(worktreePath: string, branch: string, base: string, cwd: string): Promise<void> {
  await run("git", ["worktree", "add", "-b", branch, worktreePath, base], cwd);
}

/** Removes a worktree and deletes its branch. Used to undo `addWorktree` when a later step fails. */
export async function removeWorktreeAndBranch(worktreePath: string, branch: string, cwd: string): Promise<void> {
  await run("git", ["worktree", "remove", "--force", worktreePath], cwd);
  await run("git", ["branch", "-D", branch], cwd);
}
