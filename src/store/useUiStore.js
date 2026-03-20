import { create } from 'zustand';

const useUiStore = create((set) => ({
  showPauseMenu: false,
  showSettings: false,   // mirrors showSettings state in HanziSamurai.jsx
  // activeOverlay: which full-screen overlay is visible, if any.
  // Possible values: null | 'review' | 'visions' | 'forge' | 'vocab' | 'chat' | 'feedback' | 'news' | 'howToPlay'
  activeOverlay: null,
  // dialogueQueue: array of dialogue line objects pending display
  dialogueQueue: [],

  setShowPauseMenu: (showPauseMenu) => set({ showPauseMenu }),
  setShowSettings: (showSettings) => set({ showSettings }),
  setActiveOverlay: (activeOverlay) => set({ activeOverlay }),
  setDialogueQueue: (dialogueQueue) => set({ dialogueQueue }),
  pushDialogue: (line) =>
    set((state) => ({ dialogueQueue: [...state.dialogueQueue, line] })),
  shiftDialogue: () =>
    set((state) => ({ dialogueQueue: state.dialogueQueue.slice(1) })),
  clearDialogue: () => set({ dialogueQueue: [] }),
  resetUi: () =>
    set({ showPauseMenu: false, showSettings: false, activeOverlay: null, dialogueQueue: [] }),
}));

export default useUiStore;
