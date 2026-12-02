# chaibash

Chai's personal command-line helper. The command is `chai`.

## Install

```sh
npm install      # also builds dist/ through the prepare script
npm link         # puts `chai` on PATH, pointing at this folder
```

After changing code, run `npm run build` (or keep `npm run dev` running). The linked `chai` picks up the new `dist/` right away.

## Commands

### `chai ls`

Lists every worktree of the repo you are in, with the Graphite PR for its branch. `*` marks the worktree you are in. Your open PRs in that repo that have no worktree are listed after, with `none` as the worktree. Pass `-u` to show Graphite links instead of PR titles.

```
   arini3                            trunk
*  .worktrees/carc-on-invoice  #6891  open  mb2/lockbox: send Gemini a response schema
   .worktrees/scratch                 no PR
   none                        #6895  open  mb2/lockbox: extract CARC and RARC codes
```

Needs `git` and an authenticated `gh` (GitHub CLI). PRs come from `gh pr list --head <branch>` and `gh pr list --author @me`, since Graphite PRs are GitHub PRs.
