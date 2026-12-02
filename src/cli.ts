#!/usr/bin/env node
import { Command } from "commander";
import { ls } from "./commands/ls.js";

const program = new Command()
  .name("chai")
  .description("Chai's personal helper")
  .version("0.1.0");

program
  .command("ls")
  .description("List this repo's worktrees with the Graphite PR for each branch")
  .option("-u, --urls", "show Graphite PR links instead of PR titles", false)
  .action(ls);

try {
  await program.parseAsync();
} catch (error) {
  console.error(`chai: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
