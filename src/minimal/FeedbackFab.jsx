// ============================================================
// FEEDBACK — trigger + centered dialog
// ------------------------------------------------------------
// Triggers live next to chrome the user already looks at (sidebar Settings,
// Today header, More sheet, session crest). The dialog is always centered.
// Posts identity + free text + where-in-app to /api/account/feedback.
// ============================================================

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { postApi } from '../services/apiClient.js';
import { useUiLanguage } from './useUiLanguage.js';

const MAX = 1000;
const APP_VERSION = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';

/** Small bubble icon for chrome triggers. */
export function FeedbackIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a8.5 8.5 0 0 1-8.5 8.5H7l-4 2.5V12A8.5 8.5 0 1 1 21 12Z" />
      <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
    </svg>
  );
}

/**
 * Compact control for headers / sidebars / session crest.
 * Parent decides placement; this only opens the dialog via onOpen.
 */
export function FeedbackTrigger({ onOpen, className = '', label = null, compact = true }) {
  const { t } = useUiLanguage();
  if (!compact && label) {
    return (
      <button
        type="button"
        className={className || 'mn-sidebar-item'}
        onClick={onOpen}
        aria-label={t('Send feedback')}
      >
        <span className="mn-sidebar-item-icon" aria-hidden="true"><FeedbackIcon size={18} /></span>
        <span>{label || t('Feedback')}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`mn-feedback-trigger mn-pressable${className ? ` ${className}` : ''}`}
      onClick={onOpen}
      aria-label={t('Send feedback')}
      title={t('Send feedback')}
    >
      <FeedbackIcon size={18} />
    </button>
  );
}

/**
 * Dialog host — no floating FAB. Open via `openSignal` or controlled `open`/`onOpenChange`.
 */
export default function FeedbackFab({
  user = null,
  location = {},
  isDesktop = true,
  hidden = false,
  openSignal = 0,
  open: openProp = null,
  onOpenChange = null,
}) {
  const { t } = useUiLanguage();
  const [innerOpen, setInnerOpen] = useState(false);
  const controlled = openProp != null;
  const open = controlled ? !!openProp : innerOpen;
  const setOpen = (v) => {
    if (!controlled) setInnerOpen(v);
    onOpenChange?.(v);
  };

  const [text, setText] = useState('');
  const [status, setStatus] = useState('idle'); // idle | sending | sent | error
  const [error, setError] = useState('');
  const taRef = useRef(null);
  const titleId = useId();
  const lastSignal = useRef(0);

  useEffect(() => {
    if (openSignal && openSignal !== lastSignal.current) {
      lastSignal.current = openSignal;
      setOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  useEffect(() => {
    if (!open) return undefined;
    setStatus((s) => (s === 'sent' ? 'sent' : 'idle'));
    setError('');
    const focusT = requestAnimationFrame(() => taRef.current?.focus());
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      cancelAnimationFrame(focusT);
      window.removeEventListener('keydown', onKey, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (hidden) return null;

  const cardBit = location.wordHanzi
    ? [
        location.wordHanzi,
        location.wordPinyin,
        location.cardIndex && location.poolSize
          ? `#${location.cardIndex}/${location.poolSize}`
          : null,
      ].filter(Boolean).join(' ')
    : null;
  const whereLabel = [
    location.session,
    location.tab,
    location.drillLabel || location.mode,
    cardBit,
  ].filter(Boolean).join(' · ') || location.screen || t('App');

  const send = async () => {
    const trimmed = text.trim();
    if (trimmed.length < 2 || trimmed.length > MAX || status === 'sending') return;
    setStatus('sending');
    setError('');
    try {
      await postApi('/api/account/feedback', {
        text: trimmed,
        uid: user?.uid || null,
        email: user?.email || null,
        displayName: user?.displayName || (user?.uid ? 'signed-in' : 'guest'),
        location: {
          tab: location.tab || null,
          session: location.session || null,
          mode: location.mode || null,
          drillLabel: location.drillLabel || null,
          wordId: location.wordId || null,
          wordHanzi: location.wordHanzi || null,
          wordEnglish: location.wordEnglish || null,
          wordPinyin: location.wordPinyin || null,
          cardIndex: location.cardIndex || null,
          poolSize: location.poolSize || null,
          revealed: location.revealed ?? null,
          teach: location.teach ?? null,
          screen: location.screen || null,
          path: typeof window !== 'undefined' ? window.location.pathname : null,
          href: typeof window !== 'undefined' ? window.location.href : null,
        },
        platform: isDesktop ? 'desktop' : 'mobile',
        appVersion: APP_VERSION,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
        source: 'chrome',
      });
      setStatus('sent');
      setText('');
    } catch (e) {
      setStatus('error');
      setError(e?.message || t('Could not send. Try again.'));
    }
  };

  if (!open) return null;

  const node = (
    <div
      className="mn-feedback-scrim mn-scrim-in"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
    >
      <div
        className="mn-feedback-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mn-feedback-sheet-head">
          <div>
            <div id={titleId} className="mn-title-2" style={{ margin: 0, fontSize: 17 }}>
              {t('Send feedback')}
            </div>
            <div className="mn-caption" style={{ marginTop: 4, color: 'var(--mn-text-3)' }}>
              {t('Bugs, ideas, or anything on your mind. We read every note.')}
            </div>
          </div>
          <button
            type="button"
            className="mn-pill mn-pressable"
            onClick={() => setOpen(false)}
            aria-label={t('Close')}
          >
            ✕
          </button>
        </div>

        {/* Location only — identity (email/uid) is still attached server-side
            for your notify email / Firestore doc, never shown in this sheet. */}
        <div className="mn-feedback-meta mn-caption">
          <span title={whereLabel}>{whereLabel}</span>
        </div>

        {status === 'sent' ? (
          <div className="mn-feedback-thanks">
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--mn-success)' }}>
              {t('Thanks — sent.')}
            </div>
            <p className="mn-body" style={{ margin: '8px 0 0', color: 'var(--mn-text-2)' }}>
              {t('Your note includes who you are and where you were in the app.')}
            </p>
            <button
              type="button"
              className="mn-cta"
              style={{ marginTop: 16, height: 40, fontSize: 14 }}
              onClick={() => { setStatus('idle'); setOpen(false); }}
            >
              {t('Done')}
            </button>
          </div>
        ) : (
          <>
            <textarea
              ref={taRef}
              className="mn-feedback-input"
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX))}
              rows={5}
              maxLength={MAX}
              placeholder={t('What happened? What would you change?')}
              disabled={status === 'sending'}
              autoComplete="off"
              data-lpignore="true"
              data-form-type="other"
            />
            <div className="mn-feedback-actions">
              <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>
                {text.length}/{MAX}
              </span>
              <button
                type="button"
                className="mn-cta"
                style={{ height: 36, padding: '0 16px', fontSize: 14, width: 'auto' }}
                disabled={text.trim().length < 2 || status === 'sending'}
                onClick={send}
              >
                {status === 'sending' ? t('Sending…') : t('Send')}
              </button>
            </div>
            {status === 'error' && (
              <div className="mn-caption" style={{ color: 'var(--mn-danger)', marginTop: 8 }}>
                {error}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;
  return root ? createPortal(node, root) : node;
}
