import { useEffect, useState } from 'react';
import { progressStore, type ProgressMap } from './progress';

// The progress map, plus whether it has loaded from the database yet (an empty map can mean "not loaded").
export function useProgressState(uid: string): { map: ProgressMap; loaded: boolean } {
  const [map, setMap] = useState<ProgressMap>({});
  const [loaded, setLoaded] = useState(false);
  // Before sign-in there is no user ID, and Firestore cannot open a path with an empty ID, so wait for one.
  useEffect(() => {
    if (!uid) return undefined;
    setLoaded(false);
    return progressStore.subscribe(uid, m => { setMap(m); setLoaded(true); });
  }, [uid]);
  return { map, loaded };
}

export function useProgress(uid: string): ProgressMap {
  return useProgressState(uid).map;
}
