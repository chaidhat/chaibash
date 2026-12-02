import { existsSync } from "node:fs";
import path from "node:path";
import { runLive } from "../exec.js";
import { addWorktree, listWorktrees, localBranchExists, removeWorktreeAndBranch, validBranchName } from "../git.js";
import { pullRequestByNumber } from "../github.js";
import { trackBranch } from "../graphite.js";

/**
 * `chai new pr <pr-number> <name>`: starts a new branch stacked on top of an open PR.
 * Creates `.worktrees/<name>` from the PR's branch, tracks it in Graphite with the PR's branch as its parent,
 * installs bun dependencies when the repo uses bun, and prints the `cd` to get there.
 */
export async function newPr(prNumberArg: string, nameArg: string): Promise<void> {
  const cwd = process.cwd();
  const prNumber = Number(prNumberArg);
  if (!Number.isInteger(prNumber) || prNumber <= 0) {
    throw new Error(`\`${prNumberArg}\` is not a PR number`);
  }

  const [name, worktrees, pr] = await Promise.all([
    validBranchName(nameArg, cwd),
    listWorktrees(cwd),
    pullRequestByNumber(prNumber, cwd),
  ]);
  if (pr.state !== "OPEN") {
    throw new Error(`PR #${pr.number} is ${pr.state.toLowerCase()}. Only stack on open PRs`);
  }
  if (pr.isCrossRepository) {
    throw new Error(`PR #${pr.number} comes from a fork, so its branch is not in this repo`);
  }
  const parent = pr.headRefName;
  if (!(await localBranchExists(parent, cwd))) {
    throw new Error(`PR #${pr.number}'s branch \`${parent}\` is not on this computer. Run \`gt get ${parent}\` first`);
  }

  // git lists the main checkout first, so new worktrees go in its `.worktrees/` folder wherever this is run from.
  const mainPath = worktrees[0]?.path;
  if (!mainPath) throw new Error("git listed no worktrees for this repo");
  const worktreePath = path.join(mainPath, ".worktrees", name);

  console.log(`Creating ${worktreePath} on top of #${pr.number} (${parent})`);
  await addWorktree(worktreePath, name, parent, cwd);
  try {
    await trackBranch(name, parent, worktreePath);
  } catch (error) {
    // Undo the worktree so a retry with the same name works, instead of leaving a branch Graphite does not know about.
    await removeWorktreeAndBranch(worktreePath, name, cwd);
    throw error;
  }

  await installDependencies(worktreePath);
  console.log(`\ncd ${worktreePath}`);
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
