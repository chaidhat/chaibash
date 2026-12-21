---
name: chaibash
description: Use when Chai mentions `chai` or chaibash, or asks to list, create, open, diff, close or clean up a repo's PR worktrees: `chai pr ls`, `chai pr new`, `chai pr view`, `chai pr diff`, `chai pr close`, `chai pr clean`.
---

# chaibash

`chai` is Chai's command-line helper for a repo's worktrees and their Graphite PRs. Run it from anywhere inside the repo. It needs `git` and an authenticated `gh`. The source is in `~/code/chaibash`, and `~/code/chaibash/README.md` has the details.

## Commands

- `chai pr ls [-u]`: draws the repo's worktrees and Chai's open PRs as a stack graph, like `gt log short`, with each PR's number, state and title on one line (`#7677 open: <title>`) and its worktree, in gray, on the next, with no blank line between PRs. Worktrees with no PR are listed under one `no PR` heading, one path per line. Worktrees whose folder is gone are marked `(folder gone)`. `-u` shows Graphite links instead of titles.
- `chai pr new <base> <name>`: creates `.worktrees/<name>` with a new branch `<name>`, tracked in Graphite. `<base>` is an open PR number to stack on, or `master`, `main` or `staging`.
- `chai pr view <pr-number> [file]`: prints the full path of `[file]` in the PR's worktree, or the worktree folder when no file is given, and copies it to the clipboard. Creates the worktree first when the branch isn't checked out. `[file]` can be just the end of a path, like `Denials.tsx`, when only one file matches. Only the path goes to stdout, so `cd "$(chai pr view 6901)"` works.
- `chai pr diff <pr-number | worktree-name>`: opens the PR's diff in leaf (`leaf diff <PR url>`). A worktree is its path, like `.worktrees/add-json-columns`, or just its folder name, like `add-json-columns`, and opens the PR for the branch checked out there. A worktree with no PR (or a detached HEAD) opens its local changes since it left the trunk instead. It takes over the terminal, so run it in a pane Chai can see, not in a captured shell.
- `chai pr close <pr-number>`: closes the PR, then deletes its worktree with every file in it, uncommitted ones included. Keeps the branch. Refuses before closing anything when run from inside that worktree.
- `chai pr clean`: removes worktrees whose folder is gone, whatever their PR, then worktrees whose PR is merged or closed. It keeps their branches, worktrees with uncommitted changes, and the worktree you are in.
