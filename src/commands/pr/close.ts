import { discardWorktree, listWorktrees, mainWorktreePath, pruneWorktrees, repoTopLevel } from "../../git.js";
import { closePullRequest, parsePrNumber, pullRequestByNumber } from "../../github.js";
import { displayPath } from "./ls.js";

/**
 * `chai pr close <pr-number>`: closes the PR, then deletes the worktree its branch is checked out in, uncommitted files included.
 * The branch is kept, like `chai pr clean`. Refuses before closing anything when you are inside that worktree.
 */
export async function closePr(prNumberArg: string): Promise<void> {
  const cwd = process.cwd();
  const prNumber = parsePrNumber(prNumberArg);
  if (prNumber === null) throw new Error(`\`${prNumberArg}\` is not a PR number`);

  const [pr, worktrees, currentPath] = await Promise.all([
    pullRequestByNumber(prNumber, cwd),
    listWorktrees(cwd),
    repoTopLevel(cwd),
  ]);
  const mainPath = mainWorktreePath(worktrees);
  const worktree = pr.isCrossRepository ? undefined : worktrees.find((candidate) => candidate.branch === pr.headRefName);
  if (worktree?.path === mainPath) {
    throw new Error(`PR #${pr.number}'s branch is checked out in the main checkout, which is never deleted. Switch it to another branch first`);
  }
  if (worktree?.path === currentPath) {
    throw new Error(`you are in PR #${pr.number}'s worktree. Run this from another worktree`);
  }

  if (pr.state === "OPEN") {
    await closePullRequest(pr.number, cwd);
    console.log(`Closed #${pr.number}`);
  } else {
    console.log(`#${pr.number} is already ${pr.state.toLowerCase()}`);
  }

  if (!worktree) {
    console.log(`No worktree has \`${pr.headRefName}\` checked out`);
    return;
  }
  if (worktree.prunable) await pruneWorktrees(cwd);
  else await discardWorktree(worktree.path, cwd);
  console.log(`Deleted ${displayPath(worktree.path, mainPath)}. Branch \`${pr.headRefName}\` was kept`);
}
