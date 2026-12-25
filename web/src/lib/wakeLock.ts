import { useEffect } from "react"

// Browsers only offer this over HTTPS or on localhost.
export const canKeepScreenOn = () => "wakeLock" in navigator

export function useScreenOn(active: boolean): void {
  useEffect(() => {
    if (!active || !canKeepScreenOn()) return
    let lock: WakeLockSentinel | undefined
    let ended = false
    const request = async () => {
      if (document.visibilityState !== "visible") return
      try {
        const granted = await navigator.wakeLock.request("screen")
        if (ended) await granted.release()
        else lock = granted
      } catch {
        // Battery savers may refuse, and the transfer works without it.
      }
    }
    void request()
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener("visibilitychange", request)
    return () => {
      ended = true
      document.removeEventListener("visibilitychange", request)
      void lock?.release()
    }
  }, [active])
}
