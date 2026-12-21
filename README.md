# chaibash

Chai's personal command-line helper. The command is `chai`.

## Install

```sh
npm install      # also builds dist/ through the prepare script
npm link         # puts `chai` on PATH, pointing at this folder
```

After changing code, run `npm run build` (or keep `npm run dev` running). The linked `chai` picks up the new `dist/` right away.

## Commands

### `chai pr ls`

Lists every worktree of the repo you are in with the Graphite PR for its branch, plus your open PRs that have no worktree (shown as `none`). It draws them as a stack graph like `gt log short`: the trunk at the bottom, each stack going up from it, side branches for forks, and `◉` on the worktree you are in. Worktrees with no PR are listed below the graph under one `no PR` heading, one path per line, with `(detached <sha>)` after any that have no branch checked out. A worktree whose folder is gone is marked `(folder gone)`, with a warning at the end to run `chai pr clean`. Each entry puts its PR number, state and title on one line, like `#7072 open: mb2/lockbox: keep Denials Data Map live`, and its worktree on the next. Pass `-u` to show Graphite links instead of PR titles.

```
◯  #7072 open: mb2/lockbox: keep Denials Data Map live
│  .worktrees/denials-data-map
│
│ ◯  #7027 open: mb2/lockbox: break denial types into reasons
│ │  none
│ │
│ │ ◯  #7026 closed: mb2/lockbox: denial money, rates and trend
│ │ │  .worktrees/denial-overview
│ │ │
│ ◯─┘  #7025 open: mb2/lockbox: show denial source on PDF
│ │    none
│ │
◉─┘  trunk
     arini3

no PR
.worktrees/denials-local-seed
```

Stacks come from GitHub: a PR is stacked on another when its base branch is that PR's branch, which is how Graphite opens stacked PRs. So the graph can differ from `gt log short` until you run `gt submit` or `gt sync`. Stacks with the highest PR numbers are drawn leftmost.

Needs `git` and an authenticated `gh` (GitHub CLI). PRs come from `gh pr list --head <branch>` and `gh pr list --author @me`, since Graphite PRs are GitHub PRs.

### `chai pr new <base> <name>`

Starts a new branch in its own worktree. `<base>` is either the number of an open PR to stack on, or `master`, `main` or `staging` to start a new stack. Run it from anywhere in the repo.

1. Creates `.worktrees/<name>` in the main checkout, with a new branch `<name>` starting from the base branch.
2. Tracks the new branch in Graphite with the base branch as its parent (`gt track --parent`).
3. Runs `bun install` in the new worktree when it has a `bun.lock`, inside `devenv shell` when it has a `devenv.nix`.
4. Prints the `cd` command for the new worktree.

```sh
chai pr new 6901 my-next-branch   # stacked on PR #6901
chai pr new master my-new-stack   # new stack on master
```

For `master`, `main` or `staging`, it starts from your local copy of that branch, like `gt create` does, and warns when it is behind origin. Run `gt sync` to update it first.

It refuses PRs that are merged, closed, or from a fork, PR branches that are not on this computer (run `gt get <branch>` first), and names whose branch or folder already exists. If any step before `bun install` fails, it removes the new worktree and branch so you can retry with the same name.

### `chai pr view <pr-number> [file]`

Prints the full path of a file in the worktree for that PR's branch, copies it to the clipboard, and says `Copied to clipboard` on the next line. Without a file, it does the same for the worktree's folder.

```
% chai pr view 6901 package.json
/Users/chai/code/arini3/.worktrees/lockbox-denial-versions/package.json
Copied to clipboard
```

When its output is captured or piped, it prints only the path, so you can pass it to other commands:

```sh
cd "$(chai pr view 6901)"
nvim "$(chai pr view 6901 mb2/src/Denials.tsx)"
cd "$(dirname "$(chai pr view 6901 Denials.tsx)")"
```

`<file>` is a path from the repo's top folder, or just its end (like `Denials.tsx`) when only one file ends that way. When it matches several files, it lists them.

When the PR's branch is not checked out in any worktree, it first creates `.worktrees/<branch>` (or `<branch>-2` when that folder is taken) and runs `bun install` like `chai pr new`. It uses your local branch when there is one, otherwise it downloads the branch from origin. Progress goes to stderr, so it never mixes with the printed path.

### `chai pr diff <pr-number | worktree-name>`

Opens the PR's diff in leaf, running `leaf diff <PR url>`. Needs `leaf` on PATH. Instead of a PR number you can give a worktree, as its path (like `.worktrees/add-json-columns`, relative to where you are) or just its folder name (`add-json-columns`), and it opens the PR for the branch checked out there. When that worktree has no PR, for example because it has no branch checked out, it opens the worktree's own changes since it left the trunk instead (`leaf diff <fork point>`, run in the worktree), including uncommitted ones.

```sh
chai pr diff 6901               # leaf diff https://github.com/<owner>/<repo>/pull/6901
chai pr diff add-json-columns   # the PR for .worktrees/add-json-columns's branch
chai pr diff .worktrees/add-json-columns   # the same
```

### `chai pr close <pr-number>`

Closes the PR on GitHub, then deletes the worktree its branch is checked out in, with every file in it, uncommitted and untracked ones included. Run it from anywhere in the repo except that worktree.

```sh
chai pr close 6901
```

It keeps the branch, like `chai pr clean`. When the PR is already merged or closed, it only deletes the worktree. When no worktree has the branch checked out, it only closes the PR. It refuses, before closing anything, when you are inside the PR's worktree or its branch is checked out in the main checkout.

### `chai pr clean`

Removes every worktree whose PR is merged or closed. Run it from anywhere in the repo.

It first removes every worktree whose folder is gone, for example one deleted with `rm -rf`, whatever its PR. Its branch is kept.

It keeps:

- Branches, so commits that never made it into a closed PR are not lost. Run `gt sync` to delete merged branches.
- Worktrees with uncommitted changes or untracked files.
- The worktree you are in.

It exits with an error when it keeps any finished worktree, after trying all of them.
