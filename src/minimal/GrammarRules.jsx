// ── Grammar rules inventory ──────────────────────────────────────────────────
// Fourth Knowledge primitive: progressive HSK topic rules. Tips compare Chinese
// to the learner's app language (English or Castilian Spanish).

import { useEffect, useMemo, useState } from 'react';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import {
  GRAMMAR_GROUPS,
  grammarGroupLabels,
  groupGrammarRules,
} from '../constants/grammarGroups.js';
import { getItemsStudied } from './data.js';
import HelpTip from './HelpTip.jsx';
import KnowledgeLenses from './KnowledgeLenses.jsx';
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
    { value: 'all', label: labels.filterAll },
    { value: '1', label: labels.filterHsk(1) },
    { value: '2', label: labels.filterHsk(2) },
    { value: '3', label: labels.filterHsk(3) },
  ], [labels]);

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

  const resetGrammarFilters = () => {
    setHskFilter('all');
    setGroupFilter('all');
  };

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
      <div className="mn-inv-chrome" style={{ padding: isDesktop ? 0 : '12px 20px 0' }}>
        <div style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 14px',
          marginBottom: 8,
        }}>
          {onSelectLens ? (
            <KnowledgeLenses
              active="grammar"
              onSelect={onSelectLens}
              trailing={(
                <HelpTip title={lang === 'spanish' ? 'Reglas de gramática' : 'Grammar rules'}>
                  {lang === 'spanish'
                    ? 'Patrones del chino en lenguaje claro. Los consejos comparan con el español (de España), no con el inglés. Solo se abren reglas de los niveles HSK de tu plan; dentro de cada nivel, según las palabras que hayas estudiado.'
                    : 'Core patterns from standard Chinese grammars, in plain language. Tips compare Chinese with your app language. Only rules for HSK levels in your study plan unlock; within a level, they open as your studied-word count grows.'}
                </HelpTip>
              )}
            />
          ) : (
            <div className="mn-display" style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              fontSize: isDesktop ? 28 : undefined,
            }}>
              {lang === 'spanish' ? 'Reglas de gramática' : 'Grammar rules'}
              <HelpTip title={lang === 'spanish' ? 'Reglas de gramática' : 'Grammar rules'}>
                {lang === 'spanish'
                  ? 'Patrones del chino en lenguaje claro. Los consejos comparan con el español (de España), no con el inglés. Solo se abren reglas de los niveles HSK de tu plan; dentro de cada nivel, según las palabras que hayas estudiado.'
                  : 'Core patterns from standard Chinese grammars, in plain language. Tips compare Chinese with your app language. Only rules for HSK levels in your study plan unlock; within a level, they open as your studied-word count grows.'}
              </HelpTip>
            </div>
          )}
          <span className="mn-callout" style={{ color: 'var(--mn-text-3)', fontSize: 13 }}>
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
          </span>
        </div>
        <div
          className="mn-grammar-filters"
          style={{ marginBottom: isDesktop ? 4 : 10 }}
        >
          <div className="mn-grammar-filter-field">
            <label className="mn-caption" htmlFor="mn-grammar-hsk-filter">
              {lang === 'spanish' ? 'Nivel' : 'Level'}
            </label>
            <select
              id="mn-grammar-hsk-filter"
              className="mn-grammar-filter"
              value={String(hskFilter)}
              onChange={(e) => {
                const v = e.target.value;
                setHskFilter(v === 'all' ? 'all' : Number(v));
              }}
            >
              {hskOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div className="mn-grammar-filter-field">
            <label className="mn-caption" htmlFor="mn-grammar-topic-filter">
              {lang === 'spanish' ? 'Tema' : 'Topic'}
            </label>
            <select
              id="mn-grammar-topic-filter"
              className="mn-grammar-filter"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
            >
              {topicOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="mn-inv-body mn-grammar-body">
        <div className="mn-grammar-list">
          {rows.length === 0 ? (
            <div
              data-testid="grammar-empty"
              style={{ padding: '28px 16px 8px', textAlign: 'center', maxWidth: 400, margin: '0 auto' }}
            >
              <div className="mn-title-1" style={{ fontSize: 18, marginBottom: 8 }}>
                {lang === 'spanish' ? 'Nada en este recorte' : 'Nothing in this slice'}
              </div>
              <p className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 16, lineHeight: 1.5 }}>
                {lang === 'spanish'
                  ? 'Estos filtros ocultan todas las reglas ahora mismo. Amplía Nivel y Tema para ver el mapa.'
                  : 'These filters hide every rule right now. Widen Level and Topic to see the map again.'}
              </p>
              <button
                type="button"
                className="mn-cta"
                data-testid="grammar-show-all"
                onClick={resetGrammarFilters}
                style={{ height: 40, minWidth: 160, fontSize: 14 }}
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
                <div key={sec.id} className="mn-grammar-section">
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
                    </button>
                  )}
                  {!collapsed && (
                  <div className="mn-grammar-section-body" id={bodyId}>
                  {sec.rules.map((r) => {
                    const active = selected?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        className={`mn-grammar-chip mn-pressable${active ? ' is-active' : ''}${r.unlocked ? '' : ' is-locked'}`}
                        onClick={() => setSelectedId(r.id)}
                      >
                        <span className="mn-grammar-chip-badge" aria-hidden="true">
                          {r.unlocked ? r.hsk : '·'}
                        </span>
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
                                ? labels.hskLevelShort(r.hsk)
                                : labels.wordsPlus(r.wordsRequired)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  </div>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>

        {(isDesktop || selected) && selected && (
          <aside className="mn-grammar-detail">
            {!isDesktop && (
              <button
                type="button"
                className="mn-pill mn-pressable"
                onClick={() => setSelectedId(null)}
                style={{ marginBottom: 10 }}
              >
                {labels.back}
              </button>
            )}
            <RuleDetail
              rule={selected}
              onStudy={onStudy}
              onPracticeGrammar={onPracticeGrammar}
              labels={labels}
            />
          </aside>
        )}
      </div>
    </div>
  );
}

function RuleDetail({ rule, onStudy, onPracticeGrammar, labels }) {
  if (!rule) return null;
  const locked = !rule.unlocked;
  return (
    <div className="mn-card-lg" style={{
      padding: '18px 18px 20px',
      opacity: locked ? 0.9 : 1,
    }}>
      <div className="mn-eyebrow" style={{ marginBottom: 6 }}>
        {rule.groupLabel ? `${rule.groupLabel} · ` : ''}HSK {rule.hsk}
        {locked ? ` · ${labels.locked}` : ''}
      </div>
      <div style={{
        fontSize: 18, fontWeight: 700, lineHeight: 1.3, color: 'var(--mn-text)',
        marginBottom: 10,
      }}>
        {rule.title}
      </div>

      {locked ? (
        <div style={{
          padding: '12px 14px', borderRadius: 12, marginBottom: 14,
          background: 'var(--mn-surface-2)',
          border: '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
        }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
            {rule.lockedByLevel
              ? labels.opensAtHsk(rule.hsk)
              : labels.opensAfter(rule.wordsRequired)}
          </div>
          <div className="mn-callout" style={{ color: 'var(--mn-text-3)', fontSize: 13, lineHeight: 1.4 }}>
            {rule.lockedByLevel ? labels.lockedByLevelBody : labels.lockedBody}
          </div>
          {!rule.lockedByLevel && onStudy && (
            <button
              type="button"
              className="mn-cta"
              style={{ width: '100%', height: 40, fontSize: 14, marginTop: 12 }}
              onClick={() => onStudy()}
            >
              {labels.studyNow}
            </button>
          )}
        </div>
      ) : (
        <>
          <div style={{
            padding: '10px 12px', borderRadius: 12, marginBottom: 12,
            background: 'color-mix(in oklab, var(--mn-tint) 8%, var(--mn-surface-2))',
            border: '0.5px solid color-mix(in oklab, var(--mn-tint) 22%, transparent)',
          }}>
            <div className="mn-eyebrow" style={{ marginBottom: 4, color: 'var(--mn-tint)' }}>
              {labels.pattern}
            </div>
            <div style={{
              fontFamily: 'var(--mn-font-mono)', fontSize: 14, fontWeight: 600,
              color: 'var(--mn-text)', lineHeight: 1.4,
            }}>
              {rule.pattern}
            </div>
          </div>

          <div className="mn-section-head" style={{ padding: 0, marginBottom: 6, fontSize: 12 }}>
            {labels.whatItDoes}
          </div>
          <div style={{ fontSize: 14, color: 'var(--mn-text-2)', lineHeight: 1.45, marginBottom: 14 }}>
            {rule.function}
          </div>

          <div className="mn-section-head" style={{ padding: 0, marginBottom: 6, fontSize: 12 }}>
            {labels.tip}
          </div>
          <div style={{ fontSize: 14, color: 'var(--mn-text)', lineHeight: 1.5, marginBottom: 16 }}>
            {rule.tip}
          </div>

          {Array.isArray(rule.examples) && rule.examples.length > 0 && (
            <>
              <div className="mn-section-head" style={{ padding: 0, marginBottom: 8, fontSize: 12 }}>
                {labels.examples}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {rule.examples.map((ex, i) => (
                  <button
                    key={i}
                    type="button"
                    className="mn-pressable"
                    onClick={() => ex.zh && speakSentence(ex.zh)}
                    aria-label={ex.zh ? `Play: ${ex.zh}` : undefined}
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                      gap: 3, width: '100%', textAlign: 'left',
                      padding: '10px 12px', borderRadius: 12,
                      background: 'var(--mn-surface-2)',
                      border: '0.5px solid color-mix(in oklab, var(--mn-text) 8%, transparent)',
                      cursor: 'pointer', color: 'inherit',
                    }}
                  >
                    <span className="mn-hanzi" style={{ fontSize: 17, lineHeight: 1.35 }}>{ex.zh}</span>
                    {ex.py && (
                      <span className="mn-mono mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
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
            </>
          )}

          {onPracticeGrammar && (
            <button
              type="button"
              className="mn-cta"
              style={{ width: '100%', height: 44, fontSize: 15, marginTop: 16 }}
              onClick={() => onPracticeGrammar()}
            >
              {labels.practicePatterns}
            </button>
          )}
        </>
      )}
    </div>
  );
}
