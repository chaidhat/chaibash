import { runInteractive } from "../../exec.js";
import { parsePrNumber, pullRequestByNumber } from "../../github.js";

/** `chai pr diff <pr-number>`: opens the PR's diff in leaf (`leaf diff <PR url>`). */
export async function diffPr(prNumberArg: string): Promise<void> {
  const cwd = process.cwd();
  const prNumber = parsePrNumber(prNumberArg);
  if (prNumber === null) throw new Error(`\`${prNumberArg}\` is not a PR number`);
  const pr = await pullRequestByNumber(prNumber, cwd);
  await runInteractive("leaf", ["diff", pr.url], cwd);
}
