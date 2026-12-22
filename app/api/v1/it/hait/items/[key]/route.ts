import { NextRequest, NextResponse } from 'next/server'
import { proxy } from '../../../../../_proxy'

const KEY = /^\d+(\.\d+){1,3}$/

// บันทึกร้อยละ (0–100) และคำอธิบายหลักฐานของหัวข้อ
export async function PUT(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  if (!KEY.test(key)) return NextResponse.json({ success: false, message: 'ไม่พบหัวข้อ' }, { status: 404 })
  const body = await req.json().catch(() => ({}))
  return proxy(req, `/api/v1/it/hait/items/${key}`, 'PUT', body)
}
