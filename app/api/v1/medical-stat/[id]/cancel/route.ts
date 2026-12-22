import { NextRequest } from 'next/server'
import { proxy } from '../../../../_proxy'

// ผู้ขอยกเลิกคำขอของตัวเอง (ก่อนหัวหน้าพิจารณา)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxy(req, `/api/v1/medical-stat/${encodeURIComponent(id)}/cancel`, 'POST', {})
}
