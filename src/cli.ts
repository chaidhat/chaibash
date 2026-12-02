#!/usr/bin/env node
import { Command } from "commander";
import { ls } from "./commands/ls.js";
import { newPr } from "./commands/newPr.js";

const program = new Command()
  .name("chai")
  .description("Chai's personal helper")
  .version("0.1.0");

program
  .command("ls")
  .description("List this repo's worktrees with the Graphite PR for each branch")
  .option("-u, --urls", "show Graphite PR links instead of PR titles", false)
  .action(ls);

program
  .command("new")
  .description("Start new work")
  .command("pr")
  .description("Create a worktree with a new branch, stacked on an open PR or starting from master, main or staging")
  .argument("<base>", "number of the open PR to stack on, or master, main or staging to start a new stack")
  .argument("<name>", "name of the new branch and its .worktrees/ folder")
  .action(newPr);

try {
  await program.parseAsync();
} catch (error) {
  console.error(`chai: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
