import { NextRequest } from 'next/server'
import { proxy } from '../../../../../_proxy'

// หลังบ้าน: รายชื่อเจ้าหน้าที่ IT สำหรับมอบหมาย
export async function GET(req: NextRequest) {
  return proxy(req, '/api/v1/it/dev-requests/manage/staff')
}
