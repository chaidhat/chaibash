#!/usr/bin/env node
import { Command } from "commander";
import { cleanPrs } from "./commands/pr/clean.js";
import { diffPr } from "./commands/pr/diff.js";
import { gotoPr } from "./commands/pr/goto.js";
import { listPrs } from "./commands/pr/ls.js";
import { newPr } from "./commands/pr/new.js";

const program = new Command()
  .name("chai")
  .description("Chai's personal helper")
  .version("0.1.0");

const pr = program.command("pr").description("Work with this repo's worktrees and their Graphite PRs");

pr.command("ls")
  .description("List this repo's worktrees with the Graphite PR for each branch, then my open PRs with no worktree")
  .option("-u, --urls", "show Graphite PR links instead of PR titles", false)
  .action(listPrs);

pr.command("new")
  .description("Create a worktree with a new branch, stacked on an open PR or starting from master, main or staging")
  .argument("<base>", "number of the open PR to stack on, or master, main or staging to start a new stack")
  .argument("<name>", "name of the new branch and its .worktrees/ folder")
  .action(newPr);

pr.command("goto")
  .description("Print where a PR's worktree is, or the full path of a file in it, creating the worktree first if needed")
  .argument("<pr-number>", "the PR whose worktree to look in")
  .argument("[file]", "path from the repo's top folder, or just its end when that is unique, like Denials.tsx")
  .action(gotoPr);

pr.command("diff")
  .description("Show a PR's changes with git diff")
  .argument("<pr-number>", "the PR to show")
  .argument("[git-diff-args...]", "passed to git diff, like -W, -U30 or -- mb2/")
  .allowUnknownOption()
  .action(diffPr);

pr.command("clean")
  .description("Remove worktrees whose PR is merged or closed, keeping their branches")
  .action(cleanPrs);

try {
  await program.parseAsync();
} catch (error) {
  console.error(`chai: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
