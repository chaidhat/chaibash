import { runInteractive } from "../../exec.js";
import { fetchCommits } from "../../git.js";
import { parsePrNumber, pullRequestByNumber } from "../../github.js";

/**
 * `chai pr diff <pr-number> [git-diff-args...]`: shows the PR's changes with `git diff <base>...<head>`, like GitHub's Files tab.
 * Extra arguments go to `git diff`, so `-W` or `-U30` shows the lines between hunks and `-- mb2/` limits it to a folder.
 */
export async function diffPr(prNumberArg: string, gitDiffArgs: string[]): Promise<void> {
  const cwd = process.cwd();
  const prNumber = parsePrNumber(prNumberArg);
  if (prNumber === null) throw new Error(`\`${prNumberArg}\` is not a PR number`);
  const pr = await pullRequestByNumber(prNumber, cwd);
  await fetchCommits([pr.baseRefOid, pr.headRefOid], cwd);
  await runInteractive("git", ["diff", `${pr.baseRefOid}...${pr.headRefOid}`, ...gitDiffArgs], cwd);
}
