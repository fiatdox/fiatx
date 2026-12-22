import { NextRequest } from 'next/server'
import { proxy } from '../../../_proxy'

// HAIT Star — หมวด/หัวข้อ + ร้อยละความคืบหน้า + เอกสารแนบ (เฉพาะเจ้าหน้าที่ IT — backend ตรวจสิทธิ์)
export async function GET(req: NextRequest) {
  return proxy(req, '/api/v1/it/hait')
}
