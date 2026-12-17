import path from "node:path";
import { run, runInteractive } from "../../exec.js";
import { listWorktrees, type Worktree } from "../../git.js";
import { defaultBranch, parsePrNumber, pullRequestByNumber, pullRequestForBranch } from "../../github.js";

/**
 * `chai pr diff <pr-number | worktree>`: opens the PR's diff in leaf (`leaf diff <PR url>`).
 * A worktree with no PR, such as one with a detached HEAD, opens its local changes since it left the trunk instead.
 */
export async function diffPr(target: string): Promise<void> {
  const cwd = process.cwd();
  const prNumber = parsePrNumber(target);
  if (prNumber !== null) {
    await runInteractive("leaf", ["diff", (await pullRequestByNumber(prNumber, cwd)).url], cwd);
    return;
  }
  const worktree = await findWorktree(target, cwd);
  const pr = worktree.branch === null ? null : await pullRequestForBranch(worktree.branch, cwd);
  if (pr !== null) {
    await runInteractive("leaf", ["diff", pr.url], cwd);
    return;
  }
  const forkPoint = await trunkForkPoint(worktree.path);
  await runInteractive("leaf", ["diff", forkPoint], worktree.path);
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

/** Returns the commit where the worktree's HEAD left `origin/<trunk>`, so diffing from it shows only the worktree's own work. */
async function trunkForkPoint(worktreePath: string): Promise<string> {
  const trunk = await defaultBranch(worktreePath);
  return (await run("git", ["merge-base", `origin/${trunk}`, "HEAD"], worktreePath)).trim();
}
