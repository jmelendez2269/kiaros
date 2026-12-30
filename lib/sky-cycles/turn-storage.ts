/** Older device-only choices about sky turns, still honoured. New ones are kept with the other notices. */
export const SKY_TURN_OPEN_EVENT = 'kiaros:open-sky-cycle'

export const skyTurnSeenKey = (userId: string, date: string) => `kiaros-sky-turn-seen:${userId}:${date}`
export const skyTurnOffKey = (userId: string) => `kiaros-sky-turn-off:${userId}`

function read(key: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

export const isSkyTurnSeen = (userId: string, date: string) => read(skyTurnSeenKey(userId, date))
export const isSkyTurnOff = (userId: string) => read(skyTurnOffKey(userId))
