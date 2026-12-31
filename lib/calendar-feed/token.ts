import { createHash, randomBytes } from 'node:crypto'
import { TOKEN_BYTES } from './model'

export function newFeedToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url')
}

export function hashFeedToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}
