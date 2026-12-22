import { NextRequest } from 'next/server'
import { proxy } from '../../../_proxy'

// session HOSxP ที่ค้างของผู้ใช้เอง — backend ตรวจเจ้าของจากเลขบัตรประชาชนของผู้ล็อกอิน
export async function GET(req: NextRequest) {
  return proxy(req, '/api/v1/his/my-sessions')
}

export async function DELETE(req: NextRequest) {
  return proxy(req, '/api/v1/his/my-sessions', 'DELETE', await req.json().catch(() => ({})))
}
