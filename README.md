# Claude Code Skills

A curated bundle of 25 [Claude Code](https://docs.claude.com/en/docs/claude-code) skills for code review, planning, QA, design, shipping, and research. Each skill is a self-contained folder you drop into `~/.claude/skills/` and trigger by name (`/code-review`, `/qa`, `/scope-review`, …) or by describing what you want in plain language.

## Philosophy: cheap by default

Most "agentic" skill collections reach for orchestration first — they fan a task out across a swarm of subagents and parallel workflows before you've even confirmed the scope. That is powerful, and it is also expensive: every extra agent is another full context window of tokens spent whether or not the task needed it.

This bundle inverts the default.

- **Every skill runs inline, in a single context.** The whole pass — analysis, review, fixes, the written report — happens in the conversation you already have open.
- **No skill auto-spawns subagents or background workflows.** Fan-out is never silent and never automatic.
- **It asks first, then fans out only if you opt in.** When a task genuinely benefits from parallelism (a 40-file PR, eight specialist review lenses, a deep multi-source search), the skill pauses and offers to spread the work across subagents. If you say no — or say nothing — it does the work itself, inline.

The result is a bundle that is dramatically cheaper to run than orchestration-heavy alternatives, while keeping the ceiling high: when you actually want the swarm, it's one confirmation away.

## The skills

### Review & Planning

| Skill | What it does |
|---|---|
| `/scope-review` | Founder/CEO-mode plan review — re-examine the problem, hunt for the 10-star product, and pressure-test every premise before building. |
| `/plan-review` | Engineering-manager plan review that locks in architecture, data flow, edge cases, and test coverage before any code is written. |
| `/devex-review` | Developer-experience plan review — personas, competitor benchmarks, magical moments, and friction points, scored across eight dimensions. |
| `/idea-review` | Idea pressure-test partner — six forcing questions for startups, design-thinking for builders; ends in a saved design doc, never code. |
| `/code-review` | Review a pull request, commit, file, or your local git changes. |
| `/pre-merge-review` | Staff-engineer pre-landing review — the structural problems tests miss: data-safety hazards, races, trust-boundary violations, conditional side effects. |

### QA & Testing

| Skill | What it does |
|---|---|
| `/qa` | End-to-end browser QA with a fix-and-verify loop and a ship-readiness verdict. |
| `/qa-fix` | Source-level QA — drives a real browser via Playwright, fixes bugs with atomic commits, and re-verifies. |
| `/qa-report` | Read-only QA — drives the app, captures evidence, and returns a structured report; never edits source. |
| `/investigate-bug` | Trace a reported bug to its root cause, fix it, and document the finding. |
| `/auth-setup` | Stand up authenticated sessions so you can QA pages that sit behind a login. |
| `/authorship-validator` | Authorship gate for interview / take-home code — did the candidate write it, or generate it with an AI assistant? |

### Design

| Skill | What it does |
|---|---|
| `/design-system` | Design consultant — researches the landscape, proposes a complete design system, and writes `DESIGN.md` as the source of truth. |
| `/design-review` | Senior-designer plan review — rates each design dimension 0-10, names the path to a 10, then fixes the plan. |
| `/ui-polish` | Designer-who-codes — audits a rendered UI against exacting visual standards, then fixes what surfaces in source. |

### Shipping & Docs

| Skill | What it does |
|---|---|
| `/ship` | End-to-end ship automation — test, triage failures, run a structural pass, commit in bisectable chunks, push, and open the PR/MR. |
| `/doc-sync` | Post-ship documentation sync — diffs the docs against what actually landed and repairs the drift without clobbering existing prose. |
| `/pr-comment` | Merge the repo's review files into one standalone `PR-comment.md` ready to paste straight into a GitHub PR. |
| `/file-followup-issues` | After a PR lands, open one GitHub issue per unresolved review finding (SHOULD FIX / FOLLOW-UP / deferred MUST FIX). |
| `/handoff` | Build or refresh `handoff.md` so the next session resumes with full context instead of rebuilding it from scratch. |

### Research & Utilities

| Skill | What it does |
|---|---|
| `/team-retro` | Engineering-manager retrospective — mines commit history for per-person praise, growth areas, hotspots, test health, and trends. |
| `/weekly-plan` | Generate a weekly task plan from ClickUp. |
| `/sql-performance` | PostgreSQL query tuning — slow queries, indexes, EXPLAIN plans, query rewrites, and N+1 access patterns. |
| `/diagram-site` | Turn an engineering doc (HLD / LLD / review) into a self-contained, interactive diagram website that opens offline in any browser. |
| `/semantic-compressor` | Shrink agents and skills without losing meaning, guarded by a before/after comprehension check. |

## Install

Skills live in `~/.claude/skills/`. Each folder in this repo that contains a `SKILL.md` is one skill.

### Option A — the install script (recommended)

```sh
chmod +x install.sh
./install.sh
```

This symlinks every skill folder in the repo into `~/.claude/skills/`, creating that directory if it doesn't exist. Symlinks mean a `git pull` here updates your installed skills with no re-install. It prints exactly what it links and refuses to overwrite anything that already points somewhere else — pass `--force` to replace those:

```sh
./install.sh --force
```

### Option B — copy or symlink by hand

```sh
# Copy (a snapshot — re-copy to update):
mkdir -p ~/.claude/skills
cp -R code-review qa scope-review ~/.claude/skills/

# Or symlink a single skill (tracks this repo):
ln -s "$(pwd)/code-review" ~/.claude/skills/code-review
```

Restart Claude Code (or start a new session) and the skills become available as `/<name>` commands and as auto-matched skills when your request fits their description.

## Global config (optional)

[`CLAUDE.global.md`](./CLAUDE.global.md) is a companion global instruction set built on the same philosophy — lean by default, nothing expensive fires on its own. It collects a set of working defaults (aim high, search before building, user sovereignty, speed over calendar), quality rules (numerical discipline, cited-fact verification, production-state tests, comment discipline), and a guide to *when* to suggest each skill above — with subagents, workflows, and the review pipeline all flipped to opt-in.

To use it, copy it into your global config:

```sh
cp CLAUDE.global.md ~/.claude/CLAUDE.md   # or merge into an existing one
```

It's named `CLAUDE.global.md` (not `CLAUDE.md`) on purpose, so it doesn't get auto-loaded as instructions for *this* repo. Treat it as a starting point and tune the rules to taste.

## How skills opt into subagents

A handful of these skills can fan work out across subagents when it genuinely helps — `/pre-merge-review`'s specialist lenses, `/code-review` and `/qa` on large diffs, `/scope-review`, `/idea-review`, and others list `Agent` / `Workflow` among their allowed tools. The contract is the same everywhere:

1. **Inline is the default.** The skill does the whole job in your current context first.
2. **Fan-out is offered, never assumed.** When parallelism would clearly pay off, the skill describes the split and asks before spawning anything.
3. **Declining costs you nothing.** Say no and the skill completes the work inline — same output, fewer tokens.

You stay in control of the spend. The orchestration is there when you want the ceiling; it just never reaches for it behind your back.

## License

MIT — see [LICENSE](./LICENSE).
