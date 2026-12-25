import { useEffect, useState } from "react"

// Browsers only offer this over HTTPS or on localhost.
const isSupported = () => "wakeLock" in navigator

// Keeps the screen on while active, and returns whether the user has to do it instead.
export function useScreenOn(active: boolean): boolean {
  const [refused, setRefused] = useState(false)

  useEffect(() => {
    if (!active || !isSupported()) return
    // Requests can overlap when the page is hidden and shown again, and each one grants its own lock.
    const locks = new Set<WakeLockSentinel>()
    let ended = false
    const request = async () => {
      if (document.visibilityState !== "visible") return
      try {
        const lock = await navigator.wakeLock.request("screen")
        if (ended) return void (await lock.release())
        locks.add(lock)
        setRefused(false)
      } catch {
        // Battery savers may refuse, and the transfer works without it.
        if (!ended) setRefused(true)
      }
    }
    void request()
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener("visibilitychange", request)
    return () => {
      ended = true
      document.removeEventListener("visibilitychange", request)
      for (const lock of locks) void lock.release()
    }
  }, [active])

  return active && (refused || !isSupported())
}
