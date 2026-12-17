import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const state = { cur: null, subs: new Set() };
const retry = vi.fn();
vi.mock('./audio.js', () => ({
  getNoAudio: () => state.cur,
  subscribeNoAudio: (fn) => { state.subs.add(fn); return () => state.subs.delete(fn); },
  retryNoAudio: (...a) => retry(...a),
  dismissNoAudio: vi.fn(),
}));
import NoAudioBanner from './NoAudioBanner.jsx';

describe('NoAudioBanner', () => {
  it('shows Retry and Show text when sentence audio is unavailable', () => {
    render(<NoAudioBanner />);
    expect(screen.queryByTestId('no-audio-banner')).toBeNull();
    act(() => state.subs.forEach((fn) => fn({ text: '我喝茶。', opts: {} })));
    expect(screen.queryByTestId('no-audio-text')).toBeNull();
    fireEvent.click(screen.getByText('Show text'));
    expect(screen.getByTestId('no-audio-text').textContent).toBe('我喝茶。');
    fireEvent.click(screen.getByText('Retry'));
    expect(retry).toHaveBeenCalled();
  });
});
