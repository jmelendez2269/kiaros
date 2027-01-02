import assert from 'node:assert/strict'
import { test } from 'node:test'
import { forecastFileKind, forecastFileName } from './file-kind'

test('forecast files are recognised from their bytes, and names lose any path', () => {
  const pdf = forecastFileKind('reading.pdf', new TextEncoder().encode('%PDF-1.7\n'))
  assert.deepEqual(pdf, { mime: 'application/pdf', ext: 'pdf', extract: 'pdf' })

  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  assert.equal(forecastFileKind('spread.png', png)?.mime, 'image/png')

  const notes = forecastFileKind('notes.md', new TextEncoder().encode('# January\nA quiet start.'))
  assert.equal(notes?.extract, 'text')

  assert.equal(forecastFileKind('virus.exe', new TextEncoder().encode('MZ')), null)
  assert.equal(forecastFileKind('scan.pdf', new TextEncoder().encode('not a pdf')), null)
  assert.equal(forecastFileName('../../secret/Year ahead.pdf'), 'Year ahead.pdf')
})
