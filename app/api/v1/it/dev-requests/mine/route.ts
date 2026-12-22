import { NextRequest } from 'next/server'
import { proxy } from '../../../../_proxy'

// คำขอพัฒนาระบบของฉัน
export async function GET(req: NextRequest) {
  return proxy(req, '/api/v1/it/dev-requests/mine')
}
