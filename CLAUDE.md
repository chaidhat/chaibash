# chaibash

Chai's personal command-line helper. The command is `chai`, and the source is in `src/`.

## Keep the installed `chai` up to date

The `chai` on this computer is linked to this folder with `npm link`. `/opt/homebrew/bin/chai` points at `dist/cli.js` here, so whatever is in `dist/` is what runs.

After every code change in this repo:

1. Run `npm run build` so `dist/` matches `src/`. Do this without being asked.
2. If the build fails, fix it before moving on. Never leave `chai` on a broken or stale build.
3. Update `SKILL.md` to match the change, then copy it to `~/.claude/skills/chaibash/SKILL.md` if that folder exists.
4. Commit that change by itself, then push. One commit per change: each build that ships a change gets its own commit. Don't batch several unrelated changes into one commit.

`dist/` is in `.gitignore`, so commits only contain the source changes.
