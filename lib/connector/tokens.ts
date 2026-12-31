import { createHash, randomBytes } from 'crypto'
import { CONNECTOR_TOKEN_PREFIX } from './limits'

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function mintPersonalToken(): { token: string; hash: string; prefix: string } {
  const token = CONNECTOR_TOKEN_PREFIX + randomBytes(24).toString('hex')
  return { token, hash: hashToken(token), prefix: token.slice(0, 12) }
}

export function looksLikePersonalToken(value: string): boolean {
  return value.startsWith(CONNECTOR_TOKEN_PREFIX) && value.length >= 20 && value.length <= 80
}
