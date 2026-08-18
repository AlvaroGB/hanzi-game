/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import NotebookCopy from './NotebookCopy.jsx';
import { notebookDailyCardCount } from './notebookDailyCount.js';

describe('NotebookCopy screen', () => {
  let root;
  let host;

  afterEach(() => {
    act(() => { root?.unmount(); });
    host?.remove();
  });

  it('shows empty-pool guidance when nothing is Learning', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    act(() => {
      root.render(
        <NotebookCopy
          snapshot={{ srsMap: {} }}
          isDesktop
          onExit={vi.fn()}
        />,
      );
    });

    const text = host.textContent || '';
    expect(text.includes('Mark a few characters')).toBe(true);
  });

  it('counts every reviewed handwriting tile toward daily cards', () => {
    expect(notebookDailyCardCount({ writing: 3, reading: 2, missed: 1 })).toBe(4);
    expect(notebookDailyCardCount({ writing: 0, reading: 4, missed: 2 })).toBe(2);
  });
});
