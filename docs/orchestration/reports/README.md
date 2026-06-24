# Scheduled-run reports

Dated output from unattended `/drive` runs (see the `orchestration` skill, Section 5).
One file per run: `YYYY-MM-DD-<job>.md` (e.g. `2026-06-25-nightly-health.md`).

Each report records: gates result, what changed (commits or "prepared only"), registry
deltas, and anything filed as `blocked` for operator attention. This directory is the
audit trail for "what did the project do while I was away."
