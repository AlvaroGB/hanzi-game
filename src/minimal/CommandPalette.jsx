import { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_VOCAB as vocabAll } from '../constants/vocabData.js';
import { speak } from './audio.js';
import Kbd from './keyboard/Kbd.jsx';
import { SHOW_SOUNDS_SECTION } from './sectionFlags.js';

// Stay within the app's stated HSK 1–3 scope
const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);

// Spotlight-style command palette. Activated by ⌘K / Ctrl+K, dismissed by Esc.
// Results blend two domains: quick-actions (Start study, Open Meanings, etc.)
// followed by vocab matches by hanzi / pinyin / english.

export default function CommandPalette({
  open,
  onClose,
  onAction,         // (action: string) => void  — keys: 'study' | 'weak' | 'bloom' | 'tones' | 'sounds' | 'library' | 'tales' | 'teahouse' | 'stats' | 'settings'
  onPickWord,       // (word) => void
  weakCount = 0,    // when > 0, surfaces a "Review weak words" action
  isAdmin = false,  // admin-only: surfaces the "Teacher mode" action
  onShowShortcuts,  // opens the `?` keyboard-shortcuts overlay
}) {
  const [q, setQ] = useState('');
  const [hover, setHover] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Reset when reopened
  useEffect(() => {
    if (open) {
      setQ('');
      setHover(0);
      // delay focus so the input exists in DOM
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // Each action carries an accent (a skill-palette token, so the chips stay
  // consistent with the rest of the app) and an `accentHint` flag for glyphs
  // that read as symbols rather than hanzi (so we don't force the hanzi font).
  const ACTIONS = useMemo(() => ([
    { key: 'study',    label: 'Start study session',  hint: 'Smart Mix', icon: '◐', accent: 'var(--mn-tint)', symbol: true },
    ...(weakCount > 0
      ? [{ key: 'weak', label: 'Review weak meanings', hint: `${weakCount} need work`, icon: '!', accent: 'var(--mn-skill-production)', symbol: true }]
      : []),
    { key: 'bloom',    label: 'Sentence Bloom',        hint: 'Grow a sentence aloud', icon: '长', accent: 'var(--mn-skill-recall)' },
    { key: 'tones',      label: 'Tone gym',              hint: 'Ear training — tones & sounds', icon: '耳', accent: 'var(--mn-skill-phonetics)' },
    // Sounds: a normal entry when the section is shown; otherwise a discreet,
    // search-only "Sound map" (absent from the empty-query list).
    SHOW_SOUNDS_SECTION
      ? { key: 'sounds', label: 'Open Sounds', hint: 'Sound map, tones & contrasts', icon: '声', accent: 'var(--mn-skill-phonetics)' }
      : { key: 'sounds', label: 'Sound map', hint: 'Initials, finals & tones reference', icon: '声', accent: 'var(--mn-skill-phonetics)', searchOnly: true },
    { key: 'characters', label: 'Open Characters',       hint: 'Frequency grid & reading coverage', icon: '字', accent: 'var(--mn-skill-writing)' },
    { key: 'library',    label: 'Open Meanings',         hint: 'Browse all meanings', icon: '词', accent: 'var(--mn-skill-reading)' },
    { key: 'grammar',    label: 'Open Grammar rules',    hint: 'HSK patterns that unlock as you study', icon: '法', accent: 'var(--mn-skill-reading)' },
    { key: 'tales',      label: 'Open Tales',            hint: 'Short stories', icon: '书', accent: 'var(--mn-skill-phonetics)' },
    { key: 'teahouse', label: 'Open Tea House',        hint: 'Chat with Yun', icon: '茶', accent: 'var(--mn-skill-listening)' },
    { key: 'stats',    label: 'Open Progress',         hint: 'Heatmap & mastery', icon: '◔', accent: 'var(--mn-tint)', symbol: true },
    { key: 'settings', label: 'Settings',              hint: 'Theme, daily goal', icon: '⚙', accent: 'var(--mn-text-3)', symbol: true },
    { key: 'feedback', label: 'Send feedback',         hint: 'Bugs, ideas, notes', icon: '💬', accent: 'var(--mn-text-3)', symbol: true },
    ...(isAdmin
      ? [
          { key: 'admin', label: 'Admin dashboard', hint: 'Users and licenses', icon: '管', accent: 'var(--mn-skill-production)' },
          { key: 'teacher', label: 'Teacher mode', hint: 'Manage your classes and students', icon: '师', accent: 'var(--mn-skill-writing)' },
        ]
      : []),
  ]), [weakCount, isAdmin]);

  const results = useMemo(() => {
    const query = q.trim();
    if (!query) {
      return { actions: ACTIONS.filter((a) => !a.searchOnly), words: [] };
    }
    const n = query.toLowerCase();
    // Action match
    const actMatch = ACTIONS.filter(a =>
      a.label.toLowerCase().includes(n) || a.hint.toLowerCase().includes(n)
    );
    // Word match — limit for perf
    const words = [];
    for (const w of vocab) {
      if (
        w.hanzi.includes(query) ||
        w.pinyin.toLowerCase().includes(n) ||
        w.english.toLowerCase().includes(n)
      ) {
        words.push(w);
        if (words.length >= 30) break;
      }
    }
    return { actions: actMatch, words };
  }, [q, ACTIONS]);

  // Build a flat ordered list for keyboard nav
  const flatItems = useMemo(() => {
    const arr = [];
    for (const a of results.actions) arr.push({ type: 'action', value: a });
    for (const w of results.words) arr.push({ type: 'word', value: w });
    return arr;
  }, [results]);

  // Reset the keyboard highlight whenever the result set changes — not just when
  // its length changes. Two different queries can yield the same number of
  // results, and keeping a stale hover index there lets Enter open an item the
  // user isn't visibly hovering. `flatItems` is memoised on the results, so its
  // identity changes exactly when the visible list does.
  useEffect(() => { setHover(0); }, [q, flatItems]);

  const choose = (item) => {
    if (!item) return;
    if (item.type === 'action') {
      onAction?.(item.value.key);
    } else {
      onPickWord?.(item.value);
    }
    onClose?.();
  };

  // Keyboard: arrows / Enter
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose?.(); return; }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHover(h => Math.min(flatItems.length - 1, h + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHover(h => Math.max(0, h - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(flatItems[hover]);
    }
  };

  // Scroll hover into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-i="${hover}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [hover]);

  if (!open) return null;

  let runningIndex = 0;
  return (
    <div
      className="mn-cmdk-backdrop"
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        // Plain dim is the fallback; the blur layers on where supported. A
        // slightly darker base keeps the palette floating even without blur.
        background: 'rgba(0,0,0,0.44)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: 'min(15vh, 120px) 16px 16px',
      }}
    >
      <div
        className="mn-cmdk-panel"
        onClick={e => e.stopPropagation()}
        onKeyDown={onKeyDown}
        style={{
          width: '100%', maxWidth: 580,
          background: 'var(--mn-surface)',
          borderRadius: 16,
          boxShadow: 'var(--mn-shadow-3)',
          overflow: 'hidden',
          transformOrigin: 'center top',
          maxHeight: '70vh', display: 'flex', flexDirection: 'column',
        }}
      >
        {/* Search input */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '14px 18px',
          borderBottom: '0.5px solid var(--mn-divider)',
        }}>
          <svg width="18" height="18" viewBox="0 0 14 14" fill="none" style={{ color: 'var(--mn-text-3)' }}>
            <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search words or jump to…"
            style={{ flex: 1, height: 28, fontSize: 17, fontWeight: 400 }}
          />
          <span className="mn-pill" style={{ fontSize: 12, fontFamily: 'var(--mn-font-mono)' }}>esc</span>
        </div>

        {/* Results */}
        <div ref={listRef} style={{ overflowY: 'auto', padding: '8px 0' }}>
          {results.actions.length > 0 && (
            <Section title="Quick actions">
              {results.actions.map((a) => {
                const i = runningIndex++;
                return (
                  <Row
                    key={a.key}
                    dataI={i}
                    active={i === hover}
                    accent={a.accent}
                    onClick={() => choose({ type: 'action', value: a })}
                    onMouseEnter={() => setHover(i)}
                    icon={<div style={{
                      width: 28, height: 28, borderRadius: 7,
                      background: `color-mix(in oklab, ${a.accent} 15%, transparent)`,
                      color: a.accent,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 14, fontWeight: 500, flexShrink: 0,
                      fontFamily: a.symbol ? 'inherit' : 'var(--mn-font-hanzi)',
                    }}>{a.icon}</div>}
                    title={a.label}
                    sub={a.hint}
                    trailing={null}
                  />
                );
              })}
            </Section>
          )}

          {results.words.length > 0 && (
            <Section title={q ? `Words · ${results.words.length} match${results.words.length === 1 ? '' : 'es'}` : 'Words'}>
              {results.words.map((w) => {
                const i = runningIndex++;
                return (
                  <Row
                    key={w.id}
                    dataI={i}
                    active={i === hover}
                    accent="var(--mn-tint)"
                    onClick={() => choose({ type: 'word', value: w })}
                    onMouseEnter={() => setHover(i)}
                    icon={<span className="mn-hanzi" style={{
                      fontSize: 22, lineHeight: '28px', height: 28,
                      minWidth: 28, textAlign: 'center', flexShrink: 0,
                      display: 'inline-block',
                    }}>{w.hanzi}</span>}
                    title={<>
                      <span className="mn-mono" style={{ fontSize: 13, color: 'var(--mn-text-2)', marginRight: 8 }}>
                        <Highlight text={w.pinyin} q={q} />
                      </span>
                      <span style={{ fontSize: 14 }}><Highlight text={w.english} q={q} /></span>
                    </>}
                    sub={null}
                    trailing={
                      <button
                        onClick={(e) => { e.stopPropagation(); speak(w.hanzi); }}
                        className="mn-pill"
                        style={{ fontSize: 12, padding: '1px 9px', height: 22 }}
                        aria-label={`Play ${w.hanzi}`}
                      >
                        {w.hsk === 0 ? 'Extra' : `HSK ${w.hsk}`}
                      </button>
                    }
                  />
                );
              })}
            </Section>
          )}

          {flatItems.length === 0 && (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--mn-text-2)' }}>
              No matches for &ldquo;{q}&rdquo;
            </div>
          )}
        </div>

        {/* Footer hint bar — keyboard-only affordances, so desktop-only */}
        <div className="mn-cmdk-footer" style={{
          padding: '8px 18px',
          borderTop: '0.5px solid var(--mn-divider)',
          gap: 14, alignItems: 'center',
          fontSize: 12, color: 'var(--mn-text-3)',
        }}>
          <span><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
          <span><Kbd>↵</Kbd> open</span>
          <span><Kbd>esc</Kbd> close</span>
          {onShowShortcuts && (
            <button
              onClick={onShowShortcuts}
              className="mn-pressable"
              style={{
                marginLeft: 'auto', display: 'inline-flex', alignItems: 'center',
                background: 'transparent', color: 'var(--mn-text-3)', fontSize: 12,
              }}
            ><Kbd>?</Kbd> shortcuts</button>
          )}
        </div>
      </div>
    </div>
  );
}

// Wrap the first case-insensitive occurrence of `q` in `text` with a tinted
// <mark>, Spotlight-style. Returns the plain string when there's no match.
function Highlight({ text, q }) {
  const s = String(text ?? '');
  const query = (q || '').trim();
  if (!query) return s;
  const i = s.toLowerCase().indexOf(query.toLowerCase());
  if (i < 0) return s;
  return (
    <>
      {s.slice(0, i)}
      <mark style={{
        background: 'color-mix(in oklab, var(--mn-tint) 22%, transparent)',
        color: 'inherit', borderRadius: 3, padding: '0 1px',
      }}>{s.slice(i, i + query.length)}</mark>
      {s.slice(i + query.length)}
    </>
  );
}

function Section({ title, children }) {
  return (
    <div>
      <div style={{
        padding: '6px 18px 4px', fontSize: 12, fontWeight: 600,
        color: 'var(--mn-text-3)', letterSpacing: '0.04em', textTransform: 'uppercase',
      }}>{title}</div>
      <div>{children}</div>
    </div>
  );
}

function Row({ icon, title, sub, trailing, active, accent = 'var(--mn-tint)', onClick, onMouseEnter, dataI }) {
  // A div (not a <button>) so the trailing HSK/play control — itself a real
  // <button> — can nest without an invalid-DOM warning. Keyboard nav lives on
  // the panel, so the row only needs pointer + role semantics.
  return (
    <div
      role="button"
      data-i={dataI}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      style={{
        position: 'relative',
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '8px 18px', width: '100%',
        background: active ? 'var(--mn-selection-bg)' : 'transparent',
        border: `1px solid ${active ? 'var(--mn-selection-border)' : 'transparent'}`,
        borderRadius: 8,
        boxShadow: 'none',
        boxSizing: 'border-box',
        color: 'var(--mn-text)',
        textAlign: 'left', cursor: 'pointer',
        transition: 'background 100ms ease, border-color 100ms ease',
      }}
    >
      {/* Leading accent bar — absolutely positioned so it never shifts the row */}
      <span
        aria-hidden
        style={{
          position: 'absolute', left: 0, top: 6, bottom: 6, width: 3,
          borderRadius: '0 3px 3px 0',
          background: accent,
          opacity: 0,
          transform: 'scaleY(0.4)',
          transformOrigin: 'center',
          transition: 'opacity 100ms ease, transform 100ms ease',
        }}
      />
      {icon}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
        {sub && <div className="mn-caption" style={{ fontSize: 12 }}>{sub}</div>}
      </div>
      {trailing}
    </div>
  );
}
