import { describe, expect, it } from 'vitest';
import {
  funnelFromBreakdown,
  hskCampaignFromBreakdown,
  stackedBarPercents,
  funnelSelectedCount,
  campaignGoalCopy,
  campaignScoreCopy,
  weightedProgressRatio,
  todayEffortCopy,
  soundStageFromEvidence,
  globalDomainProgress,
  pipelineShapeFromDomainFunnels,
  pipelineStockLine,
  PIPELINE_IDEAL_SHARES,
} from './homeProgress.js';
import { LEARNING_STOCK_ELEVATED, LEARNING_STOCK_OVERLOAD } from './knowledgeState.js';

const seen = (card) => !!(card && (card.everCorrect || card.recall?.lastSeen || card.listening?.lastSeen));
const studied = (card) => !!(card && card.everCorrect === true);
const learned = (card) => !!(card && card._learned === true);

function stage(opts) {
  return soundStageFromEvidence({
    isWordSeen: seen,
    everStudied: studied,
    isWordLearned: learned,
    ...opts,
  });
}

describe('funnelFromBreakdown', () => {
  it('sums buckets when total omitted', () => {
    const f = funnelFromBreakdown({ learned: 2, learning: 3, linedUp: 5, unseen: 10 });
    expect(f.total).toBe(20);
    expect(f.met).toBe(10);
    expect(f.fracLearned).toBe(0.1);
  });
});

describe('funnelSelectedCount', () => {
  const f = funnelFromBreakdown({ learned: 10, learning: 20, linedUp: 30, unseen: 40 }, 100);
  // learned=10, working=20, met=60 → metOnly linedUp=30

  it('defaults Learning+Learned to working + learned', () => {
    expect(funnelSelectedCount(f, ['learned', 'learning'])).toBe(30);
  });

  it('sums exclusive buckets without double-counting Met', () => {
    expect(funnelSelectedCount(f, ['learned'])).toBe(10);
    expect(funnelSelectedCount(f, ['learning'])).toBe(20);
    expect(funnelSelectedCount(f, ['met'])).toBe(30);
    expect(funnelSelectedCount(f, ['learned', 'learning', 'met'])).toBe(60);
  });

  it('returns 0 when nothing selected', () => {
    expect(funnelSelectedCount(f, [])).toBe(0);
  });
});

describe('pipelineShapeFromDomainFunnels', () => {
  it('sums Learning and Learned across all four domains', () => {
    const shape = pipelineShapeFromDomainFunnels({
      meanings: funnelFromBreakdown({ learned: 10, learning: 20, linedUp: 5, unseen: 65 }, 100),
      characters: funnelFromBreakdown({ learned: 30, learning: 10, linedUp: 0, unseen: 60 }, 100),
      sounds: funnelFromBreakdown({ learned: 5, learning: 5, linedUp: 10, unseen: 80 }, 100),
      grammar: funnelFromBreakdown({ learned: 2, learning: 3, linedUp: 1, unseen: 10 }, 16),
    });
    expect(shape.learning).toBe(20 + 10 + 5 + 3);
    expect(shape.learned).toBe(10 + 30 + 5 + 2);
    expect(shape.domains.length).toBe(4);
    expect(shape.ideal).toEqual(PIPELINE_IDEAL_SHARES);
    expect(shape.current.learned + shape.current.learning + shape.current.met).toBeCloseTo(1, 5);
  });

  it('elevates when meaning Learning hits stock knobs', () => {
    const heavy = funnelFromBreakdown({
      learned: 5,
      learning: LEARNING_STOCK_ELEVATED,
      linedUp: 0,
      unseen: 0,
    }, LEARNING_STOCK_ELEVATED + 5);
    expect(pipelineShapeFromDomainFunnels({ meanings: heavy }).level).toBe('elevated');

    const overload = funnelFromBreakdown({
      learned: 5,
      learning: LEARNING_STOCK_OVERLOAD,
      linedUp: 0,
      unseen: 0,
    }, LEARNING_STOCK_OVERLOAD + 5);
    expect(pipelineShapeFromDomainFunnels({ meanings: overload }).level).toBe('overload');
  });

  it('pipelineStockLine is quiet when healthy', () => {
    const shape = pipelineShapeFromDomainFunnels({
      meanings: funnelFromBreakdown({ learned: 20, learning: 5, linedUp: 2, unseen: 50 }, 100),
    });
    expect(shape.level).toBe('healthy');
    expect(pipelineStockLine(shape)).toBeNull();
  });

  it('pipelineStockLine names the cross-domain backlog when elevated', () => {
    const shape = pipelineShapeFromDomainFunnels({
      meanings: funnelFromBreakdown({
        learned: 5,
        learning: LEARNING_STOCK_ELEVATED,
        linedUp: 0,
        unseen: 0,
      }, LEARNING_STOCK_ELEVATED + 5),
    });
    const line = pipelineStockLine(shape);
    expect(line).toMatch(/heavy/i);
    expect(line).toMatch(String(LEARNING_STOCK_ELEVATED));
  });
});

describe('globalDomainProgress', () => {
  it('averages equal-weight Learned and Learning across domains', () => {
    // meanings 10/100 learned, 20 learning → 0.10 / 0.20
    // characters 50/100 learned, 0 learning → 0.50 / 0
    // sounds 0/100, 0 → 0 / 0
    // grammar 0/16 → 0 / 0
    const g = globalDomainProgress({
      meanings: funnelFromBreakdown({ learned: 10, learning: 20, linedUp: 0, unseen: 70 }, 100),
      characters: funnelFromBreakdown({ learned: 50, learning: 0, linedUp: 0, unseen: 50 }, 100),
      sounds: funnelFromBreakdown({ learned: 0, learning: 0, linedUp: 0, unseen: 100 }, 100),
      grammar: funnelFromBreakdown({ learned: 0, learning: 0, linedUp: 0, unseen: 16 }, 16),
    });
    // learned mean: (0.1+0.5+0+0)/4 = 0.15 → 15%
    // learning mean: (0.2+0+0+0)/4 = 0.05 → 5%
    expect(g.learnedPct).toBe(15);
    expect(g.learningPct).toBe(5);
    expect(g.domains).toBe(4);
  });

  it('skips empty domains', () => {
    const g = globalDomainProgress({
      meanings: funnelFromBreakdown({ learned: 1, learning: 0, linedUp: 0, unseen: 1 }, 2),
      characters: funnelFromBreakdown({ learned: 0, learning: 0, linedUp: 0, unseen: 0 }, 0),
    });
    expect(g.domains).toBe(1);
    expect(g.learnedPct).toBe(50);
  });
});

describe('hskCampaignFromBreakdown', () => {
  it('nests met ⊇ working+learned ⊇ learned', () => {
    const c = hskCampaignFromBreakdown(
      { learned: 10, learning: 20, linedUp: 30, unseen: 40 },
      100,
      0.9,
    );
    expect(c.met).toBe(60);
    expect(c.working).toBe(20);
    expect(c.learned).toBe(10);
    expect(c.target).toBe(90);
    expect(c.remaining).toBe(80);
    expect(c.fracMet).toBe(0.6);
    expect(c.fracWorking).toBe(0.3);
    expect(c.fracLearned).toBe(0.1);
    expect(c.fracLearned).toBeLessThanOrEqual(c.fracWorking);
    expect(c.fracWorking).toBeLessThanOrEqual(c.fracMet);
  });

  it('caps met at total', () => {
    const c = hskCampaignFromBreakdown(
      { learned: 50, learning: 40, linedUp: 30, unseen: 0 },
      100,
      0.9,
    );
    expect(c.met).toBe(100);
  });

  it('unlock ratio uses beat target not total', () => {
    const c = hskCampaignFromBreakdown(
      { learned: 45, learning: 0, linedUp: 0, unseen: 55 },
      100,
      0.9,
    );
    expect(c.target).toBe(90);
    expect(c.unlockRatio).toBeCloseTo(0.5, 5);
  });

  it('weights Learning at half and Met at a tenth for the display bar', () => {
    const c = hskCampaignFromBreakdown(
      { learned: 10, learning: 20, linedUp: 30, unseen: 40 },
      100,
      0.9,
    );
    // 10*1 + 20*0.5 + 30*0.1 = 23 / 100
    expect(c.weightedScore).toBeCloseTo(23, 5);
    expect(c.weightedRatio).toBeCloseTo(0.23, 5);
    expect(c.weightedPct).toBe(23);
    expect(c.unlockRatio).toBeCloseTo(10 / 90, 5);
  });
});

describe('weightedProgressRatio', () => {
  it('does not let Learning fill the bar', () => {
    const w = weightedProgressRatio(
      funnelFromBreakdown({ learned: 0, learning: 100, linedUp: 0, unseen: 0 }, 100),
    );
    expect(w.ratio).toBeCloseTo(0.5, 5);
    expect(w.pct).toBe(50);
  });

  it('counts exclusive Met only, not Learning or Learned again', () => {
    const w = weightedProgressRatio(
      funnelFromBreakdown({ learned: 10, learning: 10, linedUp: 10, unseen: 70 }, 100),
    );
    expect(w.score).toBeCloseTo(10 + 5 + 1, 5);
  });
});

describe('stackedBarPercents', () => {
  it('returns percentages from fractions', () => {
    const c = hskCampaignFromBreakdown(
      { learned: 10, learning: 20, linedUp: 30, unseen: 40 },
      100,
      0.9,
    );
    expect(stackedBarPercents(c)).toEqual({
      metPct: 60,
      workingPct: 30,
      learnedPct: 10,
    });
  });
});

describe('campaignGoalCopy', () => {
  it('frames progress as Toward the level you are filling', () => {
    const g = campaignGoalCopy(1, 2, 100, 496, 12);
    expect(g.title).toBe('HSK 1');
    expect(g.gate).toMatch(/Reach 90% to unlock HSK 2/);
  });

  it('says next level is ready when remaining is 0', () => {
    const g = campaignGoalCopy(1, 2, 0, 496, 496);
    expect(g.title).toBe('HSK 2 is ready');
  });

  it('still says HSK 2 while filling that level', () => {
    const g = campaignGoalCopy(2, 3, 50, 760, 100);
    expect(g.title).toBe('HSK 2');
  });
});

describe('campaignScoreCopy', () => {
  it('labels progress toward the active HSK level', () => {
    expect(campaignScoreCopy(1)).toBe('Progress toward HSK 1');
    expect(campaignScoreCopy(3)).toBe('Progress toward HSK 3');
  });

  it('uses a first-session line when the bar is still empty', () => {
    expect(campaignScoreCopy(1, undefined, { fresh: true }))
      .toBe('Your first session starts HSK 1');
  });
});

describe('todayEffortCopy', () => {
  it('reports not started when no tier', () => {
    const t = todayEffortCopy(0, 20, { current: null, toNext: 10, next: { hanzi: '蛇', en: 'Snake' } });
    expect(t.notStarted).toBe(true);
    expect(t.ratio).toBe(0);
  });

  it('fills toward goal', () => {
    const t = todayEffortCopy(10, 20, {
      current: { hanzi: '蛇', en: 'Snake', color: '#x' },
      next: { hanzi: '鳄', en: 'Alligator' },
      toNext: 10,
      goalMet: false,
      atApex: false,
    });
    expect(t.ratio).toBe(0.5);
    expect(t.rankLabel).toMatch(/蛇/);
    expect(t.nextLabel).toMatch(/10 to/);
  });
});

describe('soundStageFromEvidence', () => {
  it('is unseen with no evidence', () => {
    expect(stage({ gymStatus: null, carrierCards: [] })).toBe('unseen');
    expect(stage({ gymStatus: 'unseen', carrierCards: [null] })).toBe('unseen');
  });

  it('paints met from word exposure without Tone Gym', () => {
    expect(stage({
      gymStatus: 'unseen',
      carrierCards: [{ recall: { lastSeen: 1 } }],
    })).toBe('met');
  });

  it('paints learning from everyday study (not gym-only)', () => {
    expect(stage({
      gymStatus: 'unseen',
      carrierCards: [{ everCorrect: true }],
    })).toBe('learning');
  });

  it('paints learning from meaning-Learned study path without gym', () => {
    expect(stage({
      gymStatus: null,
      carrierCards: [{ everCorrect: true, _learned: true }],
    })).toBe('learning');
  });

  it('promotes to learned via sticky listening without gym', () => {
    expect(stage({
      gymStatus: 'unseen',
      carrierCards: [{ listening: { repetitions: 3, interval: 7 } }],
    })).toBe('learned');
  });

  it('promotes to learned via gym pass alone', () => {
    expect(stage({ gymStatus: 'passed', carrierCards: [] })).toBe('learned');
  });

  it('gym learning still counts without study', () => {
    expect(stage({ gymStatus: 'learning', carrierCards: [] })).toBe('learning');
  });

  it('takes the strongest signal across carriers and gym', () => {
    expect(stage({
      gymStatus: 'learning',
      carrierCards: [
        { recall: { lastSeen: 1 } },
        { everCorrect: true, listening: { repetitions: 4, interval: 10 } },
      ],
    })).toBe('learned');
  });
});
