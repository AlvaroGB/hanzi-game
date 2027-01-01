# CLAUDE.md — Hanzi Samurai

A Chinese-learning app (HSK 1–3): React 19 + Vite + TailwindCSS frontend, Zustand
state, Firebase (Auth/Firestore), Vercel serverless backend, Stripe billing. The
**active product UI is `src/minimal/` (`MinimalApp`)** — all new features, drills,
and UX work target MinimalApp only.

`src/HanziSamurai.jsx` and the legacy `src/components/` game shell are **deprecated**.
They remain loadable via `?ui=legacy` / `?ui=classic` as an escape hatch, but agents
must not add features there, port drills into them, or treat `HanziSamurai()` as the
architecture hub. Prefer deleting/narrowing legacy paths over extending them.

AI features (Tea House chat, Sentence Bloom) call DeepSeek/xAI Grok via
`api/_ai/*` behind the `api/ai.js` router.

## Development team & routing (read this first)

This project is developed by a **team of specialist subagents** defined in
`.claude/agents/` (full roster + boundaries in
[.claude/agents/README.md](.claude/agents/README.md)). **You, the main session,
are the orchestrator** — triage each request, delegate to the right specialist
via the Agent tool, run independent work in parallel, and integrate the results.
Subagents can't spawn subagents, so this top-level routing always happens here.

**The roster** (all on Opus):

- **tech-lead** — architect/planner (read-only); plans non-trivial & multi-domain work.
- **frontend-engineer** — `src/minimal/` UI, `tokens.css`, responsive/dark, drill card visuals. Not legacy `HanziSamurai.jsx` / MainMenu game shell.
- **drill-designer** — `drills.js`, `Study.jsx` logic, `srs.js`: grading, SRS, unlock ladder (Minimal Study only).
- **content-curator** — `hsk-vocabulary.json`, `example-sentences.json`, `src/constants/*`: vocab, sentences, translations, breakdowns.
- **audio-engineer** — `audio.js`, `scripts/generate-*-audio.mjs`, `public/audio/`: TTS, music/SFX.
- **backend-engineer** — `api/*`, `vercel.json`, `firebase.js`: auth, Stripe, classes, lifecycle, the 12-function cap.
- **llm-engineer** — `api/_ai/{chat,expand}.js`, `TeaHouse.jsx`, `SentenceBloom.jsx`: prompts, context, cost tiers.
- **qa-reviewer** — quality gate (tests/lint/build/preview, diff review); read-only, reports.

**Adaptive routing:**

1. **Trivial / single-domain** → straight to one specialist; skip planning. QA only if runtime behavior changes.
2. **Single-domain, non-trivial** → specialist → **qa-reviewer** before "done."
3. **Multi-domain or risky** (≥2 domains, schema change, paywall/auth, 12-fn cap) → **tech-lead** plans → specialists (parallel where independent) → **qa-reviewer**.
4. **Pure planning** → **tech-lead** only.

For very small changes the orchestrator may just do the work inline rather than
delegating — use judgment; the team exists to keep larger work organized and
high-quality, not to add ceremony to one-line fixes.

## Learner data is sacred — HARD RULES (all agents, no exceptions)

A real account's study history was once destroyed by an agent driving a
signed-in production session. Full text in [AGENTS.md](AGENTS.md); the rules:

- **Never sign into the owner's Google account** — for any reason. Ask the owner.
- **Never drive a browser against `chinese.alvaroga.com` or a production
  `*.vercel.app` with a real signed-in session for destructive operations.**
- **Never call clear-progress / `deleteCloudSave` / `clearAllProgress` /
  `deleteUserData` / `/api/account/{clear-progress,delete-data}` against
  production data** — not via UI, console `fetch`, or script.
- **Playwright/QA automation: `localhost` / `127.0.0.1` and isolated contexts
  only.** A harness pointed anywhere else must hard-fail.
- **Progress-persistence files are sacred** (`src/utils/saveLoad.js`,
  `progressEpoch.js`, `progressGuard.js`, `progressReset.js`,
  `saveSnapshots.js`, `clearProgressFlow.js`, `src/firebase.js`,
  `api/account.js`, `api/_lib/saveBackups.js`, `firestore.rules`): prefer
  additive merges, and **never ship code that uploads an empty or collapsed
  `srsMap` over richer cloud data** — `saveToCloud` replaces the whole document.

- **Firestore quota:** never re-read all shards on a schedule/save/focus, never write unchanged shards, no unbounded scans; e2e/CI never use the real project. See [AGENTS.md](AGENTS.md) "Firestore quota" (guards: `cloudSync.readBudget.test.js`, `firestoreQuota.guard.test.js`).

## Project guardrails (all agents respect these)

- **Scope is HSK 1–3 only.** Don't add HSK 4+ content.
- **12-Serverless-Function cap** (Vercel Hobby): adding an `api/*.js` file can
  pass the build but fail the deploy at "Deploying outputs." See the
  `api-function-budget` skill before adding endpoints; prefer the `api/ai.js`
  router + `api/_ai/*` pattern.
- **One drill header:** all drills use the shared DrillHeader (`SessionCrest`, tagged `data-drill-header`); no absolutely positioned header icons or toasts over it — put right-side buttons in its `end` slot. Option tiles show ONE mark: the correct check replaces the number key (guard: `e2e/drill-header.spec.js`).
- **Orientation:** phones are portrait-only; tablets/desktop support both orientations (do not set manifest `orientation`; see `RotatePhoneGate`).
- **TTS fallback is OK** where there's no recorded audio; don't block builds on
  missing word/reading audio.
- **Git workflow:** only `dev` and `main`. Work on `dev`, merge `dev → main`. No
  feature branches.

## Skills (specialists invoke these in their area)

`drill-design`, `drill-unlock-ladder`, `srs-tuning`, `vocabulary-entries`,
`example-sentences`, `translation-craft`, `word-breakdowns`, `audio-generation`,
`music-sfx-prompts`, `api-function-budget`. The matching agent leans on the
matching skill (see the README table).

## Common commands

- `npm run dev` — Vite dev server (port 5174).
- `npm test` — Vitest unit/component suite.
- `npm run build` — ensure audio + production build.
- `npm run audit:translations` — translation compliance check.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- Visualize: open `graphify-out/graph-3d.html` (3D, named color legend). Rebuild with `python3 scripts/build-graphify-3d.py` after `graphify update` / `cluster-only`.
- Content coverage (vocab/sentences/grammar keys/drill unlocks): read `graphify-out/content-index.json` (rebuild: `node scripts/graphify-index-content.mjs`). Do not expect raw JSON corpora in the AST graph.
