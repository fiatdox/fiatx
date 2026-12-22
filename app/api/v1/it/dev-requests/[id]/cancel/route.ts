import { NextRequest, NextResponse } from 'next/server'
import { proxy } from '../../../../../_proxy'

const idOf = async (params: Promise<{ id: string }>) => {
  const n = Number((await params).id)
  return Number.isInteger(n) && n > 0 ? n : null
}
const notFound = () => NextResponse.json({ success: false, message: 'ไม่พบคำขอ' }, { status: 404 })

// ผู้ขอยกเลิกคำขอ (ก่อนอนุมัติ)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = await idOf(params)
  if (!id) return notFound()
  return proxy(req, `/api/v1/it/dev-requests/${id}/cancel`, 'POST', await req.json().catch(() => ({})))
}
