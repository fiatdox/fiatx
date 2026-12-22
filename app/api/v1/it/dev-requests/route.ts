import { NextRequest } from 'next/server'
import { proxyForm } from '../../../_proxy'

// ระบบขอพัฒนาระบบ — ยื่นคำขอ (multipart: ข้อมูลคำขอ + files) · backend ตรวจข้อมูลและไฟล์
export async function POST(req: NextRequest) {
  return proxyForm(req, '/api/v1/it/dev-requests')
}
