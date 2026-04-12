import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  UI_LANGUAGE_OPTIONS,
  getEditableUIStrings,
  getUIStringOverrides,
  resetUIStringOverrides,
  setUIStringOverrides,
  subscribeToUIStringOverrides,
} from '../utils/i18n.js';

const SOURCE_FILE_PICKER_ID = 'hanzi-ui-source-overrides';
const FILE_HANDLE_DB_NAME = 'hanzi-editor-file-handles';
const FILE_HANDLE_STORE_NAME = 'handles';
const FILE_HANDLE_KEY = 'ui-source-overrides';
const supportsDirectSourceSave = typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function';

async function openHandleDb() {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(FILE_HANDLE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(FILE_HANDLE_STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open IndexedDB'));
  });
}

async function getStoredSourceFileHandle() {
  const db = await openHandleDb();
  if (!db) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_HANDLE_STORE_NAME, 'readonly');
    const store = tx.objectStore(FILE_HANDLE_STORE_NAME);
    const request = store.get(FILE_HANDLE_KEY);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('Could not read stored file handle'));
  });
}

async function setStoredSourceFileHandle(handle) {
  const db = await openHandleDb();
  if (!db) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_HANDLE_STORE_NAME, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Could not store file handle'));
    tx.objectStore(FILE_HANDLE_STORE_NAME).put(handle, FILE_HANDLE_KEY);
  });
}

async function clearStoredSourceFileHandle() {
  const db = await openHandleDb();
  if (!db) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_HANDLE_STORE_NAME, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Could not clear file handle'));
    tx.objectStore(FILE_HANDLE_STORE_NAME).delete(FILE_HANDLE_KEY);
  });
}

async function ensureWritePermission(handle) {
  if (!handle) return false;
  if (typeof handle.queryPermission === 'function') {
    const current = await handle.queryPermission({ mode: 'readwrite' });
    if (current === 'granted') return true;
  }
  if (typeof handle.requestPermission === 'function') {
    const next = await handle.requestPermission({ mode: 'readwrite' });
    return next === 'granted';
  }
  return true;
}

export default function TranslationEditor({ isOpen, onClose, initialLanguage = 'en', onChange }) {
  const [activeLanguage, setActiveLanguage] = useState(initialLanguage);
  const [search, setSearch] = useState('');
  const [draftOverrides, setDraftOverrides] = useState(() => getUIStringOverrides());
  const [saveState, setSaveState] = useState('saved');
  const [appSaveState, setAppSaveState] = useState('idle');
  const [sourceFileLinked, setSourceFileLinked] = useState(false);
  const [codexMessage, setCodexMessage] = useState('');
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

  useEffect(() => {
    let cancelled = false;
    getStoredSourceFileHandle()
      .then((handle) => {
        if (!cancelled) setSourceFileLinked(Boolean(handle));
      })
      .catch(() => {
        if (!cancelled) setSourceFileLinked(false);
      });
    return () => { cancelled = true; };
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
    flushLocalDraft();
    const payload = JSON.stringify({
      en: { ...(draftOverrides.en || {}) },
      spanish: { ...(draftOverrides.spanish || {}) },
    }, null, 2);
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

  const flushLocalDraft = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setUIStringOverrides(draftOverrides);
    setSaveState('saved');
    onChange?.();
  };

  const getChangedEntries = (overrides) => {
    const langs = ['en', 'spanish'];
    return langs.flatMap((lang) => Object.entries(overrides?.[lang] || {}).map(([key, value]) => ({
      lang,
      key,
      value,
    })));
  };

  const buildCodexPayload = (overrides) => {
    const changedEntries = getChangedEntries(overrides);
    const readableLines = changedEntries.map(({ lang, key, value }) => `- [${lang}] ${key} -> ${value}`);
    const jsonPayload = JSON.stringify({
      en: { ...(overrides?.en || {}) },
      spanish: { ...(overrides?.spanish || {}) },
    }, null, 2);
    return [
      'Apply these text changes from the translation editor and push to main.',
      '',
      `Changed strings: ${changedEntries.length}`,
      ...readableLines,
      '',
      'JSON payload:',
      jsonPayload,
    ].join('\n');
  };

  const handleSendToCodex = async () => {
    try {
      flushLocalDraft();
      const payload = buildCodexPayload(draftOverrides);
      await navigator.clipboard.writeText(payload);
      setAppSaveState('copied');
      setCodexMessage('Copied a ready-to-paste message. Paste it into Codex and say: apply these text changes and push to main.');
      window.setTimeout(() => setAppSaveState('idle'), 2400);
    } catch {
      setAppSaveState('error');
      setCodexMessage('Copy failed. Use Copy raw JSON as a fallback.');
      window.setTimeout(() => setAppSaveState('idle'), 2400);
    }
  };

  const pickSourceFileHandle = async () => {
    if (typeof window === 'undefined' || typeof window.showOpenFilePicker !== 'function') {
      throw new Error('This browser cannot write to source files directly.');
    }
    const [handle] = await window.showOpenFilePicker({
      id: SOURCE_FILE_PICKER_ID,
      multiple: false,
      types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
    });
    if (!handle) throw new Error('No source file selected.');
    await setStoredSourceFileHandle(handle);
    setSourceFileLinked(true);
    return handle;
  };

  const handleSaveToApp = async () => {
    try {
      flushLocalDraft();
      setAppSaveState('saving');
      let handle = await getStoredSourceFileHandle();
      if (!handle) handle = await pickSourceFileHandle();
      if (!(await ensureWritePermission(handle))) {
        throw new Error('Source file access was not granted.');
      }
      let currentSource = { en: {}, spanish: {} };
      try {
        const existing = JSON.parse(await (await handle.getFile()).text());
        currentSource = {
          en: typeof existing?.en === 'object' && existing.en ? existing.en : {},
          spanish: typeof existing?.spanish === 'object' && existing.spanish ? existing.spanish : {},
        };
      } catch {}
      const nextSource = {
        en: { ...currentSource.en, ...(draftOverrides.en || {}) },
        spanish: { ...currentSource.spanish, ...(draftOverrides.spanish || {}) },
      };
      const writable = await handle.createWritable();
      await writable.write(`${JSON.stringify(nextSource, null, 2)}\n`);
      await writable.close();
      setAppSaveState('saved');
      window.setTimeout(() => setAppSaveState('idle'), 1800);
    } catch (error) {
      if (error?.name === 'AbortError') return;
      if (error?.name === 'NotAllowedError') {
        await clearStoredSourceFileHandle().catch(() => {});
        setSourceFileLinked(false);
      }
      setAppSaveState('error');
      window.setTimeout(() => setAppSaveState('idle'), 2200);
      window.alert(error?.message || 'Could not save to app source.');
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
            <p className="text-[11px]" style={{ color: 'rgba(212,196,160,0.55)' }}>
              Local draft edits, plus a developer-only publish step into the app source
            </p>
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
            Copy Raw JSON
          </button>
          <button onClick={handleImportJson} className="px-3 py-2 rounded-lg text-xs font-semibold" style={{ background: 'rgba(255,255,255,0.05)', color: '#d4c4a0', border: '1px solid rgba(212,196,160,0.12)' }}>
            Import JSON
          </button>
          <button
            onClick={supportsDirectSourceSave ? handleSaveToApp : handleSendToCodex}
            className="px-3 py-2 rounded-lg text-xs font-semibold transition-all"
            style={{
              background: appSaveState === 'saving' ? 'rgba(125,211,252,0.12)' : 'rgba(134,239,172,0.12)',
              color: appSaveState === 'error' ? '#fca5a5' : '#dcfce7',
              border: `1px solid ${appSaveState === 'error' ? 'rgba(248,113,113,0.24)' : 'rgba(134,239,172,0.24)'}`,
            }}
          >
            {supportsDirectSourceSave
              ? (
                appSaveState === 'saving'
                  ? 'Saving to app...'
                  : appSaveState === 'saved'
                    ? 'Saved to app'
                    : sourceFileLinked
                      ? 'Save to app'
                      : 'Link source + save'
              )
              : (
                appSaveState === 'copied'
                  ? 'Copied for Codex'
                  : 'Send changes to Codex'
              )}
          </button>
          <button onClick={handleResetLanguage} className="px-3 py-2 rounded-lg text-xs font-semibold" style={{ background: 'rgba(248,113,113,0.08)', color: '#fca5a5', border: '1px solid rgba(248,113,113,0.18)' }}>
            Reset {activeLanguage === 'spanish' ? 'Spanish' : 'English'}
          </button>
        </div>

        <div className="h-[calc(100%-118px)] overflow-y-auto px-4 py-3">
          <div className="mb-3 text-[11px]" style={{ color: 'rgba(212,196,160,0.55)' }}>
            {entries.length} strings
            {' · '}
            {supportsDirectSourceSave
              ? (sourceFileLinked ? 'source file linked' : 'source file not linked yet')
              : 'direct save is not available in this browser'}
          </div>
          {!supportsDirectSourceSave && (
            <div className="mb-3 rounded-xl border px-3 py-2 text-[11px]" style={{ borderColor: 'rgba(125,211,252,0.18)', background: 'rgba(125,211,252,0.05)', color: '#cfefff' }}>
              <div className="font-semibold uppercase tracking-[0.14em] text-[10px]" style={{ color: '#7dd3fc' }}>Codex Fallback</div>
              <div className="mt-1">
                `Send changes to Codex` copies every current override plus a ready-to-paste instruction for me.
              </div>
              {codexMessage && (
                <div className="mt-2" style={{ color: '#dff5ff' }}>{codexMessage}</div>
              )}
            </div>
          )}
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
