/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import NotebookCopy from './NotebookCopy.jsx';

describe('NotebookCopy screen', () => {
  let root;
  let host;

  afterEach(() => {
    act(() => { root?.unmount(); });
    host?.remove();
  });

  it('shows intro or empty-pool guidance on first paint', () => {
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
    expect(
      text.includes('Grab a pen and paper') || text.includes('Mark a few characters'),
    ).toBe(true);
  });
});
