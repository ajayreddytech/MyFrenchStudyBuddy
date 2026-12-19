import { useEffect, useState } from 'react';
import { progressStore, type ProgressMap } from './progress';

export function useProgress(uid: string): ProgressMap {
  const [map, setMap] = useState<ProgressMap>({});
  // Before sign-in there is no user ID, and Firestore cannot open a path with an empty ID, so wait for one.
  useEffect(() => (uid ? progressStore.subscribe(uid, setMap) : undefined), [uid]);
  return map;
}
