---
name: api-function-budget
description: "How to add, remove, or change Hanzi Samurai's Vercel serverless API endpoints without exceeding the Hobby plan's 12-Serverless-Function-per-deployment cap. Use this skill whenever adding a new api/*.js endpoint, splitting or merging endpoints, editing vercel.json rewrites, or when a production deploy succeeds at build but fails at the 'Deploying outputs' step. Also use when wiring a new LLM/TTS feature or a new schools/billing endpoint."
---

# API Function Budget (Vercel Hobby: 12 max)

The project deploys on Vercel's **Hobby plan, which hard-caps a single
deployment at 12 Serverless Functions.** Production sits at **exactly 12**, so
**adding any new endpoint requires freeing a slot by consolidating** — there is
no spare room. Exceed it and the deploy *builds fine* then **fails at "Deploying
outputs"** (state `ERROR`), with no useful message in the build logs. The last
good deploy stays live, so prod doesn't break — it just won't pick up the change.

If a deploy errors right after `Build Completed` / `Deploying outputs...`,
suspect the function count first.

## What counts as a function

Vercel treats **every `.js` file under `api/` as one Serverless Function**, at
any depth (`api/foo.js`, `api/billing/checkout.js` each = 1) — **EXCEPT** files
and directories whose name starts with an underscore `_`, which are **never**
counted. That underscore rule is the entire lever this project uses.

- ✅ counted: `api/ai.js`, `api/marketing.js`, `api/classes/create.js`
- ❌ not counted (shared library / logic): `api/_guard.js`, `api/_ai/chat.js`,
  `api/_lib/auth.js`

**Count the current budget before adding anything:**

```bash
find api -name '*.js' | grep -vE '(^|/)_' | sort
find api -name '*.js' | grep -vE '(^|/)_' | wc -l   # must end ≤ 12
```

Run this on the branch that deploys to production (`main`), not just your
feature branch — the structures can differ.

## The two consolidation patterns already in use

When you need behavior at multiple public paths but only want to spend one
function, put the **logic in an underscore module** and expose **one dispatcher
function**, then route the public paths to it with **`vercel.json` rewrites**
(the client keeps calling the original URLs unchanged).

### Pattern A — query-op dispatch (`api/ai.js`)

One function serves `/api/chat`, `/api/expand`, `/api/tts`. Logic lives in
`api/_ai/{chat,expand,tts}.js` (pure generators, no HTTP handler). `api/ai.js`
reads `req.query.op` and dispatches. Rewrites:

```json
{ "source": "/api/chat",   "destination": "/api/ai?op=chat" },
{ "source": "/api/expand", "destination": "/api/ai?op=expand" },
{ "source": "/api/tts",    "destination": "/api/ai?op=tts" }
```

Use this when the consolidated endpoints share a domain (all LLM/TTS) and you
want to add more later for free — a 4th AI endpoint becomes another `op`, not
another function.

### Pattern B — HTTP-method dispatch (`api/marketing.js`)

One function serves `/api/marketing/confirm` (GET, the double-opt-in link
target) and `/api/marketing/preferences` (POST). `api/marketing.js` branches on
`req.method`. Rewrites keep both paths so confirmation links already sent in
emails still resolve:

```json
{ "source": "/api/marketing/confirm",     "destination": "/api/marketing" },
{ "source": "/api/marketing/preferences", "destination": "/api/marketing" }
```

Use this when two endpoints naturally split by verb.

## Adding a new endpoint — decision flow

1. **Run the count.** If after your change it's ≤ 12, just add the file normally.
2. **If it would hit 13+, do NOT add a bare `api/foo.js`.** Instead:
   - **LLM / TTS feature?** Add it as a new `op` inside `api/ai.js` + a new
     `api/_ai/<feature>.js` module. **Zero new functions.** Add one rewrite.
   - **Otherwise**, find the nearest related pair/group and merge them behind a
     dispatcher (Pattern A or B), moving their logic into `api/_<group>/*` or
     `api/_lib/*`. Net the group from N functions down to 1.
3. **Update `vercel.json`** — put specific rewrites **before** the catch-all
   `/api/:path*` and SPA `"/(.*)" -> "/index.html"` (first match wins).
4. **Keep both deploying branches consistent** if the structure exists on each.

## `vercel.json` ordering (must hold)

```json
"rewrites": [
  // 1. specific op/method rewrites for consolidated endpoints
  { "source": "/api/chat", "destination": "/api/ai?op=chat" },
  ...
  // 2. identity passthrough for all other real functions
  { "source": "/api/:path*", "destination": "/api/:path*" },
  // 3. SPA fallback LAST
  { "source": "/(.*)", "destination": "/index.html" }
]
```

A real function (e.g. `/api/billing/checkout`) is served directly and never
reaches the rewrites; rewrites only fire for paths with **no** matching function
file — which is exactly the consolidated public paths (`/api/chat` etc., whose
real function `api/chat.js` no longer exists).

## Local dev note

The Vite dev plugin (`vite.config.js`, `teaHouseDevApi`) imports the **generator
modules directly** from `api/_ai/*` and serves `/api/chat`, `/api/tts`,
`/api/expand` itself — it does **not** go through `api/ai.js` or the rewrites.
So if you move/rename an `api/_ai/*` module, update those `await import(...)`
paths in `vite.config.js` too, or local Tea House / Sentence Bloom break.

## Verify after a deploy

```bash
# build status (watch for ERROR at "Deploying outputs")
vercel inspect <deploy-url> --cwd /Users/alvaro/hanzi-game   # needs sandbox off

# live endpoint
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" \
  -X POST https://chinese.alvaroga.com/api/chat \
  -H 'Content-Type: application/json' -H 'Origin: https://chinese.alvaroga.com' \
  -d '{"messages":[{"role":"user","content":"你好"}],"vocabContext":{"knownWords":["你好"],"weakWords":[],"recentWords":["你好"],"hskLevel":1,"studiedCount":1,"studentFacts":[]}}'
# 200 application/json = function reached; 405 + text/html = served the SPA (function missing/misrouted)
```

## Escape hatch

If consolidation stops making sense (too many unrelated endpoints), the real fix
is **upgrading to Vercel Pro**, which lifts the 12-function cap. That's a billing
decision for the owner — flag it rather than contorting the API to stay at 12.
