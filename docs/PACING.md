# Pacing — Dual meters, trial windows, Smart Mix

## Two meters (do not unify)

| Meter | Unit | Speed | Job | Hero surface |
|---|---|---|---|---|
| **Daily rank** | Successful **cards** graded today | Fast (8–20 per session) | “I worked today” | Compact **Today** strip under campaign |
| **HSK campaign** | Met / Learning / Learned on active HSK | Medium → slow | “I’m conquering this level” | Stacked campaign bar + unlock line |
| **Drill unlock** | Distinct **meanings** studied | Slow (reviews don’t count) | “My toolkit grew” | All drills / path (not hero primary) |

Hero display rules live in `docs/LEARNING_FUNNEL.md` (Today hero section).

A **card** is one (word × mode) grade. A **meaning** is one vocab entry with ≥1 successful skill rep.

## Design persona

- Session length 12 (options 8/12/20), daily goal **20 cards**
- Regular: 1–2 sessions/day, **~4–5 new meanings/day**
- Light: ~3 meanings/day must still see unlocks in trial week

## Marketing windows

| Window | Days | Job |
|---|---|---|
| **W0 Trial** | 1–7 | Showcase depth + Pro surfaces; ≥1–2 new modes for Regular |
| **W1 First month** | 8–30 | Core toolkit (dictation, builder, cloze…) unlocked *and used* |
| **W2 Habit** | 31+ | Specialty drip + content (Tales, exams); not mode spam |

## Ranks (cards)

| Rank | Mult of goal | @ goal 20 |
|---|---|---|
| Snake | 0.5 | 10 |
| Alligator (= goal) | 1.0 | 20 |
| Panda | 1.75 | 35 |
| Monk | 2.75 | 55 |
| Dragon | 4.0 | 80 |

## Unlock ladder (meanings)

Front-loaded for W0/W1; specialty after. See `unlockAt` on each entry in `src/minimal/drills.js`. Last unlock ≤ ~1700 (under HSK 1–3 corpus ceiling).

## Smart Mix policy

1. Due **skill** wins (never steal overdue review for entertainment).
2. Within skill, pick mode from unlocked palette with weights.
3. **Guest-star** (7 days or 8 mix hits after unlock): high weight.
4. Mature modes: cooldown every ~2–3 study days when skill has many modes.
5. Cap ~5 distinct modes per 12-card session.
6. All-drills picker always offers full unlocked set for deliberate practice.
7. **New vs review funnel** — introduce → learning → learned; see `docs/LEARNING_FUNNEL.md`.
8. **Post-path extra Smart Mix** is leftover time (endless), not leftover quota. Newcomers get 0 extra fresh; mature + healthy get ≤2 new per chunk; elevated/overload get 0. See `docs/LEARNING_FUNNEL.md`.

Meta storage: `localStorage` key `hanzi_mode_mix_meta` (see `src/minimal/modeMix.js`).
