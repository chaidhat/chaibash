import path from "node:path";
import { stripVTControlCharacters, styleText } from "node:util";
import { listWorktrees, repoTopLevel, type Worktree } from "../git.js";
import { defaultBranch, graphiteUrl, myOpenPullRequests, pullRequestForBranch, type PullRequest } from "../github.js";

const NONE = styleText("gray", "none");

interface Row {
  /** Null for an open PR of mine whose branch is not checked out in any worktree. */
  worktree: Worktree | null;
  isCurrent: boolean;
  isTrunk: boolean;
  pr: PullRequest | null;
}

/**
 * `chai ls`: lists every worktree of the current repo with the PR for its branch,
 * then my open PRs that have no worktree, with `none` where there is no worktree.
 */
export async function ls(options: { urls: boolean }): Promise<void> {
  const cwd = process.cwd();
  const current = await repoTopLevel(cwd);
  const [worktrees, trunk, myOpenPrs] = await Promise.all([listWorktrees(cwd), defaultBranch(cwd), myOpenPullRequests(cwd)]);
  const mainPath = worktrees[0]?.path ?? current;

  // The trunk never has its own PR, so skip the lookup. Otherwise an ancient PR opened from `master` would show up.
  const worktreeRows: Row[] = await Promise.all(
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

  const checkedOutBranches = new Set(worktrees.map((worktree) => worktree.branch));
  const prOnlyRows: Row[] = myOpenPrs
    .filter((pr) => !checkedOutBranches.has(pr.headRefName))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((pr) => ({ worktree: null, isCurrent: false, isTrunk: false, pr }));

  const table = [...worktreeRows, ...prOnlyRows].map((row) => [
    row.isCurrent ? "*" : " ",
    row.worktree ? displayPath(row.worktree.path, mainPath) : NONE,
    row.pr ? `#${row.pr.number}` : "",
    row.pr ? stateLabel(row.pr) : noPrLabel(row),
    row.pr ? (options.urls ? graphiteUrl(row.pr.url) : row.pr.title) : "",
  ]);
  printTable(table);
}

/** Shows worktrees relative to the main checkout, so `.worktrees/foo` instead of a long absolute path. */
function displayPath(worktreePath: string, mainPath: string): string {
  if (worktreePath === mainPath) return path.basename(mainPath);
  const relative = path.relative(mainPath, worktreePath);
  return relative.startsWith("..") ? worktreePath : relative;
}

/** Says why a worktree has no PR: it is the trunk, it has no branch checked out, or the branch was never opened as a PR. */
function noPrLabel(row: Row): string {
  if (row.isTrunk) return styleText("gray", "trunk");
  if (row.worktree && !row.worktree.branch) return styleText("gray", `detached ${row.worktree.head?.slice(0, 7) ?? ""}`.trimEnd());
  return "no PR";
}

function stateLabel(pr: PullRequest): string {
  if (pr.state === "OPEN") return pr.isDraft ? styleText("gray", "draft") : styleText("green", "open");
  if (pr.state === "MERGED") return styleText("magenta", "merged");
  return styleText("red", "closed");
}

/** Prints columns padded to the widest cell. Uses visible width so color codes do not break alignment. */
function printTable(rows: string[][]): void {
  const width = (cell: string) => stripVTControlCharacters(cell).length;
  const columnCount = Math.max(0, ...rows.map((row) => row.length));
  const widths = Array.from({ length: columnCount }, (_, i) => Math.max(...rows.map((row) => width(row[i] ?? ""))));
  for (const row of rows) {
    const line = row.map((cell, i) => (i === row.length - 1 ? cell : cell + " ".repeat((widths[i] ?? 0) - width(cell))));
    console.log(line.join("  ").trimEnd());
  }
}
