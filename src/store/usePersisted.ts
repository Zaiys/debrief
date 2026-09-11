import { useCallback, useState } from "react";

import { readJSON, readString, writeJSON, writeString, type StorageKey } from "@/lib/storage";

/**
 * A JSON-serialisable value mirrored to localStorage.
 * Returns `[value, set, persisted]` where `persisted` is false if the last write failed.
 */
export function usePersistedJSON<T>(key: StorageKey, fallback: T): [T, (next: T) => void, boolean] {
  const [value, setValue] = useState<T>(() => readJSON<T>(key, fallback));
  const [persisted, setPersisted] = useState(true);
  const set = useCallback(
    (next: T) => {
      setValue(next);
      setPersisted(writeJSON(key, next));
    },
    [key],
  );
  return [value, set, persisted];
}

interface Codec<T> {
  parse: (raw: string) => T;
  serialize: (value: T) => string;
}

/** A small setting stored as a plain string (booleans, enums, short text). */
export function usePersistedSetting<T>(
  key: StorageKey,
  fallback: T,
  codec: Codec<T>,
): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    const raw = readString(key);
    return raw == null ? fallback : codec.parse(raw);
  });
  const set = useCallback(
    (next: T) => {
      setValue(next);
      writeString(key, codec.serialize(next));
    },
    [key, codec],
  );
  return [value, set];
}

export const onOff: Codec<boolean> = {
  parse: (raw) => raw === "on",
  serialize: (v) => (v ? "on" : "off"),
};

export const text: Codec<string> = { parse: (raw) => raw, serialize: (v) => v };

/** A finite number clamped to a range; anything unparseable reads as `fallback`. */
export const numberIn = (min: number, max: number, fallback: number): Codec<number> => ({
  parse: (raw) => {
    const n = Number(raw);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  },
  serialize: (v) => String(v),
});
