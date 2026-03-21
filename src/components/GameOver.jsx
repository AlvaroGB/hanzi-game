import React from 'react';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { selectStageSkills } from '../utils/srs.js';
import { saveGame } from '../utils/saveLoad.js';

export default function GameOver({ sRef, isEndless, stageNum, srsMap, hskLevels, setStageSkills, setGameState, setIsEndless, landscapeContainer, landscapeStyle }) {
  const endlessWave = sRef.current?.endlessWave || 0;
  return (
    <div className={`${landscapeContainer} bg-gradient-to-b from-red-900 to-red-950 flex flex-col items-center justify-center p-2 md:p-4`} style={{ ...landscapeStyle, animation: 'screenFadeIn 0.8s ease-out', paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))', paddingRight: 'calc(8px + env(safe-area-inset-right, 0px))', paddingBottom: 'calc(8px + env(safe-area-inset-bottom, 0px))', paddingLeft: 'calc(8px + env(safe-area-inset-left, 0px))' }}>
      <h2 className="text-2xl md:text-4xl font-bold text-red-400 mb-2 md:mb-4" style={{ animation: 'fadeInUp 0.6s ease-out 0.3s both' }}>Game Over</h2>
      <p className="text-red-200 mb-1 md:mb-2 text-sm md:text-base">{isEndless ? `Wave ${endlessWave}` : `Stage ${stageNum}`}</p>
      <p className="text-red-300 mb-4 md:mb-6 text-sm md:text-base">{isEndless ? `Enemies defeated: ${sRef.current?.enemiesKilled || 0}` : `Words collected: ${sRef.current?.collected?.length || 0}`}</p>
      <div className="flex gap-2 md:gap-4">
        <button
          onClick={() => {
            if (isEndless) {
              // Restart endless from wave 1
              const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
              setStageSkills(skills);
              setGameState('skillSelect');
            } else {
              saveGame(stageNum, srsMap);
              const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
              setStageSkills(skills);
              setGameState('skillSelect');
            }
          }}
          className="px-4 md:px-6 py-2 md:py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-500 text-sm md:text-base min-h-[44px]"
        >
          Retry
        </button>
        <button onClick={() => { if (!isEndless) saveGame(stageNum, srsMap); setIsEndless(false); setGameState('menu'); }} className="px-4 md:px-6 py-2 md:py-3 bg-stone-600 text-white font-bold rounded-lg hover:bg-stone-500 text-sm md:text-base min-h-[44px]">
          Menu
        </button>
      </div>
    </div>
  );
}
