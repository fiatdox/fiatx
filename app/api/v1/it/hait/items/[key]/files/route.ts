import { NextRequest, NextResponse } from 'next/server'
import { proxyForm } from '../../../../../../_proxy'

const KEY = /^\d+(\.\d+){1,3}$/

// แนบเอกสาร (multipart: file)
export async function POST(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  if (!KEY.test(key)) return NextResponse.json({ success: false, message: 'ไม่พบหัวข้อ' }, { status: 404 })
  return proxyForm(req, `/api/v1/it/hait/items/${key}/files`)
}
