import { create } from 'zustand';

const useUiStore = create((set) => ({
  showSettings: false,
  // activeOverlay: which full-screen overlay is visible, if any.
  // Possible values: null | 'review' | 'study' | 'vocab' | 'chat' | 'feedback' | 'news' | 'howToPlay'
  activeOverlay: null,

  setShowSettings: (showSettings) => set({ showSettings }),
  setActiveOverlay: (activeOverlay) => set({ activeOverlay }),
  resetUi: () => set({ showSettings: false, activeOverlay: null }),
}));

export default useUiStore;
