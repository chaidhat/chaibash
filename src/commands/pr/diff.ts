import path from "node:path";
import { openCodeDiff } from "../../codediff.js";
import { listWorktrees, type Worktree } from "../../git.js";
import { defaultBranch, parsePrNumber, pullRequestForBranch } from "../../github.js";

/**
 * `chai pr diff <pr-number | worktree>`: opens the PR's diff in codediff.nvim (`:CodeDiff pr <number>`).
 * A worktree with no PR, such as one with a detached HEAD, opens its local changes since it left the trunk instead.
 */
export async function diffPr(target: string): Promise<void> {
  const cwd = process.cwd();
  const prNumber = parsePrNumber(target);
  if (prNumber !== null) {
    await openCodeDiff(`pr ${prNumber}`, cwd);
    return;
  }
  const worktree = await findWorktree(target, cwd);
  const pr = worktree.branch === null ? null : await pullRequestForBranch(worktree.branch, cwd);
  if (pr !== null) {
    await openCodeDiff(`pr ${pr.number}`, worktree.path);
    return;
  }
  await openCodeDiff(`origin/${await defaultBranch(worktree.path)}...`, worktree.path);
}

/** Finds the worktree at `name`, given as its path or just its folder name. */
async function findWorktree(name: string, cwd: string): Promise<Worktree> {
  const fullPath = path.resolve(cwd, name);
  const matches = (await listWorktrees(cwd)).filter(
    (worktree) => worktree.path === fullPath || path.basename(worktree.path) === name,
  );
  const [worktree, ...others] = matches;
  if (!worktree) throw new Error(`no PR number or worktree named \`${name}\``);
  if (others.length > 0) {
    throw new Error(`several worktrees are named \`${name}\`:\n${matches.map((w) => w.path).join("\n")}`);
  }
  return worktree;
}
