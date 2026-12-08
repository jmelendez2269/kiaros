import { NextResponse } from 'next/server'
import { memoryImportCopy } from '@/lib/copy/memory-import'
import { guardMemoryImportRoute } from '@/lib/memory-import/route-guard'
import {
  deleteAllImportedMemories,
  listImportedMemories,
  saveImportedMemories,
} from '@/lib/memory-import/service'
import { saveRequestSchema } from '@/lib/memory-import/types'

/** Lists the member's imported memories. */
export async function GET() {
  try {
    const guard = await guardMemoryImportRoute({ requireOracle: false })
    if (!guard.ok) return guard.response
    const result = await listImportedMemories(guard.profileId)
    if (!result.success) return NextResponse.json({ error: result.error }, { status: 500 })
    return NextResponse.json({ memories: result.data, hasOracleAccess: guard.hasOracleAccess })
  } catch (error) {
    console.error('[memory-import] GET failed:', error)
    return NextResponse.json({ error: memoryImportCopy.errors.couldNotLoad }, { status: 500 })
  }
}

/** Saves the facts the member kept on the review screen. */
export async function POST(req: Request) {
  try {
    const guard = await guardMemoryImportRoute()
    if (!guard.ok) return guard.response
    const parsed = saveRequestSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: memoryImportCopy.errors.invalidRequest }, { status: 400 })
    }
    const result = await saveImportedMemories(guard.profileId, parsed.data)
    if (!result.success) return NextResponse.json({ error: result.error }, { status: 500 })
    return NextResponse.json(result.data, { status: 201 })
  } catch (error) {
    console.error('[memory-import] POST failed:', error)
    return NextResponse.json({ error: memoryImportCopy.errors.couldNotSave }, { status: 500 })
  }
}

/** Deletes every imported memory. Allowed without Stelloquy access. */
export async function DELETE() {
  try {
    const guard = await guardMemoryImportRoute({ requireOracle: false })
    if (!guard.ok) return guard.response
    const result = await deleteAllImportedMemories(guard.profileId)
    if (!result.success) return NextResponse.json({ error: result.error }, { status: 500 })
    return NextResponse.json({ deleted: true })
  } catch (error) {
    console.error('[memory-import] DELETE failed:', error)
    return NextResponse.json({ error: memoryImportCopy.errors.couldNotSave }, { status: 500 })
  }
}
