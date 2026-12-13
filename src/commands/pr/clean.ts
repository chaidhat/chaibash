import { hasLocalChanges, listWorktrees, mainWorktreePath, pruneWorktrees, removeWorktree } from "../../git.js";
import { worktreePullRequests } from "../../worktreePullRequests.js";
import { displayPath, stateLabel } from "./ls.js";

/**
 * `chai pr clean`: removes every worktree whose folder is gone, whatever its PR, then every worktree whose PR is merged or closed.
 * Branches are kept, so commits that never made it into a closed PR are not lost. `gt sync` deletes merged branches.
 * Worktrees with uncommitted changes are kept, because `git worktree remove` refuses them without `--force`.
 */
export async function cleanPrs(): Promise<void> {
  const cwd = process.cwd();
  await pruneMissingWorktrees(cwd);
  const { mainPath, rows } = await worktreePullRequests(cwd);
  const finished = rows.filter((row) => row.pr && row.pr.state !== "OPEN" && row.worktree.path !== mainPath);
  if (finished.length === 0) {
    console.log("No worktrees with merged or closed PRs");
    return;
  }

  let removed = 0;
  let kept = 0;
  // One at a time, since git locks the repo's worktree list while it changes it.
  for (const row of finished) {
    const label = `${displayPath(row.worktree.path, mainPath)}  #${row.pr?.number}  ${row.pr ? stateLabel(row.pr) : ""}`;
    if (row.isCurrent) {
      console.log(`Kept ${label}: you are in it. Run this from another worktree to remove it`);
      kept++;
      continue;
    }
    try {
      if (await hasLocalChanges(row.worktree.path)) {
        console.log(`Kept ${label}: it has uncommitted changes or untracked files`);
        kept++;
        continue;
      }
      await removeWorktree(row.worktree.path, cwd);
      console.log(`Removed ${label}`);
      removed++;
    } catch (error) {
      console.log(`Kept ${label}: ${error instanceof Error ? error.message : String(error)}`);
      kept++;
    }
  }

  if (removed > 0) console.log("\nBranches were kept. Run `gt sync` to delete merged ones");
  // Fail so scripts notice, but only after trying every worktree.
  if (kept > 0) process.exitCode = 1;
}

/** Removes git's record of worktrees whose folders were deleted by hand, and lists them. */
async function pruneMissingWorktrees(cwd: string): Promise<void> {
  const worktrees = await listWorktrees(cwd);
  const missing = worktrees.filter((worktree) => worktree.prunable);
  if (missing.length === 0) return;
  await pruneWorktrees(cwd);
  const mainPath = mainWorktreePath(worktrees);
  for (const worktree of missing) console.log(`Removed ${displayPath(worktree.path, mainPath)}: its folder is gone`);
}
