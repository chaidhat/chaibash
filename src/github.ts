import { run } from "./exec.js";

export type PullRequestState = "OPEN" | "CLOSED" | "MERGED";

export interface PullRequest {
  number: number;
  title: string;
  state: PullRequestState;
  isDraft: boolean;
  url: string;
  createdAt: string;
  /** The branch the PR was opened from. */
  headRefName: string;
  /** The branch the PR merges into. For a Graphite stack, that is the PR below it, or the trunk for the bottom PR. */
  baseRefName: string;
}

const PR_FIELDS = "number,title,state,isDraft,url,createdAt,headRefName,baseRefName";

/**
 * Finds the pull request whose head is `branch`, using the GitHub CLI.
 * Graphite PRs are GitHub PRs, so this matches what `gt` shows.
 * When a branch has several PRs (for example a closed one and a reopened one), the open one wins, then the newest.
 */
export async function pullRequestForBranch(branch: string, cwd: string): Promise<PullRequest | null> {
  const output = await run(
    "gh",
    ["pr", "list", "--head", branch, "--state", "all", "--json", PR_FIELDS],
    cwd,
  );
  const prs = JSON.parse(output) as PullRequest[];
  prs.sort((a, b) => Number(b.state === "OPEN") - Number(a.state === "OPEN") || b.createdAt.localeCompare(a.createdAt));
  return prs[0] ?? null;
}

/**
 * Lists every open pull request the signed-in GitHub user authored in this repo.
 * `gh pr list` returns 30 by default, so the limit is raised to make sure none are cut off.
 */
export async function myOpenPullRequests(cwd: string): Promise<PullRequest[]> {
  const output = await run(
    "gh",
    ["pr", "list", "--author", "@me", "--state", "open", "--limit", "1000", "--json", PR_FIELDS],
    cwd,
  );
  return JSON.parse(output) as PullRequest[];
}

/** A pull request looked up by number, with where its branch lives. */
export interface NumberedPullRequest extends PullRequest {
  /** True when the PR comes from a fork, so its branch is not in this repo. */
  isCrossRepository: boolean;
}

/** Turns a command-line argument like `6901` into a PR number, or null when it is not one. */
export function parsePrNumber(arg: string): number | null {
  if (!/^[1-9][0-9]*$/.test(arg)) return null;
  return Number(arg);
}

/** Looks up one pull request in this repo by its number. */
export async function pullRequestByNumber(number: number, cwd: string): Promise<NumberedPullRequest> {
  const output = await run(
    "gh",
    ["pr", "view", String(number), "--json", `${PR_FIELDS},isCrossRepository`],
    cwd,
  );
  return JSON.parse(output) as NumberedPullRequest;
}

/** Closes an open pull request without merging it. Its branch stays on GitHub. */
export async function closePullRequest(number: number, cwd: string): Promise<void> {
  await run("gh", ["pr", "close", String(number)], cwd);
}

/** Returns the repo's default branch on GitHub (for example `master`), which is Graphite's trunk. */
export async function defaultBranch(cwd: string): Promise<string> {
  return (await run("gh", ["repo", "view", "--json", "defaultBranchRef", "--jq", ".defaultBranchRef.name"], cwd)).trim();
}

/** Turns a GitHub PR URL into the matching Graphite PR URL. */
export function graphiteUrl(githubUrl: string): string {
  const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/.exec(githubUrl);
  if (!match) return githubUrl;
  const [, owner, repo, number] = match;
  return `https://app.graphite.com/github/pr/${owner}/${repo}/${number}`;
}
