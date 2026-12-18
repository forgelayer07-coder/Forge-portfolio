## Required Git workflow

Follow this workflow for every project update, including documentation, configuration, and small fixes. Never commit or push directly to `main`.

1. **Start from the latest main.** Before editing, check `git status` and preserve any existing work. Run `git fetch origin`, `git switch main`, and `git merge --ff-only origin/main`. If local `main` differs from `origin/main` afterward, resolve the discrepancy before starting.
2. **Create a fresh branch.** Run `git switch -c <type>/<short-description> main`. Use a descriptive name such as `feat/demo-gallery`, `fix/mobile-nav`, or `docs/setup`. Keep follow-up changes for the same open PR on its branch.
3. **Make and verify the update.** Review the diff, run the relevant checks, and commit only the files that belong to this update.
4. **Open a pull request.** Push the branch with `git push -u origin HEAD`. Create a PR targeting `main` and summarize the changes and verification results.
5. **Merge through the PR.** Resolve conflicts and review feedback on the branch. Wait for required checks and approvals, then merge the PR into `main`. Never bypass branch protections.
6. **Sync after merging.** Confirm the PR was merged, then run `git switch main` and `git pull --ff-only origin main`. Start the next update on a new branch.

If a step is blocked, report the blocker and the branch or PR link. Do not work around it by updating `main` directly.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
