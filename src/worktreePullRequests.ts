import { listWorktrees, repoTopLevel, type Worktree } from "./git.js";
import { defaultBranch, pullRequestForBranch, type PullRequest } from "./github.js";

/** One worktree of the repo with the PR for its branch. */
export interface WorktreePullRequest {
  worktree: Worktree;
  /** True for the worktree that contains the folder `chai` was run from. */
  isCurrent: boolean;
  /** True when the worktree has the repo's default branch (for example `master`) checked out. */
  isTrunk: boolean;
  pr: PullRequest | null;
}

/** Lists every worktree of the repo that contains `cwd`, with the PR for each worktree's branch. */
export async function worktreePullRequests(
  cwd: string,
): Promise<{ mainPath: string; trunk: string; rows: WorktreePullRequest[] }> {
  const current = await repoTopLevel(cwd);
  const [worktrees, trunk] = await Promise.all([listWorktrees(cwd), defaultBranch(cwd)]);
  // git lists the main checkout first.
  const mainPath = worktrees[0]?.path ?? current;

  // The trunk never has its own PR, so skip the lookup. Otherwise an ancient PR opened from `master` would show up.
  const rows = await Promise.all(
    worktrees.map(async (worktree) => {
      const isTrunk = worktree.branch === trunk;
      return {
        worktree,
        isCurrent: worktree.path === current,
        isTrunk,
        pr: worktree.branch && !isTrunk ? await pullRequestForBranch(worktree.branch, cwd) : null,
      };
    }),
  );
  return { mainPath, trunk, rows };
}
