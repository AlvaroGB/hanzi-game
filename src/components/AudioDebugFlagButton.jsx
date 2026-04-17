import React, { useEffect, useMemo, useState } from 'react';
import { postApi } from '../services/apiClient.js';

export default function AudioDebugFlagButton({
  visible = false,
  payload = null,
  className = '',
  style = {},
}) {
  const [status, setStatus] = useState('idle');
  const resetKey = useMemo(() => JSON.stringify(payload || null), [payload]);

  useEffect(() => {
    setStatus('idle');
  }, [resetKey]);

  if (!visible || !payload) return null;

  const title = status === 'saved'
    ? 'Queued for next re-recording session'
    : status === 'saving'
      ? 'Queuing audio flag...'
      : status === 'error'
        ? 'Could not queue this recording'
        : 'Flag this recording for re-recording';

  const palette = status === 'saved'
    ? {
        background: 'rgba(74,222,128,0.16)',
        border: '1px solid rgba(74,222,128,0.42)',
        color: '#86efac',
      }
    : status === 'error'
      ? {
          background: 'rgba(248,113,113,0.14)',
          border: '1px solid rgba(248,113,113,0.42)',
          color: '#fca5a5',
        }
      : {
          background: 'rgba(248,113,113,0.12)',
          border: '1px solid rgba(248,113,113,0.34)',
          color: '#fecaca',
        };

  const label = status === 'saving' ? '…' : status === 'saved' ? 'R' : '!';

  const handleClick = async (event) => {
    event?.stopPropagation?.();
    event?.preventDefault?.();
    if (status === 'saving') return;

    try {
      setStatus('saving');
      await postApi('/api/admin/access', {
        action: 'audio-debug-flag',
        ...payload,
      });
      setStatus('saved');
    } catch (error) {
      console.error('[audio debug] failed to queue audio flag:', error);
      setStatus('error');
      window.setTimeout(() => setStatus('idle'), 1400);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title={title}
      aria-label={title}
      className={`inline-flex items-center justify-center rounded-full text-[9px] font-bold leading-none transition-all hover:brightness-110 active:scale-95 ${className}`.trim()}
      style={{
        width: '16px',
        height: '16px',
        minWidth: '16px',
        ...palette,
        ...style,
      }}
    >
      {label}
    </button>
  );
}
