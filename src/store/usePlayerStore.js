import { create } from 'zustand';

const usePlayerStore = create((set) => ({
  xp: 0,
  level: 1,

  setXp: (xp) => set({ xp }),
  setLevel: (level) => set({ level }),
  resetPlayer: () => set({ xp: 0, level: 1 }),
}));

export default usePlayerStore;
