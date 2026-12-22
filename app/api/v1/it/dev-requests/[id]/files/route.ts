import { NextRequest, NextResponse } from 'next/server'
import { proxyForm } from '../../../../../_proxy'

const idOf = async (params: Promise<{ id: string }>) => {
  const n = Number((await params).id)
  return Number.isInteger(n) && n > 0 ? n : null
}
const notFound = () => NextResponse.json({ success: false, message: 'ไม่พบคำขอ' }, { status: 404 })

// แนบเอกสารเพิ่ม (multipart: file)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = await idOf(params)
  return id ? proxyForm(req, `/api/v1/it/dev-requests/${id}/files`) : notFound()
}
