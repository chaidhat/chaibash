import { existsSync } from "node:fs";
import { run } from "./exec.js";

export interface Worktree {
  path: string;
  /** Short branch name, or null when the worktree has a detached HEAD or is bare. */
  branch: string | null;
  head: string | null;
  /** True when the worktree's folder is gone, so `git worktree prune` would remove it. */
  prunable: boolean;
}

/** Returns the main checkout's folder. git always lists it first, before any linked worktrees. */
export function mainWorktreePath(worktrees: Worktree[]): string {
  const main = worktrees[0];
  if (!main) throw new Error("git listed no worktrees for this repo");
  return main.path;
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
      if (key === "worktree") worktree = { path: value, branch: null, head: null, prunable: false };
      else if (worktree && key === "HEAD") worktree.head = value;
      else if (worktree && key === "branch") worktree.branch = value.replace(/^refs\/heads\//, "");
      else if (worktree && key === "prunable") worktree.prunable = true;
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

/**
 * Creates a new worktree at `worktreePath` with a new branch `branch` that starts from `startPoint`.
 * `--no-track` stops git from setting `startPoint` as the new branch's upstream,
 * so a plain `git push` can never push the new branch's work onto master or the parent PR's branch.
 */
export async function addWorktree(worktreePath: string, branch: string, startPoint: string, cwd: string): Promise<void> {
  await run("git", ["worktree", "add", "--no-track", "-b", branch, worktreePath, startPoint], cwd);
}

/** Counts commits on `origin/<branch>` that the local `branch` does not have yet. */
export async function commitsBehindOrigin(branch: string, cwd: string): Promise<number> {
  return Number((await run("git", ["rev-list", "--count", `${branch}..origin/${branch}`], cwd)).trim());
}

/** Creates a new worktree at `worktreePath` that checks out the existing local branch `branch`. */
export async function addWorktreeForBranch(worktreePath: string, branch: string, cwd: string): Promise<void> {
  await run("git", ["worktree", "add", worktreePath, branch], cwd);
}

/** Creates a new worktree at `worktreePath` with a new local branch `branch` that follows `origin/<branch>`. */
export async function addWorktreeFromOrigin(worktreePath: string, branch: string, cwd: string): Promise<void> {
  await run("git", ["worktree", "add", "--track", "-b", branch, worktreePath, `origin/${branch}`], cwd);
}

/** Lists the worktree's files, relative to its top folder: committed files plus new files that are not ignored. */
export async function worktreeFiles(worktreePath: string): Promise<string[]> {
  const output = await run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], worktreePath);
  return [...new Set(output.split("\0").filter(Boolean))];
}

/** Downloads the latest `branch` from `origin`, updating `origin/<branch>`. */
export async function fetchFromOrigin(branch: string, cwd: string): Promise<void> {
  try {
    await run("git", ["fetch", "origin", branch], cwd);
  } catch (error) {
    throw new Error(`could not fetch \`${branch}\` from origin. Does the repo have that branch?`, { cause: error });
  }
}

/** Returns true when the worktree has uncommitted changes or untracked files. Ignored files like `node_modules` do not count. */
export async function hasLocalChanges(worktreePath: string): Promise<boolean> {
  return (await run("git", ["status", "--porcelain"], worktreePath)).trim() !== "";
}

/** Removes git's record of every worktree whose folder is gone. Their branches are kept. */
export async function pruneWorktrees(cwd: string): Promise<void> {
  await run("git", ["worktree", "prune"], cwd);
}

/** Removes a worktree but keeps its branch. git refuses when the worktree has uncommitted changes or untracked files. */
export async function removeWorktree(worktreePath: string, cwd: string): Promise<void> {
  await run("git", ["worktree", "remove", worktreePath], cwd);
}

/**
 * Removes a worktree and deletes its branch, skipping whichever does not exist.
 * Used to undo `addWorktree`, which can fail partway and leave only some of them behind.
 */
export async function removeWorktreeAndBranch(worktreePath: string, branch: string, cwd: string): Promise<void> {
  await discardWorktree(worktreePath, cwd);
  if (await localBranchExists(branch, cwd)) await run("git", ["branch", "-D", branch], cwd);
}

/** Deletes a worktree's folder even with uncommitted or untracked files in it, keeping its branch. */
export async function discardWorktree(worktreePath: string, cwd: string): Promise<void> {
  if (existsSync(worktreePath)) await run("git", ["worktree", "remove", "--force", worktreePath], cwd);
}

/** Returns the patch that turns `before` into `after`, two folders inside `cwd`. Empty when they hold the same files. */
export async function diffFolders(before: string, after: string, cwd: string): Promise<string> {
  const foldersDiffer = 1;
  return run("git", ["diff", "--no-index", "--no-prefix", "--no-ext-diff", "--no-color", before, after], cwd, foldersDiffer);
}
