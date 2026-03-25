import { loadFromCloud, saveToCloud } from '../firebase';

export function useCloudSync() {
  return { loadFromCloud, saveToCloud };
}
