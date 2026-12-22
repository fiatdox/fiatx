import { NextRequest, NextResponse } from 'next/server'
import { authHeader, clientHeaders, proxy } from '../../../../../../_proxy'

type Ctx = { params: Promise<{ id: string; fileId: string }> }
const ids = async ({ params }: Ctx) => {
  const p = await params
  const id = Number(p.id), fileId = Number(p.fileId)
  return Number.isInteger(id) && id > 0 && Number.isInteger(fileId) && fileId > 0 ? { id, fileId } : null
}
const notFound = () => NextResponse.json({ success: false, message: 'ไม่พบไฟล์' }, { status: 404 })

// เปิด/ดาวน์โหลดเอกสาร — PDF เปิดในแท็บ · Office ดาวน์โหลด (backend กำหนด disposition)
export async function GET(req: NextRequest, ctx: Ctx) {
  const k = await ids(ctx)
  if (!k) return notFound()
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/it/dev-requests/${k.id}/files/${k.fileId}`, {
    headers: { ...clientHeaders(req), ...authHeader(req) },
  })
  if (!res.ok) return NextResponse.json(await res.json().catch(() => ({ success: false })), { status: res.status })
  const headers: Record<string, string> = { 'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' }
  const disposition = res.headers.get('content-disposition')
  if (disposition) headers['Content-Disposition'] = disposition
  return new NextResponse(res.body, { status: res.status, headers })
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const k = await ids(ctx)
  return k ? proxy(req, `/api/v1/it/dev-requests/${k.id}/files/${k.fileId}`, 'DELETE') : notFound()
}
