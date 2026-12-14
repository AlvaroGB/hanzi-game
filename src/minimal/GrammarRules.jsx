// ── Grammar rules inventory ──────────────────────────────────────────────────
// Fourth Knowledge primitive: progressive HSK topic rules. Tips compare Chinese
// to the learner's app language (English or Castilian Spanish).

import { useCallback, useEffect, useMemo, useState } from 'react';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import {
  GRAMMAR_GROUPS,
  grammarGroupLabels,
  groupGrammarRules,
} from '../constants/grammarGroups.js';
import { getItemsStudied } from './data.js';
import HelpTip from './HelpTip.jsx';
import KnowledgeLenses from './KnowledgeLenses.jsx';
import FilterSelect from './FilterSelect.jsx';
import PageHeader from './PageHeader.jsx';
import {
  KnowledgeStatusLine, KnowledgeActions, KnowledgeTabAction, ListenButton, KnowledgeDetailShell, KnowledgeColumns,
} from './KnowledgeDetail.jsx';
import { useUiLanguage } from './useUiLanguage.js';
import { speakSentence } from './audio.js';
import {
  getUiLanguage,
  grammarUiLabels,
  localizeGrammarRule,
  UI_LANGUAGE_STORAGE_KEY,
} from '../utils/grammarLocale.js';
import { countDueGrammarPatterns, grammarRuleStrength, isGrammarRuleUnlocked } from './grammarTruth.js';
import { allowedHskLevels } from './plan.js';

export default function GrammarRules({ snapshot, isDesktop, onStudy, onPracticeGrammar, onSelectLens = null }) {
  const studied = useMemo(
    () => getItemsStudied(snapshot?.srsMap || {}),
    [snapshot?.srsMap],
  );
  const allowedHsk = useMemo(
    () => allowedHskLevels(snapshot?.hsk),
    [snapshot?.hsk],
  );
  // Two independent filters — level and pedagogical topic.
  const [hskFilter, setHskFilter] = useState('all'); // 'all' | 1 | 2 | 3
  const [groupFilter, setGroupFilter] = useState('all'); // 'all' | group id
  const [selectedId, setSelectedId] = useState(null);
  const [lang, setLang] = useState(() => getUiLanguage());
  // Topic groups start open; collapsing one is a deliberate "I know this
  // block" choice that should survive switching the HSK-level filter, so it's
  // keyed by group id rather than reset whenever `sections` is recomputed.
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set());
  const toggleGroup = (id) => setCollapsedGroups((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // Re-read if the user changes app language in Settings (same tab or storage).
  useEffect(() => {
    const sync = () => setLang(getUiLanguage());
    const onStorage = (e) => {
      if (!e || e.key === UI_LANGUAGE_STORAGE_KEY || e.key == null) sync();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', sync);
    window.addEventListener('hanzi-ui-language-changed', sync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', sync);
      window.removeEventListener('hanzi-ui-language-changed', sync);
    };
  }, []);

  const labels = useMemo(() => grammarUiLabels(lang), [lang]);

  const hskOptions = useMemo(() => [
    // No caption above the select any more — the option must name its axis.
    { value: 'all', label: lang === 'spanish' ? 'Todos los niveles' : 'All levels' },
    { value: '1', label: labels.filterHsk(1) },
    { value: '2', label: labels.filterHsk(2) },
    { value: '3', label: labels.filterHsk(3) },
  ], [labels, lang]);

  const topicOptions = useMemo(() => {
    const present = new Set(HSK_GRAMMAR.map((r) => r.group).filter(Boolean));
    const topics = GRAMMAR_GROUPS
      .filter((g) => g.id !== 'other' && g.id !== 'particles' && g.id !== 'prepositions' && present.has(g.id))
      .map((g) => ({
        value: g.id,
        label: grammarGroupLabels(g.id, lang).label,
      }));
    return [
      { value: 'all', label: lang === 'spanish' ? 'Todos los temas' : 'All topics' },
      ...topics,
    ];
  }, [lang]);

  const rows = useMemo(() => {
    return HSK_GRAMMAR
      .filter((r) => (hskFilter === 'all' || r.hsk === Number(hskFilter))
        && (groupFilter === 'all' || r.group === groupFilter))
      .map((r) => {
        const loc = localizeGrammarRule(r, lang);
        const unlocked = isGrammarRuleUnlocked(r, studied, allowedHsk);
        const inPlan = allowedHsk.includes(Number(r.hsk));
        const groupMeta = grammarGroupLabels(r.group || 'other', lang);
        return {
          ...loc,
          unlocked,
          wordsRequired: r.wordsRequired,
          hsk: r.hsk,
          id: r.id,
          group: r.group || 'other',
          groupLabel: groupMeta.label,
          strength: grammarRuleStrength(r.id),
          unlockedByMastery: unlocked && studied < (r.wordsRequired || 0),
          lockedByLevel: !inPlan,
        };
      });
  }, [hskFilter, groupFilter, studied, lang, allowedHsk]);

  const sections = useMemo(
    () => groupGrammarRules(rows, lang),
    [rows, lang],
  );
  // Topic section heads when not locked to a single topic (level filter still ok).
  const showSectionHeads = groupFilter === 'all';

  const planRuleCount = useMemo(
    () => HSK_GRAMMAR.filter((r) => allowedHsk.includes(Number(r.hsk))).length,
    [allowedHsk],
  );

  const unlockedCount = useMemo(
    () => HSK_GRAMMAR.filter((r) => isGrammarRuleUnlocked(r, studied, allowedHsk)).length,
    [studied, allowedHsk],
  );

  const duePatterns = useMemo(
    () => countDueGrammarPatterns(studied, allowedHsk),
    [studied, allowedHsk],
  );

  // One result summary for the toolbar's right end (was a caption beside
  // the tabs on desktop only).
  const summaryLine = (
    <>
      {labels.openCount(unlockedCount, planRuleCount, studied)}
      {duePatterns > 0 ? (
        <>
          {' · '}
          <span style={{ color: 'var(--mn-warn)' }}>
            {lang === 'spanish'
              ? `${duePatterns} patrón${duePatterns === 1 ? '' : 'es'} pendiente${duePatterns === 1 ? '' : 's'}`
              : `${duePatterns} pattern${duePatterns === 1 ? '' : 's'} due`}
          </span>
        </>
      ) : null}
    </>
  );

  const resetGrammarFilters = () => {
    setHskFilter('all');
    setGroupFilter('all');
  };

  const closeRule = useCallback(() => setSelectedId(null), []);
  const selected = useMemo(() => {
    if (selectedId) {
      const hit = rows.find((r) => r.id === selectedId);
      if (hit) return hit;
    }
    if (isDesktop) {
      return rows.find((r) => r.unlocked) || rows[0] || null;
    }
    return null;
  }, [selectedId, rows, isDesktop]);

  // Same container as every Knowledge lens: side pane on desktop (always a
  // rule selected, like Meanings), bottom sheet on phones.
  const detailNode = selected ? (
    <KnowledgeDetailShell
      isDesktop={isDesktop}
      eyebrow={`${selected.groupLabel ? `${selected.groupLabel} · ` : ''}HSK ${selected.hsk}`}
      label={selected.title}
      onClose={isDesktop ? null : closeRule}
      testId="grammar-detail"
    >
      <RuleDetail
        rule={selected}
        onStudy={onStudy}
        onPracticeGrammar={onPracticeGrammar}
        labels={labels}
      />
    </KnowledgeDetailShell>
  ) : null;

  return (
    <div
      className="mn-stagger mn-inv mn-grammar"
      data-tour="grammar-rules-map"
      style={{
        padding: isDesktop ? 0 : '0 0 8px',
        minWidth: 0,
        width: '100%',
        height: isDesktop ? '100%' : undefined,
      }}
    >
      <div className="mn-inv-chrome mn-kn-head">
        <PageHeader
          title={onSelectLens
            ? (lang === 'spanish' ? 'Conocimiento' : 'Knowledge')
            : (lang === 'spanish' ? 'Reglas de gramática' : 'Grammar rules')}
          actions={(
            <>
            <KnowledgeTabAction
              label={lang === 'spanish' ? 'Practicar el siguiente patrón' : 'Practise next pattern'}
              onClick={onPracticeGrammar ? () => onPracticeGrammar() : null}
            />
            <HelpTip title={lang === 'spanish' ? 'Reglas de gramática' : 'Grammar rules'}>
                  {lang === 'spanish'
                    ? 'Patrones del chino en lenguaje claro. Los consejos comparan con el español (de España), no con el inglés. Solo se abren reglas de los niveles HSK de tu plan; dentro de cada nivel, según las palabras que hayas estudiado.'
                    : 'Core patterns from standard Chinese grammars, in plain language. Tips compare Chinese with your app language. Only rules for HSK levels in your study plan unlock; within a level, they open as your studied-word count grows.'}
            </HelpTip>
            </>
          )}
        />
        {onSelectLens ? (
          <div className="mn-inv-title-row">
            <KnowledgeLenses active="grammar" onSelect={onSelectLens} />
          </div>
        ) : null}
        {/* Two independent axes (ui-filters): Level + Topic, AND-composed.
            Same toolbar strip + control height as the other lenses. */}
        <div className={isDesktop ? 'mn-inv-toolbar' : 'mn-inv-toolbar-compact'}>
          <FilterSelect
            id="mn-grammar-hsk-filter"
            ariaLabel={lang === 'spanish' ? 'Nivel' : 'Level'}
            value={String(hskFilter)}
            onChange={(v) => setHskFilter(v === 'all' ? 'all' : Number(v))}
            options={hskOptions}
            style={isDesktop ? undefined : { flex: '1 1 0', maxWidth: 'none' }}
          />
          <FilterSelect
            id="mn-grammar-topic-filter"
            ariaLabel={lang === 'spanish' ? 'Tema' : 'Topic'}
            value={groupFilter}
            onChange={setGroupFilter}
            options={topicOptions}
            style={isDesktop ? undefined : { flex: '1 1 0', maxWidth: 'none' }}
          />
          {isDesktop && <span className="mn-inv-count">{summaryLine}</span>}
        </div>
        {!isDesktop && (
          <div className="mn-inv-count" style={{ marginTop: 8 }}>{summaryLine}</div>
        )}
      </div>

      <div className={`mn-inv-body mn-grammar-body${isDesktop && selected ? ' mn-kd-split' : ''}`}>
        <div className="mn-grammar-list">
          {rows.length === 0 ? (
            <div className="mn-inv-empty" data-testid="grammar-empty">
              <div className="mn-inv-empty-title">
                {lang === 'spanish' ? 'Nada en este recorte' : 'Nothing in this slice'}
              </div>
              <p className="mn-inv-empty-body">
                {lang === 'spanish'
                  ? 'Estos filtros ocultan todas las reglas ahora mismo. Amplía Nivel y Tema para ver el mapa.'
                  : 'These filters hide every rule right now. Widen Level and Topic to see the map again.'}
              </p>
              <button
                type="button"
                className="mn-cta"
                data-testid="grammar-show-all"
                onClick={resetGrammarFilters}
                style={{ height: 40 }}
              >
                {lang === 'spanish' ? 'Mostrar todas las reglas' : 'Show all rules'}
              </button>
            </div>
          ) : (
            <div className="mn-grammar-list-inner">
              {sections.map((sec) => {
                const collapsed = showSectionHeads && collapsedGroups.has(sec.id);
                const bodyId = `mn-grammar-section-body-${sec.id}`;
                return (
                <section key={sec.id} className="mn-grammar-section">
                  {showSectionHeads && (
                    <button
                      type="button"
                      className="mn-grammar-section-head"
                      onClick={() => toggleGroup(sec.id)}
                      aria-expanded={!collapsed}
                      aria-controls={bodyId}
                    >
                      <svg className="mn-grammar-section-chev" width="8" height="11" viewBox="0 0 8 12" fill="none" aria-hidden="true">
                        <path d="M2 1.5 6.5 6 2 10.5" stroke="currentColor" strokeWidth="1.6"
                              strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span className="mn-grammar-section-headtext">
                        <span className="mn-grammar-section-title">{sec.label}</span>
                        <span className="mn-grammar-section-blurb">{sec.blurb}</span>
                      </span>
                      <span className="mn-grammar-section-count">{sec.rules.length}</span>
                    </button>
                  )}
                  {!collapsed && (
                  <div className="mn-grammar-section-body" id={bodyId}>
                  {sec.rules.map((r) => {
                    const active = selected?.id === r.id;
                    const state = ruleState(r);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        className={`mn-grammar-chip${active ? ' is-active' : ''}${r.unlocked ? '' : ' is-locked'}`}
                        aria-current={active ? 'true' : undefined}
                        onClick={() => setSelectedId(r.id)}
                      >
                        <RuleStatusIcon state={state} />
                        <span className="mn-grammar-chip-text">
                          <span className="mn-grammar-chip-title">{r.title}</span>
                          <span className="mn-grammar-chip-sub">
                            {r.unlocked
                              ? (r.unlockedByMastery
                                ? (lang === 'spanish' ? 'Por práctica · ' : 'From practice · ')
                                : '')
                                + (r.strength === 'refresh'
                                ? (lang === 'spanish' ? 'Repasar · ' : 'Refresh · ') + r.pattern
                                : r.strength === 'learned'
                                  ? (lang === 'spanish' ? 'Aprendido · ' : 'Learned · ') + r.pattern
                                  : r.strength === 'learning'
                                    ? (lang === 'spanish' ? 'En progreso · ' : 'Learning · ') + r.pattern
                                    : r.pattern)
                              : r.lockedByLevel
                                ? labels.opensAtHsk(r.hsk)
                                : labels.opensAfter(r.wordsRequired)}
                          </span>
                        </span>
                        {hskFilter === 'all' && (
                          <span className="mn-grammar-chip-hsk">HSK {r.hsk}</span>
                        )}
                      </button>
                    );
                  })}
                  </div>
                  )}
                </section>
                );
              })}
            </div>
          )}
        </div>

        {isDesktop && detailNode}
      </div>
      {!isDesktop && detailNode}
    </div>
  );
}

// locked → lock · open but never practised → hollow ring · seen/learning →
// tint ring with a centre dot · learned → green check · refresh → amber ring.
function ruleState(r) {
  if (!r.unlocked) return 'locked';
  if (r.strength === 'learned') return 'learned';
  if (r.strength === 'refresh') return 'refresh';
  if (r.strength === 'learning' || r.strength === 'seen') return 'learning';
  return 'open';
}

const RULE_STATE_LABEL = {
  locked: 'Locked',
  open: 'Not started',
  learning: 'Learning',
  refresh: 'To refresh',
  learned: 'Learned',
};

function RuleStatusIcon({ state }) {
  const label = RULE_STATE_LABEL[state];
  return (
    <span className={`mn-grammar-status is-${state}`} role="img" aria-label={label} title={label}>
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        {state === 'locked' ? (
          <>
            <rect x="4.5" y="8" width="9" height="6.5" rx="1.6" fill="currentColor" />
            <path d="M6.5 8V6.2a2.5 2.5 0 0 1 5 0V8" stroke="currentColor" strokeWidth="1.5" />
          </>
        ) : state === 'learned' ? (
          <>
            <circle cx="9" cy="9" r="7.5" fill="currentColor" />
            <path d="M5.6 9.2l2.2 2.2 4.4-4.6" stroke="var(--mn-surface)" strokeWidth="1.8"
                  strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <circle cx="9" cy="9" r="6.75" stroke="currentColor" strokeWidth="1.5" />
            {state !== 'open' && <circle cx="9" cy="9" r="3" fill="currentColor" />}
          </>
        )}
      </svg>
    </span>
  );
}

// Ladder for a rule: the same Not yet → Seen → Learning → Learned words as the
// other lenses; To refresh and Locked are labels on top of a ladder colour.
function ruleLadder(state, strength) {
  if (state === 'locked') return { level: 'unseen', label: 'Locked' };
  if (state === 'learned') return { level: 'trained', label: null };
  if (state === 'refresh') return { level: 'exposed', label: 'To refresh' };
  if (state === 'learning') {
    return strength === 'seen' ? { level: 'exposed', label: null } : { level: 'learning', label: null };
  }
  return { level: 'unseen', label: null };
}

function RuleDetail({ rule, onStudy, onPracticeGrammar, labels }) {
  const { t } = useUiLanguage();
  // Examples sit behind the "Examples" secondary so the primary stays above
  // the fold; reset per rule.
  const [examplesFor, setExamplesFor] = useState(null);
  if (!rule) return null;
  const locked = !rule.unlocked;
  const examplesOpen = examplesFor === rule.id;
  const examples = Array.isArray(rule.examples) ? rule.examples : [];
  const firstZh = examples.find((ex) => ex.zh)?.zh || null;
  const ladder = ruleLadder(ruleState(rule), rule.strength);
  const statusDetail = locked
    ? (rule.lockedByLevel ? labels.opensAtHsk(rule.hsk) : labels.opensAfter(rule.wordsRequired))
    : rule.strength === 'learned'
      ? t('earned in Study')
      : (rule.strength === 'learning' || rule.strength === 'refresh')
        ? t('practised in Study')
        : rule.strength === 'seen'
          ? t('met, not practised yet')
          : t('not practised yet');
  const lead = (
    <>
      <h2 className="mn-grammar-detail-title">{rule.title}</h2>

      {!locked && (
        <div className="mn-grammar-pattern" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
            <span className="mn-eyebrow">{labels.pattern}</span>
            <span className="mn-grammar-pattern-text">{rule.pattern}</span>
          </span>
          {firstZh && <ListenButton onClick={() => speakSentence(firstZh)} label="Listen to an example" />}
        </div>
      )}

      <KnowledgeStatusLine
        level={ladder.level}
        domain="meanings"
        label={ladder.label}
        detail={statusDetail}
        testId="grammar-status"
      />

      {locked ? (
        <div className="mn-grammar-detail-locked">
          {!rule.lockedByLevel && onStudy && (
            <KnowledgeActions primary={{ label: labels.studyNow, onClick: () => onStudy(), testId: 'grammar-study-now' }} />
          )}
          <p className="mn-grammar-detail-prose is-quiet">
            {rule.lockedByLevel ? labels.lockedByLevelBody : labels.lockedBody}
          </p>
        </div>
      ) : (
        <KnowledgeActions
            primary={onPracticeGrammar ? {
              label: t('Practise this pattern'),
              // One-rule sitting (grammarRuleSession.js); the rule id travels
              // as onPracticeGrammar({ ruleId }) → MinimalApp → Study's ruleId.
              // Locked rules never reach here: they show the lock reason instead.
              onClick: () => onPracticeGrammar({ ruleId: rule.id }),
              testId: 'grammar-practise',
            } : null}
            secondary={[examples.length > 0 && {
              key: 'examples',
              label: t('Examples'),
              onClick: () => setExamplesFor(examplesOpen ? null : rule.id),
              active: examplesOpen,
              expandable: true,
              testId: 'grammar-examples-btn',
            }]}
          />
      )}
    </>
  );

  const reference = locked ? null : (
        <>
          {examplesOpen && (
            <div className="mn-grammar-examples" data-testid="grammar-examples" style={{ marginBottom: 14 }}>
              {examples.map((ex, i) => (
                <button
                  key={i}
                  type="button"
                  className="mn-grammar-example mn-pressable"
                  onClick={() => ex.zh && speakSentence(ex.zh)}
                  aria-label={ex.zh ? `Play: ${ex.zh}` : undefined}
                >
                  <span className="mn-hanzi" style={{ fontSize: 17, lineHeight: 1.35 }}>{ex.zh}</span>
                  {ex.py && (
                    <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
                      {ex.py}
                    </span>
                  )}
                  {(ex.gloss || ex.en) && (
                    <span style={{ fontSize: 13, color: 'var(--mn-text-3)', lineHeight: 1.4 }}>
                      {ex.gloss || ex.en}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          <div className="mn-grammar-detail-label">{labels.whatItDoes}</div>
          <p className="mn-grammar-detail-prose is-quiet">{rule.function}</p>

          <div className="mn-grammar-detail-label">{labels.tip}</div>
          <p className="mn-grammar-detail-prose">{rule.tip}</p>
        </>
  );

  return <KnowledgeColumns lead={lead} reference={reference} />;
}
