/**
 * Store-only zip writer and a small reader. Stored entries need no library.
 * Deflated entries are inflated with DecompressionStream when the runtime has it.
 */

export type ZipEntry = { name: string; data: Uint8Array }

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[i] = c >>> 0
  }
  return table
})()

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function u16(n: number): Uint8Array {
  return Uint8Array.of(n & 0xff, (n >>> 8) & 0xff)
}
function u32(n: number): Uint8Array {
  return Uint8Array.of(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff)
}
function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

export function writeStoreZip(entries: ZipEntry[]): Uint8Array {
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  const encoder = new TextEncoder()
  for (const entry of entries) {
    const name = encoder.encode(entry.name.replace(/\\/g, '/'))
    const crc = crc32(entry.data)
    const local = concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(entry.data.length),
      u32(entry.data.length),
      u16(name.length),
      u16(0),
      name,
      entry.data,
    ])
    const central = concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(entry.data.length),
      u32(entry.data.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      name,
    ])
    locals.push(local)
    centrals.push(central)
    offset += local.length
  }
  const centralDir = concat(centrals)
  const end = concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(centralDir.length),
    u32(offset),
    u16(0),
  ])
  return concat([...locals, centralDir, end])
}

function readU16(view: DataView, offset: number): number {
  return view.getUint16(offset, true)
}
function readU32(view: DataView, offset: number): number {
  return view.getUint32(offset, true)
}

export async function readZipEntry(
  bytes: Uint8Array,
  match: (name: string) => boolean,
): Promise<ZipEntry | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (readU32(view, i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('not a zip')
  const count = readU16(view, eocd + 10)
  let offset = readU32(view, eocd + 16)
  const decoder = new TextDecoder()
  for (let n = 0; n < count; n++) {
    if (readU32(view, offset) !== 0x02014b50) throw new Error('bad zip')
    const method = readU16(view, offset + 10)
    const compressed = readU32(view, offset + 20)
    const nameLen = readU16(view, offset + 28)
    const extraLen = readU16(view, offset + 30)
    const commentLen = readU16(view, offset + 32)
    const localOff = readU32(view, offset + 42)
    const name = decoder.decode(bytes.slice(offset + 46, offset + 46 + nameLen))
    if (match(name.replace(/\\/g, '/'))) {
      const localNameLen = readU16(view, localOff + 26)
      const localExtra = readU16(view, localOff + 28)
      const dataStart = localOff + 30 + localNameLen + localExtra
      const packed = Uint8Array.from(bytes.slice(dataStart, dataStart + compressed))
      let data: Uint8Array = packed
      if (method === 8) data = await inflateRaw(packed)
      else if (method !== 0) throw new Error('unsupported zip method')
      return { name, data }
    }
    offset += 46 + nameLen + extraLen + commentLen
  }
  return null
}

export async function readZip(bytes: Uint8Array): Promise<ZipEntry[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let eocd = -1
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (readU32(view, i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('not a zip')
  const count = readU16(view, eocd + 10)
  let offset = readU32(view, eocd + 16)
  const decoder = new TextDecoder()
  const entries: ZipEntry[] = []
  for (let n = 0; n < count; n++) {
    if (readU32(view, offset) !== 0x02014b50) throw new Error('bad zip')
    const method = readU16(view, offset + 10)
    const compressed = readU32(view, offset + 20)
    const nameLen = readU16(view, offset + 28)
    const extraLen = readU16(view, offset + 30)
    const commentLen = readU16(view, offset + 32)
    const localOff = readU32(view, offset + 42)
    const name = decoder.decode(bytes.slice(offset + 46, offset + 46 + nameLen))
    const localNameLen = readU16(view, localOff + 26)
    const localExtra = readU16(view, localOff + 28)
    const dataStart = localOff + 30 + localNameLen + localExtra
    const packed = Uint8Array.from(bytes.slice(dataStart, dataStart + compressed))
    let data: Uint8Array = packed
    if (method === 8) data = await inflateRaw(packed)
    else if (method !== 0) throw new Error('unsupported zip method')
    entries.push({ name, data })
    offset += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

async function inflateRaw(packed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('deflate unsupported')
  const copy = Uint8Array.from(packed)
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const buf = await new Response(stream).arrayBuffer()
  return new Uint8Array(buf)
}

export function isConversationsJson(name: string): boolean {
  return name.replace(/\\/g, '/').endsWith('conversations.json')
}

export function findConversationsJson(entries: ZipEntry[]): ZipEntry | null {
  return (
    entries.find((e) => isConversationsJson(e.name)) ??
    entries.find((e) => e.name.toLowerCase().endsWith('.json')) ??
    null
  )
}
