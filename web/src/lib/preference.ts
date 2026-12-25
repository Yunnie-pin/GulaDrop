import { useSyncExternalStore } from "react"

type PreferenceOptions<T extends string> = {
  key: string
  values: readonly T[]
  fallback: () => T
  apply: (value: T) => void
}

function readSaved(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {}
}

export function createPreference<T extends string>({ key, values, fallback, apply }: PreferenceOptions<T>) {
  const listeners = new Set<() => void>()
  const saved = readSaved(key)
  let current = values.find((value) => value === saved) ?? fallback()
  apply(current)

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return {
    use: () => useSyncExternalStore(subscribe, () => current),
    set: (value: T) => {
      current = value
      save(key, value)
      apply(value)
      for (const listener of listeners) listener()
    },
  }
}
