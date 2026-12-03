import { existsSync } from "node:fs";
import path from "node:path";
import { runLive } from "../../exec.js";
import { addWorktree, commitsBehindOrigin, fetchFromOrigin, listWorktrees, localBranchExists, removeWorktreeAndBranch, validBranchName } from "../../git.js";
import { pullRequestByNumber } from "../../github.js";
import { trackBranch } from "../../graphite.js";

/** Long-lived branches a new stack can start from, instead of an open PR. */
const BASE_BRANCHES = ["master", "main", "staging"];

/** Where the new branch starts and which branch Graphite stacks it on. */
interface Base {
  /** Graphite parent of the new branch. */
  parent: string;
  /** Commit the new branch starts from. */
  startPoint: string;
  /** How the base is described to the user. */
  label: string;
}

/**
 * `chai pr new <base> <name>`: starts a new branch, either stacked on top of an open PR (`<base>` is its number)
 * or as a new stack on master, main or staging. Creates `.worktrees/<name>`, tracks the branch in Graphite,
 * installs bun dependencies when the repo uses bun, and prints the `cd` to get there.
 */
export async function newPr(baseArg: string, nameArg: string): Promise<void> {
  const cwd = process.cwd();
  const [base, name, worktrees] = await Promise.all([
    resolveBase(baseArg, cwd),
    validBranchName(nameArg, cwd),
    listWorktrees(cwd),
  ]);

  // git lists the main checkout first, so new worktrees go in its `.worktrees/` folder wherever this is run from.
  const mainPath = worktrees[0]?.path;
  if (!mainPath) throw new Error("git listed no worktrees for this repo");
  const worktreePath = path.join(mainPath, ".worktrees", name);

  // Checked up front so the cleanup below only ever removes what this command created.
  if (await localBranchExists(name, cwd)) throw new Error(`branch \`${name}\` already exists`);
  if (existsSync(worktreePath)) throw new Error(`${worktreePath} already exists`);

  console.log(`Creating ${worktreePath} on top of ${base.label}`);
  try {
    await addWorktree(worktreePath, name, base.startPoint, cwd);
    await trackBranch(name, base.parent, worktreePath);
  } catch (error) {
    // `git worktree add` can fail after creating the worktree (for example when a repo hook fails), so always undo.
    // That way a retry with the same name works, and no branch is left that Graphite does not know about.
    try {
      await removeWorktreeAndBranch(worktreePath, name, cwd);
    } catch (cleanupError) {
      throw new Error(`${(error as Error).message}\nAlso could not clean up, so remove ${worktreePath} and branch \`${name}\` by hand`, {
        cause: cleanupError,
      });
    }
    throw error;
  }

  await installDependencies(worktreePath);
  console.log(`\ncd ${worktreePath}`);
}

/** Turns the `<base>` argument into a base branch: one of BASE_BRANCHES, or the branch of an open PR. */
async function resolveBase(baseArg: string, cwd: string): Promise<Base> {
  if (BASE_BRANCHES.includes(baseArg)) {
    if (!(await localBranchExists(baseArg, cwd))) {
      throw new Error(`\`${baseArg}\` is not a branch on this computer`);
    }
    // Start from the local branch, like `gt create`, since Graphite compares the new branch against it.
    // Starting from a newer origin/<base> would make Graphite count the missing base commits as part of the new branch.
    await fetchFromOrigin(baseArg, cwd);
    const behind = await commitsBehindOrigin(baseArg, cwd);
    if (behind > 0) {
      console.warn(`Warning: local ${baseArg} is ${behind} commit(s) behind origin/${baseArg}. Run \`gt sync\` to update it`);
    }
    return { parent: baseArg, startPoint: baseArg, label: baseArg };
  }

  const prNumber = Number(baseArg);
  if (!Number.isInteger(prNumber) || prNumber <= 0) {
    throw new Error(`\`${baseArg}\` is not a PR number or one of ${BASE_BRANCHES.join(", ")}`);
  }
  const pr = await pullRequestByNumber(prNumber, cwd);
  if (pr.state !== "OPEN") {
    throw new Error(`PR #${pr.number} is ${pr.state.toLowerCase()}. Only stack on open PRs`);
  }
  if (pr.isCrossRepository) {
    throw new Error(`PR #${pr.number} comes from a fork, so its branch is not in this repo`);
  }
  if (!(await localBranchExists(pr.headRefName, cwd))) {
    throw new Error(`PR #${pr.number}'s branch \`${pr.headRefName}\` is not on this computer. Run \`gt get ${pr.headRefName}\` first`);
  }
  return { parent: pr.headRefName, startPoint: pr.headRefName, label: `#${pr.number} (${pr.headRefName})` };
}

/** Runs `bun install` when the worktree uses bun. Runs it inside the devenv shell when the repo has one, since bun comes from there. */
async function installDependencies(worktreePath: string): Promise<void> {
  if (!existsSync(path.join(worktreePath, "bun.lock"))) return;
  if (existsSync(path.join(worktreePath, "devenv.nix"))) {
    console.log("Running `bun install` in the devenv shell");
    await runLive("devenv", ["shell", "bun", "install"], worktreePath);
  } else {
    console.log("Running `bun install`");
    await runLive("bun", ["install"], worktreePath);
  }
}
