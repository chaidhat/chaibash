import type { PullRequest } from "../../github.js";

/** One row of the stack graph, with the rows stacked directly on top of it. */
export interface StackNode<T> {
  item: T;
  children: StackNode<T>[];
}

/**
 * Groups PRs into Graphite stacks. A PR is stacked on another when its base branch is that PR's branch,
 * which is how Graphite opens stacked PRs.
 * Returns the bottom PRs of each stack, keyed by the branch they are based on (usually the trunk).
 */
export function buildStacks<T extends { pr: PullRequest }>(items: T[]): Map<string, StackNode<T>[]> {
  const byBranch = new Map(items.map((item) => [item.pr.headRefName, item]));
  const childrenOf = new Map<T, T[]>(items.map((item) => [item, []]));
  const bottoms: T[] = [];
  for (const item of items) {
    const parent = byBranch.get(item.pr.baseRefName);
    if (parent && parent !== item) childrenOf.get(parent)?.push(item);
    else bottoms.push(item);
  }

  const visited = new Set<T>();
  const toNode = (item: T): StackNode<T> => {
    visited.add(item);
    const children = (childrenOf.get(item) ?? []).filter((child) => !visited.has(child)).map(toNode);
    return { item, children: children.sort(newestStackFirst) };
  };

  const stacks = new Map<string, StackNode<T>[]>();
  const addStack = (item: T) => {
    const list = stacks.get(item.pr.baseRefName) ?? [];
    list.push(toNode(item));
    stacks.set(item.pr.baseRefName, list);
  };
  bottoms.forEach(addStack);
  // Base branches that loop back on each other leave PRs no stack reaches. Show them as their own stack instead of dropping them.
  for (const item of items) if (!visited.has(item)) addStack(item);
  for (const list of stacks.values()) list.sort(newestStackFirst);
  return stacks;
}

/** Orders stacks by the highest PR number anywhere in them, highest first. */
export function newestStackFirst<T extends { pr: PullRequest | null }>(a: StackNode<T>, b: StackNode<T>): number {
  return highestPrNumber(b) - highestPrNumber(a);
}

function highestPrNumber<T extends { pr: PullRequest | null }>(node: StackNode<T>): number {
  return Math.max(node.item.pr?.number ?? 0, ...node.children.map(highestPrNumber));
}

/**
 * Draws a stack tree the way `gt log short` does, returning rows from top to bottom:
 *
 *     ◯      top of the first stack
 *     │ ◯    a second branch stacked on the row below
 *     ◯─┘    the PR both are stacked on
 *     ◉      the trunk, at the bottom
 *
 * The first child stays in its parent's column, and each further child moves one column right.
 * Children are drawn one after another, with `│` carrying earlier columns down to the parent.
 * `below` is the graph for extra lines printed under a row, carrying every column still open down to the next row.
 */
export function drawStackGraph<T>(
  node: StackNode<T>,
  marker: (item: T) => string,
  hasParent = false,
): { graph: string; below: string; item: T }[] {
  const rows = node.children.flatMap((child, column) =>
    drawStackGraph(child, marker, true).map((row) => ({
      graph: "│ ".repeat(column) + row.graph,
      below: "│ ".repeat(column) + row.below,
      item: row.item,
    })),
  );
  const joins = node.children.slice(1).map((_, i) => (i === node.children.length - 2 ? "─┘" : "─┴"));
  rows.push({ graph: marker(node.item) + joins.join(""), below: hasParent ? "│" : "", item: node.item });
  return rows;
}
