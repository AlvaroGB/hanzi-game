import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const useSrsStore = create(
  persist(
    (set) => ({
      // Mirrors the srsMap / grammarMap saved under SAVE_KEY in saveLoad.js.
      // Keyed by vocab ID (string). Each entry is a multi-dimensional SRS card.
      srsMap: {},
      // Keyed by grammar key. Each entry tracks grammar review progress.
      grammarMap: {},
      // Set of vocab IDs the player has unlocked (collected in-game).
      vocabUnlocked: [],

      setSrsMap: (srsMap) => set({ srsMap }),
      setGrammarMap: (grammarMap) => set({ grammarMap }),
      setVocabUnlocked: (vocabUnlocked) => set({ vocabUnlocked }),
      updateSrsEntry: (id, entry) =>
        set((state) => ({ srsMap: { ...state.srsMap, [id]: entry } })),
      updateGrammarEntry: (key, entry) =>
        set((state) => ({ grammarMap: { ...state.grammarMap, [key]: entry } })),
      resetSrs: () => set({ srsMap: {}, grammarMap: {}, vocabUnlocked: [] }),
    }),
    {
      name: 'hanzi-srs-state',
    }
  )
);

export default useSrsStore;
