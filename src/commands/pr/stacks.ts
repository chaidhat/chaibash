import type { PullRequest } from "../../github.js";

/** Where a row sits in its stack, drawn in the left margin of `chai pr ls`. */
export type StackMark = "top" | "middle" | "bottom" | "alone";

/**
 * Groups PRs into stacks and orders them for display.
 * A PR is stacked on another when its base branch is that PR's branch, which is how Graphite opens stacked PRs.
 * Within a stack, the PR farthest from the trunk comes first and the one closest to the trunk comes last.
 * Stacks are ordered by their highest PR number, highest first. When a PR has two PRs stacked on it,
 * the branch with the higher PR numbers comes first.
 */
export function orderByStack<T extends { pr: PullRequest }>(items: T[]): { item: T; mark: StackMark }[] {
  const byBranch = new Map(items.map((item) => [item.pr.headRefName, item]));
  const children = new Map<T, T[]>(items.map((item) => [item, []]));
  const roots: T[] = [];
  for (const item of items) {
    const parent = byBranch.get(item.pr.baseRefName);
    if (parent && parent !== item) children.get(parent)?.push(item);
    else roots.push(item);
  }

  const highest = new Map<T, number>();
  const highestNumber = (item: T, seen: Set<T>): number => {
    const known = highest.get(item);
    if (known !== undefined) return known;
    seen.add(item);
    const below = (children.get(item) ?? []).filter((child) => !seen.has(child));
    const value = Math.max(item.pr.number, ...below.map((child) => highestNumber(child, seen)));
    highest.set(item, value);
    return value;
  };
  const byHighestFirst = (a: T, b: T) => highestNumber(b, new Set()) - highestNumber(a, new Set());

  // Lists everything stacked on `item` first, then `item` itself, so the PR closest to the trunk ends up last.
  const visited = new Set<T>();
  const stackFrom = (item: T): T[] => {
    if (visited.has(item)) return [];
    visited.add(item);
    const above = [...(children.get(item) ?? [])].sort(byHighestFirst).flatMap(stackFrom);
    return [...above, item];
  };

  const stacks = [...roots].sort(byHighestFirst).map(stackFrom);
  // Base branches that loop back on each other leave PRs no root reaches. Show each of those as its own row
  // instead of dropping it.
  for (const item of items) if (!visited.has(item)) stacks.push(stackFrom(item));
  stacks.sort((a, b) => Math.max(...b.map((item) => item.pr.number)) - Math.max(...a.map((item) => item.pr.number)));

  return stacks.flatMap((stack) =>
    stack.map((item, index) => ({ item, mark: stackMark(index, stack.length) })),
  );
}

function stackMark(index: number, length: number): StackMark {
  if (length === 1) return "alone";
  if (index === 0) return "top";
  return index === length - 1 ? "bottom" : "middle";
}
