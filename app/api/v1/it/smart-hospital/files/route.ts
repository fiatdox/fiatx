import { NextRequest } from 'next/server'
import { proxy } from '../../../../_proxy'

// Smart Hospital — ไฟล์หลักฐานทุกข้อ { [รหัสข้อ]: File[] } (เฉพาะเจ้าหน้าที่ IT — backend ตรวจสิทธิ์)
export async function GET(req: NextRequest) {
  return proxy(req, '/api/v1/it/smart-hospital/files')
}
