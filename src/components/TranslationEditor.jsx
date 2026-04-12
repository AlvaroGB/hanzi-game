import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  UI_LANGUAGE_OPTIONS,
  getEditableUIStrings,
  getUIStringOverrides,
  resetUIStringOverrides,
  setUIStringOverrides,
  subscribeToUIStringOverrides,
} from '../utils/i18n.js';

export default function TranslationEditor({ isOpen, onClose, initialLanguage = 'en', onChange }) {
  const [activeLanguage, setActiveLanguage] = useState(initialLanguage);
  const [search, setSearch] = useState('');
  const [draftOverrides, setDraftOverrides] = useState(() => getUIStringOverrides());
  const [saveState, setSaveState] = useState('saved');
  const saveTimerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveLanguage(initialLanguage);
  }, [initialLanguage, isOpen]);

  useEffect(() => {
    setDraftOverrides(getUIStringOverrides());
    return subscribeToUIStringOverrides((overrides) => {
      setDraftOverrides({
        en: { ...(overrides?.en || {}) },
        spanish: { ...(overrides?.spanish || {}) },
      });
    });
  }, []);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  const entries = useMemo(() => {
    const baseEntries = getEditableUIStrings(activeLanguage);
    const query = search.trim().toLowerCase();
    const langOverrides = draftOverrides[activeLanguage === 'spanish' ? 'spanish' : 'en'] || {};
    return baseEntries
      .map((entry) => ({
        ...entry,
        value: langOverrides[entry.key] ?? entry.baseValue,
      }))
      .filter((entry) => {
        if (!query) return true;
        return entry.key.toLowerCase().includes(query) || entry.value.toLowerCase().includes(query);
      });
  }, [activeLanguage, draftOverrides, search]);

  const scheduleSave = (nextOverrides) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveState('saving');
    saveTimerRef.current = setTimeout(() => {
      setUIStringOverrides(nextOverrides);
      setSaveState('saved');
      onChange?.();
      saveTimerRef.current = null;
    }, 180);
  };

  const handleValueChange = (key, value) => {
    const normalizedLang = activeLanguage === 'spanish' ? 'spanish' : 'en';
    const nextOverrides = {
      en: { ...(draftOverrides.en || {}) },
      spanish: { ...(draftOverrides.spanish || {}) },
    };
    const baseEntry = getEditableUIStrings(activeLanguage).find((entry) => entry.key === key);
    const baseValue = baseEntry?.baseValue ?? key;
    if (!value || value === baseValue) delete nextOverrides[normalizedLang][key];
    else nextOverrides[normalizedLang][key] = value;
    setDraftOverrides(nextOverrides);
    scheduleSave(nextOverrides);
  };

  const handleResetLanguage = () => {
    const normalizedLang = activeLanguage === 'spanish' ? 'spanish' : 'en';
    const nextOverrides = {
      en: { ...(draftOverrides.en || {}) },
      spanish: { ...(draftOverrides.spanish || {}) },
    };
    nextOverrides[normalizedLang] = {};
    setDraftOverrides(nextOverrides);
    resetUIStringOverrides(activeLanguage);
    setSaveState('saved');
    onChange?.();
  };

  const handleCopyJson = async () => {
    const payload = JSON.stringify(getUIStringOverrides(), null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      setSaveState('copied');
      window.setTimeout(() => setSaveState('saved'), 1200);
    } catch {}
  };

  const handleImportJson = () => {
    const incoming = window.prompt('Paste translation override JSON');
    if (!incoming) return;
    try {
      const parsed = JSON.parse(incoming);
      const nextOverrides = {
        en: typeof parsed.en === 'object' && parsed.en ? parsed.en : {},
        spanish: typeof parsed.spanish === 'object' && parsed.spanish ? parsed.spanish : {},
      };
      setDraftOverrides(nextOverrides);
      setUIStringOverrides(nextOverrides);
      setSaveState('saved');
      onChange?.();
    } catch {
      window.alert('Invalid JSON');
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center"
      style={{ background: 'rgba(10,8,6,0.82)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <div
        className="w-[min(960px,94vw)] h-[min(88dvh,760px)] rounded-2xl overflow-hidden border"
        style={{ background: '#120e0b', borderColor: 'rgba(212,196,160,0.16)', boxShadow: '0 16px 64px rgba(0,0,0,0.45)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'rgba(212,196,160,0.10)' }}>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-[0.22em]" style={{ color: '#f0e6d3' }}>Text Editor</h2>
            <p className="text-[11px]" style={{ color: 'rgba(212,196,160,0.55)' }}>Local-only copy overrides for internal use</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-[0.16em]" style={{ color: saveState === 'saving' ? '#fbbf24' : '#7dd3fc' }}>
              {saveState === 'saving' ? 'Saving' : saveState === 'copied' ? 'Copied' : 'Saved'}
            </span>
            <button onClick={onClose} className="w-8 h-8 rounded-full" style={{ background: 'rgba(255,255,255,0.04)', color: '#d4c4a0' }}>✕</button>
          </div>
        </div>

        <div className="px-4 py-3 border-b flex flex-wrap items-center gap-2" style={{ borderColor: 'rgba(212,196,160,0.10)' }}>
          {UI_LANGUAGE_OPTIONS.map(({ code, label }) => (
            <button
              key={code}
              onClick={() => setActiveLanguage(code)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold transition-all"
              style={{
                background: activeLanguage === code ? 'rgba(125,211,252,0.12)' : 'rgba(255,255,255,0.04)',
                color: activeLanguage === code ? '#dff5ff' : 'rgba(212,196,160,0.72)',
                border: `1px solid ${activeLanguage === code ? 'rgba(125,211,252,0.34)' : 'rgba(212,196,160,0.10)'}`,
              }}
            >
              {label}
            </button>
          ))}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search keys or text"
            className="ml-auto min-w-[220px] flex-1 max-w-[360px] rounded-lg px-3 py-2 text-sm"
            style={{ background: '#0c0907', color: '#f0e6d3', border: '1px solid rgba(212,196,160,0.14)', outline: 'none' }}
          />
          <button onClick={handleCopyJson} className="px-3 py-2 rounded-lg text-xs font-semibold" style={{ background: 'rgba(255,255,255,0.05)', color: '#d4c4a0', border: '1px solid rgba(212,196,160,0.12)' }}>
            Copy JSON
          </button>
          <button onClick={handleImportJson} className="px-3 py-2 rounded-lg text-xs font-semibold" style={{ background: 'rgba(255,255,255,0.05)', color: '#d4c4a0', border: '1px solid rgba(212,196,160,0.12)' }}>
            Import JSON
          </button>
          <button onClick={handleResetLanguage} className="px-3 py-2 rounded-lg text-xs font-semibold" style={{ background: 'rgba(248,113,113,0.08)', color: '#fca5a5', border: '1px solid rgba(248,113,113,0.18)' }}>
            Reset {activeLanguage === 'spanish' ? 'Spanish' : 'English'}
          </button>
        </div>

        <div className="h-[calc(100%-118px)] overflow-y-auto px-4 py-3">
          <div className="mb-3 text-[11px]" style={{ color: 'rgba(212,196,160,0.55)' }}>
            {entries.length} strings
          </div>
          <div className="space-y-2">
            {entries.map((entry) => (
              <div
                key={entry.key}
                className="rounded-xl border px-3 py-3"
                style={{
                  background: entry.overridden ? 'rgba(125,211,252,0.04)' : 'rgba(255,255,255,0.02)',
                  borderColor: entry.overridden ? 'rgba(125,211,252,0.18)' : 'rgba(212,196,160,0.08)',
                }}
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <code className="text-[11px]" style={{ color: '#f0e6d3', wordBreak: 'break-word' }}>{entry.key}</code>
                  {entry.overridden && (
                    <span className="text-[10px] uppercase tracking-[0.16em]" style={{ color: '#7dd3fc' }}>Override</span>
                  )}
                </div>
                <textarea
                  value={entry.value}
                  onChange={(e) => handleValueChange(entry.key, e.target.value)}
                  rows={Math.max(2, Math.ceil((entry.value.length || 1) / 56))}
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ background: '#0c0907', color: '#f0e6d3', border: '1px solid rgba(212,196,160,0.14)', outline: 'none', resize: 'vertical' }}
                />
                <div className="mt-2 text-[10px]" style={{ color: 'rgba(212,196,160,0.42)' }}>
                  Default: {entry.baseValue || '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
