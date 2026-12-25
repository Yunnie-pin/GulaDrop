const WINDOW_MS = 5000
const MIN_MS = 1000

export type RateMeter = (bytes: number, now: number) => number | undefined

// Averages over the last few seconds, and stays silent until there is enough to go by.
export function createRateMeter(start: number): RateMeter {
  const samples = [{ bytes: 0, now: start }]
  return (bytes, now) => {
    samples.push({ bytes, now })
    while (samples.length > 2 && now - (samples[1]?.now ?? now) >= WINDOW_MS) samples.shift()
    const [first] = samples
    if (!first || now - first.now < MIN_MS) return undefined
    return ((bytes - first.bytes) * 1000) / (now - first.now)
  }
}
