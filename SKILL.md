---
name: chaibash
description: Use when Chai mentions `chai` or chaibash, or asks to list, create, open, diff or clean up a repo's PR worktrees: `chai pr ls`, `chai pr new`, `chai pr goto`, `chai pr diff`, `chai pr clean`.
---

# chaibash

`chai` is Chai's command-line helper for a repo's worktrees and their Graphite PRs. Run it from anywhere inside the repo. It needs `git` and an authenticated `gh`. The source is in `~/code/chaibash`, and `~/code/chaibash/README.md` has the details.

## Commands

- `chai pr ls [-u]`: draws the repo's worktrees and Chai's open PRs as a stack graph, like `gt log short`, with each PR's number and state, title and worktree on lines of their own. Worktrees whose folder is gone are marked `(folder gone)`. `-u` shows Graphite links instead of titles.
- `chai pr new <base> <name>`: creates `.worktrees/<name>` with a new branch `<name>`, tracked in Graphite. `<base>` is an open PR number to stack on, or `master`, `main` or `staging`.
- `chai pr goto <pr-number> [file]`: prints the full path of `[file]` in the PR's worktree, or the worktree folder when no file is given, and copies it to the clipboard. Creates the worktree first when the branch isn't checked out. `[file]` can be just the end of a path, like `Denials.tsx`, when only one file matches. Only the path goes to stdout, so `cd "$(chai pr goto 6901)"` works.
- `chai pr diff <pr-number> [git-diff-args...]`: shows the PR's changes with `git diff <base>...<head>`, after fetching both commits from origin. Extra arguments go to `git diff` (`-W`, `-U30`, `--stat`, `-- mb2/`). With `GIT_EXTERNAL_DIFF=difft` set, use `DFT_CONTEXT=30` for more context, or `--no-ext-diff` for git's own diff. It opens git's pager, so run it in a pane Chai can see, or set `GIT_PAGER=cat` in a captured shell.
- `chai pr clean`: removes worktrees whose folder is gone, whatever their PR, then worktrees whose PR is merged or closed. It keeps their branches, worktrees with uncommitted changes, and the worktree you are in.
