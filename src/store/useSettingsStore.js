import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const useSettingsStore = create(
  persist(
    (set) => ({
      // Mirrors useState values in HanziSamurai.jsx
      sfxEnabled: true,
      musicEnabled: true,
      screenShakeEnabled: true,  // matches screenShakeEnabled state
      slowMoEnabled: true,        // matches slowMoEnabled state
      // hskLevel: max HSK level enabled (null = not yet chosen, number = 1|2|3)
      // Mirrors hskLevels state (array) — stored here as the selected max level integer
      hskLevel: null,
      // newWordsPerDay: daily new-word intake for Visions (3 | 5 | 10)
      newWordsPerDay: 5,
      // dailyGoalMinutes: user-configurable daily study goal in minutes (5 | 10 | 15 | 20)
      dailyGoalMinutes: 10,

      setSfxEnabled: (sfxEnabled) => set({ sfxEnabled }),
      setMusicEnabled: (musicEnabled) => set({ musicEnabled }),
      setScreenShakeEnabled: (screenShakeEnabled) => set({ screenShakeEnabled }),
      setSlowMoEnabled: (slowMoEnabled) => set({ slowMoEnabled }),
      setHskLevel: (hskLevel) => set({ hskLevel }),
      setNewWordsPerDay: (newWordsPerDay) => set({ newWordsPerDay }),
      setDailyGoalMinutes: (dailyGoalMinutes) => set({ dailyGoalMinutes }),
    }),
    {
      name: 'hanzi-settings-state',
    }
  )
);

export default useSettingsStore;
