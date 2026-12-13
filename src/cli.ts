#!/usr/bin/env node
import { Command } from "commander";
import { cleanPrs } from "./commands/pr/clean.js";
import { listPrs } from "./commands/pr/ls.js";
import { newPr } from "./commands/pr/new.js";
import { viewPr } from "./commands/pr/view.js";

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

pr.command("view")
  .description("Open a PR's diff in leaf, or print the full path of a file in its worktree, creating the worktree first if needed")
  .argument("<pr-number>", "the PR to open or look in")
  .argument("[file]", "path from the repo's top folder, or just its end when that is unique, like Denials.tsx")
  .action(viewPr);

pr.command("clean")
  .description("Remove worktrees whose PR is merged or closed, keeping their branches")
  .action(cleanPrs);

try {
  await program.parseAsync();
} catch (error) {
  console.error(`chai: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
