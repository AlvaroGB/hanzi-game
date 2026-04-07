import { create } from 'zustand';

const useGameStore = create((set) => ({
  // 'menu' | 'hskSelect' | 'study' | 'vocabulary' | 'stats' | 'review' | 'voiceChat'
  gameState: 'menu',
  score: 0,

  setGameState: (gameState) => set({ gameState }),
  setScore: (score) => set({ score }),
  resetGame: () => set({ gameState: 'menu', score: 0 }),
}));

export default useGameStore;
