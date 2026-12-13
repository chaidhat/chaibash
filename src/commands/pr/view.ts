import { existsSync } from "node:fs";
import path from "node:path";
import { copyToClipboard } from "../../clipboard.js";
import { installDependencies } from "../../dependencies.js";
import { runInteractive } from "../../exec.js";
import {
  addWorktreeForBranch,
  addWorktreeFromOrigin,
  discardWorktree,
  fetchFromOrigin,
  listWorktrees,
  localBranchExists,
  mainWorktreePath,
  removeWorktreeAndBranch,
  worktreeFiles,
} from "../../git.js";
import { parsePrNumber, pullRequestByNumber } from "../../github.js";

/**
 * `chai pr view <pr-number> [file]`: with a file, prints its full path in the worktree for that PR's branch.
 * Without one, opens the PR's diff in leaf (`leaf diff <PR url>`).
 */
export async function viewPr(prNumberArg: string, fileArg: string | undefined): Promise<void> {
  const prNumber = parsePrNumber(prNumberArg);
  if (prNumber === null) throw new Error(`\`${prNumberArg}\` is not a PR number`);
  if (fileArg === undefined) await diffPr(prNumber);
  else await printFilePath(prNumber, fileArg);
}

async function diffPr(prNumber: number): Promise<void> {
  const cwd = process.cwd();
  const pr = await pullRequestByNumber(prNumber, cwd);
  await runInteractive("leaf", ["diff", pr.url], cwd);
}

/**
 * Prints the full path of `fileArg` in the worktree for the PR's branch and copies it to the clipboard.
 * Creates `.worktrees/<branch>` first when the branch is not checked out anywhere.
 * Only the path goes to stdout, and the "Copied to clipboard" line only shows in a terminal,
 * so `code "$(chai pr view 6901 Denials.tsx)"` works. Progress goes to stderr.
 */
async function printFilePath(prNumber: number, fileArg: string): Promise<void> {
  const cwd = process.cwd();
  // Checked before any lookup or worktree creation, so a bad path fails fast.
  const relativeFile = relativeFilePath(fileArg);

  const [pr, worktrees] = await Promise.all([pullRequestByNumber(prNumber, cwd), listWorktrees(cwd)]);
  if (pr.isCrossRepository) {
    throw new Error(`PR #${pr.number} comes from a fork, so its branch is not in this repo`);
  }
  const branch = pr.headRefName;
  const worktreePath =
    worktrees.find((worktree) => worktree.branch === branch)?.path ??
    (await createWorktree(branch, freeWorktreePath(mainWorktreePath(worktrees), branch), cwd));

  const result = await findFile(worktreePath, relativeFile);

  console.log(result);
  await copyToClipboard(result);
  if (process.stdout.isTTY) console.log("Copied to clipboard");
}

/** Checks `<file>` is a path inside the repo, like `mb2/src/Denials.tsx` or just `Denials.tsx`, and tidies it. */
function relativeFilePath(fileArg: string): string {
  const normalized = path.normalize(fileArg);
  if (path.isAbsolute(normalized) || normalized === "." || normalized.startsWith("..")) {
    throw new Error(`\`${fileArg}\` must be a file path inside the repo, like mb2/src/Denials.tsx`);
  }
  return normalized;
}

/**
 * Picks `.worktrees/<branch>`, or `<branch>-2`, `<branch>-3` and so on when that folder is taken.
 * A folder can be taken by a different branch, for example when a new branch was created inside it with `gt create`.
 */
function freeWorktreePath(mainPath: string, branch: string): string {
  const base = path.join(mainPath, ".worktrees", branch);
  let candidate = base;
  for (let suffix = 2; existsSync(candidate); suffix++) candidate = `${base}-${suffix}`;
  return candidate;
}

/**
 * Checks out `branch` in a new worktree at `worktreePath`, then installs dependencies.
 * Uses the local branch when there is one, since that is what Graphite stacks on. Otherwise downloads it from origin.
 */
async function createWorktree(branch: string, worktreePath: string, cwd: string): Promise<string> {
  const hadLocalBranch = await localBranchExists(branch, cwd);
  console.error(`Creating ${worktreePath} for \`${branch}\``);
  try {
    if (hadLocalBranch) {
      await addWorktreeForBranch(worktreePath, branch, cwd);
    } else {
      await fetchFromOrigin(branch, cwd);
      await addWorktreeFromOrigin(worktreePath, branch, cwd);
    }
  } catch (error) {
    // `git worktree add` can fail after creating the worktree (for example when a repo hook fails), so always undo.
    // Only delete the branch when this run created it, never one that was already on this computer.
    try {
      if (hadLocalBranch) await discardWorktree(worktreePath, cwd);
      else await removeWorktreeAndBranch(worktreePath, branch, cwd);
    } catch (cleanupError) {
      throw new Error(`${(error as Error).message}\nAlso could not clean up, so remove ${worktreePath} by hand`, { cause: cleanupError });
    }
    throw error;
  }

  await installDependencies(worktreePath);
  return worktreePath;
}

/**
 * Finds `relativeFile` in the worktree and returns its full path.
 * An exact path from the top folder wins. Otherwise the file whose path ends with it, when exactly one does.
 */
async function findFile(worktreePath: string, relativeFile: string): Promise<string> {
  const files = await worktreeFiles(worktreePath);
  const matches = files.includes(relativeFile) ? [relativeFile] : files.filter((file) => file.endsWith(`/${relativeFile}`));
  if (matches.length === 1) return path.join(worktreePath, matches[0] ?? "");

  if (matches.length === 0) throw new Error(`no file matching \`${relativeFile}\` in ${worktreePath}`);
  const shown = matches.slice(0, 10).map((file) => `  ${file}`);
  if (matches.length > shown.length) shown.push(`  ...and ${matches.length - shown.length} more`);
  throw new Error(`\`${relativeFile}\` matches ${matches.length} files. Give more of the path:\n${shown.join("\n")}`);
}
