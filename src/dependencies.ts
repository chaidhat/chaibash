import { existsSync } from "node:fs";
import path from "node:path";
import { runLive } from "./exec.js";

/** Runs `bun install` when the worktree uses bun. Runs it inside the devenv shell when the repo has one, since bun comes from there. */
export async function installDependencies(worktreePath: string): Promise<void> {
  if (!existsSync(path.join(worktreePath, "bun.lock"))) return;
  if (existsSync(path.join(worktreePath, "devenv.nix"))) {
    console.error("Running `bun install` in the devenv shell");
    await runLive("devenv", ["shell", "bun", "install"], worktreePath);
  } else {
    console.error("Running `bun install`");
    await runLive("bun", ["install"], worktreePath);
  }
}
