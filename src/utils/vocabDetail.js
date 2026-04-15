export function getVocabDetailNeighbors(vocabId, flatVocabList = []) {
  const list = Array.isArray(flatVocabList) ? flatVocabList.filter(Boolean) : [];
  if (!vocabId || list.length === 0) {
    return { currentIndex: -1, previousWord: null, nextWord: null };
  }

  const currentIndex = list.findIndex((vocab) => vocab?.id === vocabId);
  if (currentIndex === -1) {
    return { currentIndex: -1, previousWord: null, nextWord: null };
  }

  return {
    currentIndex,
    previousWord: currentIndex > 0 ? list[currentIndex - 1] : null,
    nextWord: currentIndex < list.length - 1 ? list[currentIndex + 1] : null,
  };
}
