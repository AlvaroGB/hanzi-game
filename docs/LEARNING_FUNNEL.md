# Learning funnel — introduce → learning → learned

How Smart Mix should balance **new content** vs **digestion** so learners feel
progress without drowning in unconsolidated words.

## Three nested stages

| Stage | Meaning state | What earns it | Hero label |
|---|---|---|---|
| **Lined up / seen** | Teach card or soft exposure | `introduced` / `lastSeen` | lined up |
| **Learning** | At least one successful graded rep | `everCorrect` | Learning |
| **Learned** | Multi-skill proof (sticky milestone) | ≥3 of {recall, reading, listening, production} each with ≥2 strong passes in a reliable window | Learned |

Proof rules live in `src/minimal/knowledgeState.js`
(`LEARNED_SKILL_COUNT = 3`, `LEARNED_PASSES_PER_SKILL = 2`, window ≥80%).

Characters and Sounds have their own status maps; they must not be expected to
move 1:1 with every new meaning.

## Today hero

- **Rank medallion** (daily flag) beside the campaign head  
- **HSK title** + unlock % (Learned toward 90% gate)  
- **Three domain funnels** — Meanings · Characters · Sounds — same stacked
  colours: pale met → mid Learning → solid Learned  
- **Today** strip: cards / goal (fast effort)  
- No long gate sentence; no inventory cards in the hero  

Helpers: `src/minimal/homeProgress.js` (`funnelFromBreakdown`, …).

## Session composition targets

### Default Smart Mix (Today path)

| Band | Target share of a 12-card sitting | Rationale |
|---|---|---|
| **Due reviews** (live SRS debt) | ~50–60% | Protect retention; overdue always wins |
| **Learning-in-progress** (met, not yet multi-skill solid) | ~25–35% | Digestion — push words toward Learned |
| **Brand-new introductions** | ~15–25% (hard-capped for newcomers) | Expansion without flooding |

Concrete knobs in `Study.jsx` `pickPool`:

| Knob | Value | Notes |
|---|---|---|
| Newcomer itemsStudied &lt; 6 | max **3** fresh | Slow lift-off |
| Newcomer 6–14 | max **5** fresh | Mid ramp |
| Mature (≥15 studied) | **~30%** slots for fresh after studied fill | Legacy 70/30 blend |
| Introduced-but-ungraded | Prefer over brand-new | Stops “discover forever, nothing counts” |

### Post-path extra Smart Mix

After Today's path is complete, the opt-in extra round is a **long mix**
(50–100 cards, default **80**), not another short 8–12 sitting. Goal: deep
review + light new trickle without re-running the full path ceremony.

## Daily intake (design persona)

Aligned with `docs/PACING.md`:

- Regular: **~4–5 new meanings/day**, 1–2 sittings
- Light: **~3 new/day** still unlocks drills in trial week
- Daily rank goal: **20 cards** (reviews count; new meanings do not replace reviews)

Rule of thumb for curriculum authors: **new : review ≈ 1 : 3–5** once past the
newcomer ramp. If Learning stock grows much faster than Learned for weeks, lower
fresh caps rather than softening the Learned proof bar.

## Product checks

1. Session results show **+N Learning** and **+N Learned** for that sitting.
2. Territory strip always shows both Learning and Learned counts.
3. HSK milestone primary number is still Learned (gate to next HSK); Learning is
   the honest short-term feedback that new study “counted.”
4. Due skill never starved for entertainment modes (`docs/PACING.md` Smart Mix).

## Tuning checklist

When changing ratios:

1. Keep newcomer caps ≤ mid-ramp (never dump 12 new words on day 1).
2. Prefer introduced-ungraded before fresh.
3. Do not lower `LEARNED_SKILL_COUNT` without a product decision — it is the
   anti-inflation wall for HSK unlocks.
4. Re-run `src/minimal/Study.newcomer.test.jsx` and `Study.pool.test.js`.
