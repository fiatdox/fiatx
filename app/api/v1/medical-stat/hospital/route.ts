import { NextRequest } from 'next/server'
import { proxy } from '../../../_proxy'

// เวชสถิติโรงพยาบาลจาก HIS ตามปีงบประมาณ
export async function GET(req: NextRequest) {
  const fy = req.nextUrl.searchParams.get('fy')
  return proxy(req, `/api/v1/medical-stat/hospital${fy && /^\d{4}$/.test(fy) ? `?fy=${fy}` : ''}`)
}
