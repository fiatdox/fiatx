import { NextRequest, NextResponse } from 'next/server'
import { proxy } from '../../../../../_proxy'

// หลังบ้าน: บันทึกข้อมูลระบบ (GitHub repo/ฐานข้อมูล) (เฉพาะผู้รับงานหรือหัวหน้า — backend ตรวจสิทธิ์)
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const n = Number((await params).id)
  if (!Number.isInteger(n) || n <= 0) return NextResponse.json({ success: false, message: 'ไม่พบคำขอ' }, { status: 404 })
  return proxy(req, `/api/v1/it/dev-requests/${n}/tech`, 'PUT', await req.json().catch(() => ({})))
}
