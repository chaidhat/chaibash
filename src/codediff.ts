import { runInteractive } from "./exec.js";

/** Opens `:CodeDiff <args>` (codediff.nvim) in Neovim, which exits when the diff is closed with `q`. */
export async function openCodeDiff(args: string, cwd: string): Promise<void> {
  await runInteractive("nvim", [`+CodeDiff --exit-on-close ${args}`], cwd);
}
