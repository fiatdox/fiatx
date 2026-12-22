import { NextRequest } from 'next/server'
import { proxy } from '../../../../../_proxy'

// หลังบ้าน: รายงานภาระงานผู้พัฒนา + ความคืบหน้าโปรแกรม (เฉพาะเจ้าหน้าที่ IT — backend ตรวจสิทธิ์)
export async function GET(req: NextRequest) {
  const fy = req.nextUrl.searchParams.get('fy')
  return proxy(req, `/api/v1/it/dev-requests/manage/report${fy && /^\d{4}$/.test(fy) ? `?fy=${fy}` : ''}`)
}
