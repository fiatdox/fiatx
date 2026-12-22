import { NextRequest, NextResponse } from 'next/server'
import { proxyForm } from '../../../../../../_proxy'

const KEY = /^[1-9]\.\d{1,2}$/

// แนบไฟล์หลักฐาน Smart Hospital (multipart: file)
export async function POST(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  if (!KEY.test(key)) return NextResponse.json({ success: false, message: 'ไม่พบข้อประเมิน' }, { status: 404 })
  return proxyForm(req, `/api/v1/it/smart-hospital/items/${key}/files`)
}
