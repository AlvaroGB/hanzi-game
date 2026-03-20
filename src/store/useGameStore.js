import { create } from 'zustand';

const useGameStore = create((set) => ({
  // 'menu' | 'playing' | 'gameover' | 'victory'
  gameState: 'menu',
  score: 0,
  stageNum: 1,
  // lives not tracked as a separate concept in the current codebase;
  // player HP is in usePlayerStore. Keeping a slot here for future use.
  lives: 3,

  setGameState: (gameState) => set({ gameState }),
  setScore: (score) => set({ score }),
  setStageNum: (stageNum) => set({ stageNum }),
  setLives: (lives) => set({ lives }),
  resetGame: () => set({ gameState: 'menu', score: 0, stageNum: 1, lives: 3 }),
}));

export default useGameStore;
