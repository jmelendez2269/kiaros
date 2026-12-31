import { BRAND } from '@/lib/brand'
import type { SkyStamp } from './sky'

export type ExportPiece = {
  kind: 'journal' | 'moment'
  date: string
  title: string | null
  body: string
  sky: SkyStamp
}

function yamlEscape(value: string): string {
  if (/[:#\n"']/.test(value)) return JSON.stringify(value)
  return value
}

export function pieceToMarkdown(piece: ExportPiece): string {
  const lines = [
    '---',
    `kairos: ${piece.kind}`,
    `date: ${piece.date}`,
    piece.title ? `title: ${yamlEscape(piece.title)}` : null,
    `moon: ${yamlEscape(piece.sky.moon)}`,
    `moon_sign: ${piece.sky.moonSign}`,
    piece.sky.transits ? `transits: ${yamlEscape(piece.sky.transits)}` : 'transits:',
    'author: self',
    '---',
    '',
    piece.body.trim(),
    '',
  ]
  return lines.filter((line) => line !== null).join('\n')
}

export function exportFileName(piece: ExportPiece, index: number): string {
  const slug = (piece.title ?? piece.kind)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return `${piece.date}-${piece.kind}-${slug || index}.md`
}

export function exportBundleMarkdown(pieces: ExportPiece[]): string {
  const header = `# ${BRAND.product} history\n\n`
  return header + pieces.map(pieceToMarkdown).join('\n')
}
