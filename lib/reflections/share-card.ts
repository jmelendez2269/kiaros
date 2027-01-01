/**
 * The square share card for a year's reflection: the app's night sky, a few
 * deterministic stars, the moon ring, the title in serif and the chosen
 * words. An SVG string, drawn to a 1080 × 1080 PNG in the browser. Pure.
 */

export const escapeSvgText = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/** Wraps text into lines of at most `width` characters, breaking very long words. */
export function wrapCardText(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean).flatMap((word) => word.match(new RegExp(`.{1,${width}}`, 'gu')) ?? [])
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    if (line && (line + ' ' + word).length > width) { lines.push(line); line = word } else line += (line ? ' ' : '') + word
  }
  if (line) lines.push(line)
  return lines
}

/** Stars placed by a small seeded generator, so the same card always draws the same sky, kept clear of the words. */
function stars(seed: number, count: number, clear: { x1: number; y1: number; x2: number; y2: number }): string {
  let s = seed
  const next = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
  return Array.from({ length: count }, () => {
    const x = Math.round(next() * 1080), y = Math.round(next() * 1080)
    const r = (0.8 + next() * 1.8).toFixed(1), o = (0.18 + next() * 0.45).toFixed(2)
    if (x > clear.x1 && x < clear.x2 && y > clear.y1 && y < clear.y2) return ''
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#e3e2ed" opacity="${o}"/>`
  }).join('')
}

export function reflectionShareCard(title: string, selectedText: string): string {
  const titleLines = wrapCardText(title, 24).slice(0, 2)
  const lines = wrapCardText(selectedText.slice(0, 450), 44).slice(0, 11)
  const titleTop = 300
  const bodyTop = titleTop + titleLines.length * 70 + 40
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">`
    + `<defs>`
    + `<radialGradient id="sky" cx="50%" cy="0%" r="90%"><stop offset="0%" stop-color="#2a2147"/><stop offset="55%" stop-color="#0f1120"/><stop offset="100%" stop-color="#0a0c14"/></radialGradient>`
    + `<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#a98aef" stop-opacity=".35"/><stop offset="100%" stop-color="#a98aef" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="horizon" x1="0" x2="1"><stop offset="0" stop-color="#a98aef" stop-opacity="0"/><stop offset=".5" stop-color="#a98aef" stop-opacity=".7"/><stop offset="1" stop-color="#a98aef" stop-opacity="0"/></linearGradient>`
    + `</defs>`
    + `<rect width="1080" height="1080" fill="url(#sky)"/>`
    + stars(1080, 80, { x1: 70, y1: 120, x2: 860, y2: bodyTop + lines.length * 46 })
    + `<circle cx="900" cy="170" r="150" fill="url(#glow)"/>`
    + `<g transform="translate(900 170)"><circle r="78" fill="none" stroke="#c9b6f6" stroke-opacity=".3" stroke-dasharray="3 9"/><circle r="50" fill="none" stroke="#c9b6f6" stroke-opacity=".55" stroke-width="1.5"/><circle r="11" fill="#e9e0ff"/><circle cx="78" r="5" fill="#e9e0ff"/></g>`
    + `<text x="90" y="170" fill="#c9b6f6" font-family="Helvetica,Arial,sans-serif" font-size="24" font-weight="600" letter-spacing="7">KAIROS · MY YEAR</text>`
    + titleLines.map((text, i) => `<text x="90" y="${titleTop + i * 70}" fill="#f3f1fb" font-family="Georgia,'Times New Roman',serif" font-size="62">${escapeSvgText(text)}</text>`).join('')
    + `<rect x="90" y="${bodyTop - 44}" width="3" height="${Math.max(1, lines.length) * 46}" rx="1.5" fill="#a98aef" opacity=".8"/>`
    + lines.map((text, i) => `<text x="120" y="${bodyTop + i * 46}" fill="#dcd8ea" font-family="Georgia,'Times New Roman',serif" font-size="32">${escapeSvgText(text)}</text>`).join('')
    + `<rect x="0" y="1012" width="1080" height="1.5" fill="url(#horizon)"/>`
    + `<text x="90" y="975" fill="#a4a3b1" font-family="Georgia,'Times New Roman',serif" font-style="italic" font-size="24">A moment I chose to carry forward.</text>`
    + `</svg>`
}
