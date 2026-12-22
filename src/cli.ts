#!/usr/bin/env node
import { Command } from "commander";
import { listMinicorJobs } from "./commands/minicor/job/ls.js";
import { diffMinicorWorkflow } from "./commands/minicor/workflow/diff.js";
import { listMinicorWorkflows } from "./commands/minicor/workflow/ls.js";
import { cleanPrs } from "./commands/pr/clean.js";
import { closePr } from "./commands/pr/close.js";
import { diffPr } from "./commands/pr/diff.js";
import { viewPr } from "./commands/pr/view.js";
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

pr.command("view")
  .description("Print where a PR's worktree is, or the full path of a file in it, creating the worktree first if needed")
  .argument("<pr-number>", "the PR whose worktree to look in")
  .argument("[file]", "path from the repo's top folder, or just its end when that is unique, like Denials.tsx")
  .action(viewPr);

pr.command("diff")
  .description("Open a PR's diff in codediff.nvim")
  .argument("<pr-or-worktree>", "the PR's number, or the folder name of the worktree its branch is checked out in")
  .action(diffPr);

pr.command("close")
  .description("Close a PR and delete its worktree, uncommitted files included, keeping its branch")
  .argument("<pr-number>", "the PR to close")
  .action(closePr);

pr.command("clean")
  .description("Remove worktrees whose PR is merged or closed, keeping their branches")
  .action(cleanPrs);

const minicor = program.command("minicor").description("Look at MB2's Minicor jobs and workflows, without changing them");

minicor
  .command("job")
  .description("Work with Minicor jobs")
  .command("ls")
  .description("List the jobs, or the workflows one job runs with the version each is at")
  .argument("[job]", "the job's id or path, or any part of its path that only one job has")
  .action(listMinicorJobs);

const workflow = minicor.command("workflow").description("Work with Minicor workflows");
const workflowHelp = "the workflow's id or name, or any part of its name that only one workflow has";

workflow
  .command("ls")
  .description("List the workflows, or one workflow's versions with the newest first")
  .argument("[workflow]", workflowHelp)
  .action(listMinicorWorkflows);

workflow
  .command("diff")
  .description("Open what changed between two versions of a workflow in codediff.nvim")
  .argument("<workflow>", workflowHelp)
  .argument("<from>", "the version to compare from, as listed by `chai minicor workflow ls <workflow>`")
  .argument("[to]", "the version to compare to, or the newest one when left out")
  .action(diffMinicorWorkflow);

try {
  await program.parseAsync();
} catch (error) {
  console.error(`chai: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
