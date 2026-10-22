import { useSyncExternalStore, useState, useEffect } from "react";
import { engine } from "../audio/engine";
import { library } from "../library/library";
import { readLocal, writeLocal } from "../utils/format";
export const useEngine = () =>
  useSyncExternalStore(engine.subscribe, engine.getControlSnapshot);
export const useLibrary = () =>
  useSyncExternalStore(library.subscribe, library.getSnapshot);
export function usePreference<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => readLocal(key, initial));
  useEffect(() => writeLocal(key, value), [key, value]);
  return [value, set] as const;
}
