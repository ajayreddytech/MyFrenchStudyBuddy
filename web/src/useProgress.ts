import { useEffect, useState } from 'react';
import { progressStore, type ProgressMap } from './progress';

export function useProgress(uid: string): ProgressMap {
  const [map, setMap] = useState<ProgressMap>({});
  useEffect(() => progressStore.subscribe(uid, setMap), [uid]);
  return map;
}
