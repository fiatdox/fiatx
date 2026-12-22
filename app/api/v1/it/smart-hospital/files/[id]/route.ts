import { NextRequest, NextResponse } from 'next/server'
import { authHeader, clientHeaders, proxy } from '../../../../../_proxy'

type Ctx = { params: Promise<{ id: string }> }
const fileId = async ({ params }: Ctx) => {
  const n = Number((await params).id)
  return Number.isInteger(n) && n > 0 ? n : null
}

// เปิด/ดาวน์โหลดไฟล์หลักฐาน Smart Hospital — PDF/รูปเปิดในแท็บ · Office ดาวน์โหลด (backend กำหนด disposition)
export async function GET(req: NextRequest, ctx: Ctx) {
  const id = await fileId(ctx)
  if (!id) return NextResponse.json({ success: false, message: 'ไม่พบไฟล์หลักฐาน' }, { status: 404 })
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/it/smart-hospital/files/${id}`, {
    headers: { ...clientHeaders(req), ...authHeader(req) },
  })
  if (!res.ok) return NextResponse.json(await res.json().catch(() => ({ success: false })), { status: res.status })
  const headers: Record<string, string> = { 'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' }
  const disposition = res.headers.get('content-disposition')
  if (disposition) headers['Content-Disposition'] = disposition
  return new NextResponse(res.body, { status: res.status, headers })
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const id = await fileId(ctx)
  if (!id) return NextResponse.json({ success: false, message: 'ไม่พบไฟล์หลักฐาน' }, { status: 404 })
  return proxy(req, `/api/v1/it/smart-hospital/files/${id}`, 'DELETE')
}
