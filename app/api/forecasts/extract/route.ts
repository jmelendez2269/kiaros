import { auth } from '@clerk/nextjs/server'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
export const runtime = 'nodejs'
export async function POST(req: Request) {
  const { userId } = await auth()
  if (!userId || (await requireActivePlannerAccess(userId))) return new Response(null, { status: 403 })
  if (Number(req.headers.get('content-length')) > 8500000) return new Response(null, { status: 413 })
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || file.size > 8000000) return new Response(null, { status: 400 })
  try {
    const buf = Buffer.from(await file.arrayBuffer())
    if (buf.subarray(0, 5).toString() !== '%PDF-') return new Response(null, { status: 400 })
    const { PDFParse } = await import('pdf-parse')
    const parser = new PDFParse({ data: buf })
    try {
      const result = await parser.getText({ pageJoiner: '\n' })
      return Response.json({ text: result.text }, { headers: { 'Cache-Control': 'no-store' } })
    } finally {
      await parser.destroy()
    }
  } catch (err) {
    console.error('[forecasts] pdf extract failed', err instanceof Error ? err.message : err)
    return new Response(null, { status: 422 })
  }
}
