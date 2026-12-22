import { NextRequest, NextResponse } from 'next/server'
import { proxy } from '../../../../../_proxy'

const idOf = async (params: Promise<{ id: string }>) => {
  const n = Number((await params).id)
  return Number.isInteger(n) && n > 0 ? n : null
}
const notFound = () => NextResponse.json({ success: false, message: 'ไม่พบคำขอ' }, { status: 404 })

// หลังบ้าน: ปรับสถานะ/มอบหมาย/ความคืบหน้า (เฉพาะเจ้าหน้าที่ IT — backend ตรวจสิทธิ์)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = await idOf(params)
  if (!id) return notFound()
  return proxy(req, `/api/v1/it/dev-requests/${id}/manage`, 'PATCH', await req.json().catch(() => ({})))
}
