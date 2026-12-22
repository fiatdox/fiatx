import { NextRequest, NextResponse } from 'next/server'
import { proxy } from '../../../../_proxy'

const idOf = async (params: Promise<{ id: string }>) => {
  const n = Number((await params).id)
  return Number.isInteger(n) && n > 0 ? n : null
}
const notFound = () => NextResponse.json({ success: false, message: 'ไม่พบคำขอ' }, { status: 404 })

// รายละเอียดคำขอ + ไฟล์ + ประวัติ (ผู้ขอ/เจ้าหน้าที่ IT)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = await idOf(params)
  return id ? proxy(req, `/api/v1/it/dev-requests/${id}`) : notFound()
}
