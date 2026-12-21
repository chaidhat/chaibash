import path from "node:path";
import { styleText } from "node:util";
import type { Worktree } from "../../git.js";
import { graphiteUrl, myOpenPullRequests, type PullRequest } from "../../github.js";
import { type WorktreePullRequest, worktreePullRequests } from "../../worktreePullRequests.js";
import { buildStacks, drawStackGraph, newestStackFirst, type StackNode } from "./stacks.js";

const NONE = styleText("gray", "none");

interface Row {
  /** Null for an open PR of mine whose branch is not checked out in any worktree, or for a bare branch row. */
  worktree: Worktree | null;
  isCurrent: boolean;
  isTrunk: boolean;
  pr: PullRequest | null;
  /**
   * Set on rows that stand for a branch with no worktree and no PR of mine: the trunk when it is not checked out,
   * or another branch that a stack is based on. Shown so the stack still draws on top of it.
   */
  bareBranch?: string;
}

/**
 * `chai pr ls`: lists every worktree of the current repo with the PR for its branch,
 * plus my open PRs that have no worktree, with `none` where there is no worktree.
 * Draws them as a stack graph like `gt log short`: the trunk at the bottom, each stack going up from it,
 * and `◉` on the worktree you are in. Worktrees with no PR are listed below the graph under one `no PR` heading, one per line.
 * Each row puts its PR number, state and title on one line and its worktree, in gray, on the next, with no blank line between rows.
 */
export async function listPrs(options: { urls: boolean }): Promise<void> {
  const cwd = process.cwd();
  const [{ mainPath, trunk, rows: worktreeRows }, myOpenPrs] = await Promise.all([
    worktreePullRequests(cwd),
    myOpenPullRequests(cwd),
  ]);

  const checkedOutBranches = new Set(worktreeRows.map((row) => row.worktree.branch));
  const prOnlyRows: Row[] = myOpenPrs
    .filter((pr) => !checkedOutBranches.has(pr.headRefName))
    .map((pr) => ({ worktree: null, isCurrent: false, isTrunk: false, pr }));
  const allRows: Row[] = [...worktreeRows, ...prOnlyRows];

  const stacks = buildStacks(allRows.filter((row): row is Row & { pr: PullRequest } => row.pr !== null));
  const trunkRow = allRows.find((row) => row.isTrunk) ?? bareBranchRow(trunk, true);
  const onTrunk: StackNode<Row>[] = [...(stacks.get(trunk) ?? [])];
  for (const [base, bottoms] of stacks) {
    if (base !== trunk) onTrunk.push({ item: bareBranchRow(base, false), children: bottoms });
  }
  const graph = drawStackGraph({ item: trunkRow, children: onTrunk.sort(newestStackFirst) }, (row) =>
    row.isCurrent ? "◉" : "◯",
  );
  const entries = graph.map(({ graph: lines, below, item: row }) => ({
    graph: lines,
    below,
    lines: [
      row.pr ? `#${row.pr.number} ${stateLabel(row.pr)}: ${options.urls ? graphiteUrl(row.pr.url) : row.pr.title}` : baseLabel(row),
      row.worktree ? worktreeLabel(row.worktree, mainPath) : row.bareBranch ? styleText("gray", row.bareBranch) : NONE,
    ],
  }));
  printEntries(entries);

  const noPrRows = worktreeRows.filter((row) => !row.isTrunk && !row.pr);
  if (noPrRows.length > 0) {
    console.log("\nno PR");
    for (const row of noPrRows) console.log(noPrLine(row, mainPath));
  }

  const missing = worktreeRows.filter((row) => row.worktree.prunable).length;
  if (missing > 0) {
    console.error(styleText("yellow", `\n${missing} worktree folder${missing === 1 ? " is" : "s are"} gone. Run \`chai pr clean\` to remove them`));
  }
}

function worktreeLabel(worktree: Worktree, mainPath: string): string {
  const label = displayPath(worktree.path, mainPath);
  return worktree.prunable ? styleText("yellow", `${label} (folder gone)`) : styleText("gray", label);
}

function bareBranchRow(branch: string, isTrunk: boolean): Row {
  return { worktree: null, isCurrent: false, isTrunk, pr: null, bareBranch: branch };
}

/** Shows worktrees relative to the main checkout, so `.worktrees/foo` instead of a long absolute path. */
export function displayPath(worktreePath: string, mainPath: string): string {
  if (worktreePath === mainPath) return path.basename(mainPath);
  const relative = path.relative(mainPath, worktreePath);
  return relative.startsWith("..") ? worktreePath : relative;
}

/** Labels a graph row with no PR: the trunk, or a branch a stack is based on. */
function baseLabel(row: Row): string {
  return styleText("gray", row.isTrunk ? "trunk" : "base");
}

/** One line for a worktree with no PR: its path, `◉` when you are in it, and the commit when no branch is checked out. */
function noPrLine(row: WorktreePullRequest, mainPath: string): string {
  const { worktree } = row;
  const detached = worktree.branch ? "" : styleText("gray", ` (detached ${worktree.head?.slice(0, 7) ?? ""})`);
  return `${row.isCurrent ? "◉ " : ""}${worktreeLabel(worktree, mainPath)}${detached}`;
}

export function stateLabel(pr: PullRequest): string {
  if (pr.state === "OPEN") return pr.isDraft ? styleText("gray", "draft") : styleText("green", "open");
  if (pr.state === "MERGED") return styleText("magenta", "merged");
  return styleText("red", "closed");
}

/**
 * Prints each entry's lines beside its graph row, with no blank line between entries.
 * Text starts right after the entry's own graph, like `gt log`, so a wide fork elsewhere does not push it right.
 */
function printEntries(entries: { graph: string; below: string; lines: string[] }[]): void {
  for (const entry of entries) {
    const below = entry.below.padEnd(entry.graph.length);
    entry.lines.forEach((line, j) => {
      const gutter = j === 0 ? entry.graph : below;
      console.log(gutter ? `${gutter}  ${line}` : line);
    });
  }
}
