import { create } from 'zustand';

const usePlayerStore = create((set) => ({
  // Matches sRef.current: hp, maxHP, skills, chargingSkill (activeSkill here)
  hp: 5,
  maxHp: 5,
  skills: [],         // array of skill objects (same shape as sRef.current.skills)
  activeSkill: null,  // index of currently charging/active skill, mirrors chargingSkill
  xp: 0,
  level: 1,

  setHp: (hp) => set({ hp }),
  setMaxHp: (maxHp) => set({ maxHp }),
  setSkills: (skills) => set({ skills }),
  setActiveSkill: (activeSkill) => set({ activeSkill }),
  setXp: (xp) => set({ xp }),
  setLevel: (level) => set({ level }),
  resetPlayer: () => set({ hp: 5, maxHp: 5, skills: [], activeSkill: null, xp: 0, level: 1 }),
}));

export default usePlayerStore;
