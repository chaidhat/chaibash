import path from "node:path";
import { runInteractive } from "../../exec.js";
import { listWorktrees } from "../../git.js";
import { parsePrNumber, pullRequestByNumber, pullRequestForBranch } from "../../github.js";

/** `chai pr diff <pr-number | worktree-name>`: opens the PR's diff in leaf (`leaf diff <PR url>`). */
export async function diffPr(target: string): Promise<void> {
  const cwd = process.cwd();
  const prNumber = parsePrNumber(target);
  const url = prNumber === null ? await worktreePrUrl(target, cwd) : (await pullRequestByNumber(prNumber, cwd)).url;
  await runInteractive("leaf", ["diff", url], cwd);
}

/** Finds the PR for the branch checked out in the worktree at the folder `name`, given as its path or just its folder name. */
async function worktreePrUrl(name: string, cwd: string): Promise<string> {
  const fullPath = path.resolve(cwd, name);
  const matches = (await listWorktrees(cwd)).filter(
    (worktree) => worktree.path === fullPath || path.basename(worktree.path) === name,
  );
  const [worktree, ...others] = matches;
  if (!worktree) throw new Error(`no PR number or worktree named \`${name}\``);
  if (others.length > 0) {
    throw new Error(`several worktrees are named \`${name}\`:\n${matches.map((w) => w.path).join("\n")}`);
  }
  if (worktree.branch === null) throw new Error(`worktree ${worktree.path} has no branch checked out`);
  const pr = await pullRequestForBranch(worktree.branch, cwd);
  if (pr === null) throw new Error(`branch \`${worktree.branch}\` in ${worktree.path} has no PR`);
  return pr.url;
}
