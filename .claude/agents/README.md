# Hanzi Samurai — Development Team

A roster of specialist subagents that mirror the codebase's domains. The **main
Claude Code session is the orchestrator** (the engineering manager): it triages
every request, routes work to the right specialist(s), runs independent work in
parallel, and integrates the results. Subagents can't spawn other subagents, so
the top-level delegation always lives in the main session.

## Org chart

```
                YOU
                 │
         ┌───────────────┐
         │  ORCHESTRATOR │  ← main session (not a file): triage, route, integrate
         └───────┬───────┘
                 │
            ┌────┴────┐
            │tech-lead│  ← architect/planner (read-only)
            └────┬────┘
                 │ delegates to specialists
 ┌──────────┬───────────┬──────────┬────────────┬───────────┬────────────┐
 frontend   drill-      content-   audio-       backend-    llm-          │
 engineer   designer    curator    engineer     engineer    engineer      │
 └──────────┴───────────┴──────────┴────────────┴───────────┴────────────┘
                             │ when build is done
                       ┌─────┴──────┐
                       │ qa-reviewer │  ← read-only quality gate
                       └─────────────┘
```

## Roster

| Agent | Owns | Leans on (skills) |
|---|---|---|
| **tech-lead** | Plans & architecture; sequences multi-domain work. No code. | reads any |
| **frontend-engineer** | `src/minimal/` UI, `src/components/`, `tokens.css`; responsive/dark; card visuals | `drill-design` |
| **drill-designer** | `drills.js`, `Study.jsx` logic, `srs.js`, `StudyEngine.js`; grading, SRS, unlock | `drill-design`, `drill-unlock-ladder`, `srs-tuning` |
| **content-curator** | `hsk-vocabulary.json`, `example-sentences.json`, `src/constants/*`; vocab, sentences, translations, breakdowns | `vocabulary-entries`, `example-sentences`, `translation-craft`, `word-breakdowns` |
| **audio-engineer** | `audio.js`, `scripts/generate-*-audio.mjs`, `public/audio/`; TTS, music/SFX | `audio-generation`, `music-sfx-prompts` |
| **backend-engineer** | `api/*`, `vercel.json`, `firebase.js`; auth, Stripe, classes, lifecycle, 12-fn cap | `api-function-budget` |
| **llm-engineer** | `api/_ai/{chat,expand}.js`, `TeaHouse.jsx`, `SentenceBloom.jsx`; prompts, context, cost tiers | `claude-api` |
| **qa-reviewer** | Tests, lint, build, preview verification, diff review. No code — reports. | `code-review`, `verify` |

## Adaptive routing (how the orchestrator decides)

1. **Trivial / single-domain** (typo, one-file tweak, single data entry) →
   straight to the one specialist; skip planning. QA only if it changes runtime
   behavior.
2. **Single-domain, non-trivial** (new drill, new screen, billing change) →
   specialist implements → **qa-reviewer** verifies before "done."
3. **Multi-domain or risky** (≥2 domains, schema/data-model change,
   paywall/auth, anything touching the 12-function cap) → **tech-lead** plans →
   specialists implement (parallel where independent) → **qa-reviewer** gate.
4. **Pure planning** ("what should we do about X") → **tech-lead** only.

## Boundaries (avoid overlap)

- Drill *logic/grading/unlock* → **drill-designer**; drill *look/tokens* → **frontend-engineer** (they pair on new drills).
- *TTS route infra* → **backend-engineer**; *audio content/quality* → **audio-engineer**.
- *AI infra/routing/rate-limits* → **backend-engineer**; *AI prompts/UX/context* → **llm-engineer**.
- New *vocab/sentence data* → **content-curator**; the *drill that uses it* → **drill-designer**.

All agents run on **Opus**. Each agent's full brief is in its `*.md` file here.

## Loop layer (which work advances, and when it's safe to commit)

The roster above answers *who does the work*. A second layer answers *which* of the
many parallel `/loop`s advances next, *who owns* a contended file right now, and *when*
work is safe to commit — including unattended overnight.

- **Rules:** the `orchestration` skill (`.claude/skills/orchestration/SKILL.md`) — loop
  lifecycle, surface-ownership map, commit gates, sequencing, the self-improvement cycle,
  and the unattended safety allow/deny list.
- **State:** `docs/orchestration/REGISTRY.md` — one row per loop (single source of truth;
  `MEMORY.md` just points here).
- **Entry point:** the `/drive` command runs one fully-managed iteration — pick loop →
  check ownership → delegate to this roster → qa-reviewer gate → commit → update registry.
  Scheduled cron agents run the same recipe in a restricted mode (see the skill, Section 5).
