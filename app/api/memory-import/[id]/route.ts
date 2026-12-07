import { NextResponse } from 'next/server'
import { z } from 'zod'
import { memoryImportCopy } from '@/lib/copy/memory-import'
import { guardMemoryImportRoute } from '@/lib/memory-import/route-guard'
import { deleteImportedMemory, updateImportedMemory } from '@/lib/memory-import/service'
import { updateRequestSchema } from '@/lib/memory-import/types'

const idSchema = z.string().uuid()

type RouteContext = { params: Promise<{ id: string }> }

/** Edits one fact, or switches whether Stelloquy can draw on it. */
export async function PATCH(req: Request, context: RouteContext) {
  try {
    const { id } = await context.params
    const memoryId = idSchema.safeParse(id)
    const parsed = updateRequestSchema.safeParse(await req.json().catch(() => null))
    if (!memoryId.success || !parsed.success) {
      return NextResponse.json({ error: memoryImportCopy.errors.invalidRequest }, { status: 400 })
    }
    // Switching a fact off or editing it is always allowed; switching it on needs Stelloquy.
    const guard = await guardMemoryImportRoute({
      requireOracle: parsed.data.include_in_stelloquy === true,
    })
    if (!guard.ok) return guard.response

    const result = await updateImportedMemory(guard.profileId, memoryId.data, parsed.data)
    if (!result.success) {
      const status = result.error === 'That memory was not found.' ? 404 : 500
      return NextResponse.json({ error: result.error }, { status })
    }
    return NextResponse.json({ memory: result.data })
  } catch (error) {
    console.error('[memory-import/id] PATCH failed:', error)
    return NextResponse.json({ error: memoryImportCopy.errors.couldNotSave }, { status: 500 })
  }
}

export async function DELETE(_req: Request, context: RouteContext) {
  try {
    const { id } = await context.params
    const memoryId = idSchema.safeParse(id)
    if (!memoryId.success) {
      return NextResponse.json({ error: memoryImportCopy.errors.invalidRequest }, { status: 400 })
    }
    const guard = await guardMemoryImportRoute({ requireOracle: false })
    if (!guard.ok) return guard.response
    const result = await deleteImportedMemory(guard.profileId, memoryId.data)
    if (!result.success) return NextResponse.json({ error: result.error }, { status: 500 })
    return NextResponse.json({ deleted: true })
  } catch (error) {
    console.error('[memory-import/id] DELETE failed:', error)
    return NextResponse.json({ error: memoryImportCopy.errors.couldNotSave }, { status: 500 })
  }
}
