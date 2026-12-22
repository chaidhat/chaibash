---
name: chaibash
description: Use when Chai mentions `chai` or chaibash, asks to list, create, open, diff, close or clean up a repo's PR worktrees (`chai pr ls`, `chai pr new`, `chai pr view`, `chai pr diff`, `chai pr close`, `chai pr clean`), or asks which versions a Minicor job or workflow has or what changed between them (`chai minicor job ls`, `chai minicor workflow ls`, `chai minicor workflow diff`).
---

# chaibash

`chai` is Chai's command-line helper for a repo's worktrees and their Graphite PRs, and for looking at MB2's Minicor workflows. Run `chai pr` from anywhere inside the repo. It needs `git` and an authenticated `gh`. `chai minicor` works from any folder. The source is in `~/code/chaibash`, and `~/code/chaibash/README.md` has the details.

## Commands

- `chai pr ls [-u]`: draws the repo's worktrees and Chai's open PRs as a stack graph, like `gt log short`, with each PR's number, state and title on one line (`#7677 open: <title>`) and its worktree, in gray, on the next, with no blank line between PRs. Worktrees with no PR are listed under one `no PR` heading, one path per line. Worktrees whose folder is gone are marked `(folder gone)`. `-u` shows Graphite links instead of titles.
- `chai pr new <base> <name>`: creates `.worktrees/<name>` with a new branch `<name>`, tracked in Graphite. `<base>` is an open PR number to stack on, or `master`, `main` or `staging`.
- `chai pr view <pr-number> [file]`: prints the full path of `[file]` in the PR's worktree, or the worktree folder when no file is given, and copies it to the clipboard. Creates the worktree first when the branch isn't checked out. `[file]` can be just the end of a path, like `Denials.tsx`, when only one file matches. Only the path goes to stdout, so `cd "$(chai pr view 6901)"` works.
- `chai pr diff <pr-number | worktree-name>`: opens the PR's diff in Neovim with codediff.nvim (`:CodeDiff pr <number>`). A worktree is its path, like `.worktrees/add-json-columns`, or just its folder name, like `add-json-columns`, and opens the PR for the branch checked out there. A worktree with no PR (or a detached HEAD) opens its local changes since it left the trunk instead. It takes over the terminal, so run it in a pane Chai can see, not in a captured shell.
- `chai pr close <pr-number>`: closes the PR, then deletes its worktree with every file in it, uncommitted ones included. Keeps the branch. Refuses before closing anything when run from inside that worktree.
- `chai pr clean`: removes worktrees whose folder is gone, whatever their PR, then worktrees whose PR is merged or closed. It keeps their branches, worktrees with uncommitted changes, and the worktree you are in.
- `chai minicor workflow ls [workflow]`: lists MB2's Minicor workflows with their ids, or one workflow's versions, newest first. `[workflow]` is an id (`2853`), a name, or a part of a name that only one workflow has.
- `chai minicor workflow diff <workflow> <from> [to]`: opens what changed between two versions in codediff.nvim, one file per step. Without `[to]`, compares with the newest version. When captured or piped it prints a plain diff, so it is safe to run in a captured shell. For workflows with numeric ids, a version number is a step version id like `58710`, and stands for every step at its newest version up to it.
- `chai minicor job ls [job]`: lists the Minicor jobs, or the workflows one job runs with the version each is at. `[job]` is an id, a path, or a part of a path that only one job has. A job's own past versions cannot be listed.

`chai minicor` only reads. The first run opens the browser for Chai to sign in to Minicor, so if it waits for approval, tell Chai.
