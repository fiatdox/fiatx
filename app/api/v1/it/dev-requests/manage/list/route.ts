import { NextRequest } from 'next/server'
import { proxy } from '../../../../../_proxy'

// หลังบ้าน: คำขอทั้งหมด + จำนวนตามสถานะ (เฉพาะเจ้าหน้าที่ IT — backend ตรวจสิทธิ์)
export async function GET(req: NextRequest) {
  const q = new URLSearchParams()
  for (const k of ['status', 'search']) {
    const v = req.nextUrl.searchParams.get(k)
    if (v) q.set(k, v.slice(0, 100))
  }
  return proxy(req, `/api/v1/it/dev-requests/manage/list${q.size ? `?${q}` : ''}`)
}
