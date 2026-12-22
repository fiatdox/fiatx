import { NextRequest } from 'next/server'
import { proxyBinary } from '../../../../_proxy'

// รูปบุคลากรของผู้ login — ไฟล์ภาพ หรือ 404 ถ้า HR ยังไม่ได้เพิ่มรูป
export async function GET(req: NextRequest) {
  return proxyBinary(req, '/api/v1/users/me/photo')
}
