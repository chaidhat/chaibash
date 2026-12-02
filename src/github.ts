import { run } from "./exec.js";

export type PullRequestState = "OPEN" | "CLOSED" | "MERGED";

export interface PullRequest {
  number: number;
  title: string;
  state: PullRequestState;
  isDraft: boolean;
  url: string;
  createdAt: string;
}

/**
 * Finds the pull request whose head is `branch`, using the GitHub CLI.
 * Graphite PRs are GitHub PRs, so this matches what `gt` shows.
 * When a branch has several PRs (for example a closed one and a reopened one), the open one wins, then the newest.
 */
export async function pullRequestForBranch(branch: string, cwd: string): Promise<PullRequest | null> {
  const output = await run(
    "gh",
    ["pr", "list", "--head", branch, "--state", "all", "--json", "number,title,state,isDraft,url,createdAt"],
    cwd,
  );
  const prs = JSON.parse(output) as PullRequest[];
  prs.sort((a, b) => Number(b.state === "OPEN") - Number(a.state === "OPEN") || b.createdAt.localeCompare(a.createdAt));
  return prs[0] ?? null;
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
