# Several repositories on one Agent Office floor

Research for issue #48. Forvia is split over three repositories (`Forvia`, `forvia-core`,
`forvia-landing`), and in Agent Office every floor is one project. Can one floor hold several?

## Short answer

**No, not as a floor.** A floor is exactly one checkout of one repository. But Agent Office has a
built-in feature that gives us what we actually want — one worker, one task, changes in several
repos at once — as long as each repository has its own floor.

## Why a floor can't hold several repositories

Checked against the Agent Office source (`~/agent-office`, local fork of
`AgentSystemLabs/agent-office`):

- `FloorDef` (`src/server/building.ts`), as stored in `floors.json`, has a single `repo`
  (`owner/name`) and a single `dir`. There is no list.
- Everything per-floor runs against that one checkout: the issues and PR boards call `gh` in
  `dir` with `{owner}/{repo}` taken from its remote (`src/server/github.ts`), worktrees are cut
  from it (`src/server/workers/worktree.ts`), and so are the queue, the merge gong, the changes
  watcher and "go home once merged".
- A floor whose folder isn't a git checkout is allowed (only via `agent-office <dir>`), but then it
  has no boards, no worktrees and no PR tracking (`"This floor's project isn't a git checkout"`),
  so pointing a floor at a parent folder holding several clones loses most of the office.

## What works instead: "🗂️ Also work in" (workers across repositories)

When hiring a worker in its own worktree, **🗂️ Also work in** lists the building's other floors.
Picking some gives the worker a workspace folder (`.agent-office/worktrees/<name>/` on its home
floor) with a worktree of each project, all on the same `office/<name>` branch, plus a generated
`CLAUDE.md`/`AGENTS.md` saying which folder is which. Then:

- **O** opens a PR in every repository it committed to, each listing the others; the home floor's
  PR carries `Closes #n`, the others `Part of owner/repo#n`.
- The Changes window has a tab per repository; sending the worker home cleans every worktree.
- The worker goes home on merge only once the PRs in every repository have merged.

This matches our CLAUDE.md rule ("a change that spans repos gets one issue per repo, each linking
the others").

**Requirement:** each repository must be a floor. Today the building has `Forvia` but **not**
`forvia-core` or `forvia-landing`, so they can't be picked yet.

## Options compared

| Option | One floor? | Boards / PRs / worktrees | Effort | Verdict |
| --- | --- | --- | --- | --- |
| A floor per repo + "Also work in" | No (3 floors) | All work, linked PRs | Add 2 floors in the elevator | **Recommended** |
| Floor on a plain parent folder with the 3 clones | Yes | Lost (not a git checkout) | Low | Not worth it |
| Meta-repo with git submodules | Yes | Boards show only the meta-repo; worktrees don't check out submodules | Medium | Not recommended |
| Merge into a monorepo | Yes | All work | High; a separate architecture decision (see the "Mono-repo o Multi-repo" meeting) | Only if decided for other reasons |
| Patch Agent Office: `FloorDef.repos[]` | Yes | Would need boards, queue, gong, worktrees and PR tracking to handle N repos | High, upstream change | Not for now |

Limits to keep in mind: at most 16 floors (`MAX_FLOORS`), and two floors can't be checkouts of the
same repository in one cross-repo worker.

## Recommendation

1. In the elevator, add `Nebula-Syst/forvia-core` and `Nebula-Syst/forvia-landing` as floors (or
   point them at existing checkouts if they're already cloned in the workspace folder).
2. For a change spanning repos, hire the worker on the `Forvia` floor with **🗂️ Also work in**
   ticking the other two, and keep opening one issue per repository as CLAUDE.md asks.
3. Revisit a monorepo only as its own decision, not to fit the office.
