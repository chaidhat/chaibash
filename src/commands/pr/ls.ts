import path from "node:path";
import { stripVTControlCharacters, styleText } from "node:util";
import type { Worktree } from "../../git.js";
import { graphiteUrl, myOpenPullRequests, type PullRequest } from "../../github.js";
import { worktreePullRequests } from "../../worktreePullRequests.js";
import { orderByStack, type StackMark } from "./stacks.js";

const NONE = styleText("gray", "none");

interface Row {
  /** Null for an open PR of mine whose branch is not checked out in any worktree. */
  worktree: Worktree | null;
  isCurrent: boolean;
  isTrunk: boolean;
  pr: PullRequest | null;
}

const STACK_MARKS: Record<StackMark, string> = { top: "┌", middle: "│", bottom: "└", alone: " " };

/**
 * `chai pr ls`: lists every worktree of the current repo with the PR for its branch,
 * plus my open PRs that have no worktree, with `none` where there is no worktree.
 * The trunk comes first, then PRs grouped into their Graphite stacks, then worktrees with no PR.
 */
export async function listPrs(options: { urls: boolean }): Promise<void> {
  const cwd = process.cwd();
  const [{ mainPath, rows: worktreeRows }, myOpenPrs] = await Promise.all([worktreePullRequests(cwd), myOpenPullRequests(cwd)]);

  const checkedOutBranches = new Set(worktreeRows.map((row) => row.worktree.branch));
  const prOnlyRows: Row[] = myOpenPrs
    .filter((pr) => !checkedOutBranches.has(pr.headRefName))
    .map((pr) => ({ worktree: null, isCurrent: false, isTrunk: false, pr }));

  const allRows: Row[] = [...worktreeRows, ...prOnlyRows];
  const prRows = allRows.filter((row): row is Row & { pr: PullRequest } => row.pr !== null);
  const ordered = [
    ...allRows.filter((row) => row.isTrunk).map((row) => ({ row, mark: STACK_MARKS.alone })),
    ...orderByStack(prRows).map(({ item, mark }) => ({ row: item as Row, mark: STACK_MARKS[mark] })),
    ...allRows.filter((row) => !row.isTrunk && !row.pr).map((row) => ({ row, mark: STACK_MARKS.alone })),
  ];

  const table = ordered.map(({ row, mark }) => [
    `${row.isCurrent ? "*" : " "} ${mark}`,
    row.worktree ? displayPath(row.worktree.path, mainPath) : NONE,
    row.pr ? `#${row.pr.number}` : "",
    row.pr ? stateLabel(row.pr) : noPrLabel(row),
    row.pr ? (options.urls ? graphiteUrl(row.pr.url) : row.pr.title) : "",
  ]);
  printTable(table);
}

/** Shows worktrees relative to the main checkout, so `.worktrees/foo` instead of a long absolute path. */
export function displayPath(worktreePath: string, mainPath: string): string {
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

export function stateLabel(pr: PullRequest): string {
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
