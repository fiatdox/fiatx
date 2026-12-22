import { NextRequest } from 'next/server'
import { proxy, proxyBinary } from '../../../../_proxy'

// รูปบุคลากร — GET คืนไฟล์ภาพ (ใช้เป็น <img src>) · PUT/DELETE เฉพาะ HR/ADMIN (backend ตรวจ)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyBinary(req, `/api/v1/users/${encodeURIComponent(id)}/photo`)
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  return proxy(req, `/api/v1/users/${encodeURIComponent(id)}/photo`, 'PUT', body)
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxy(req, `/api/v1/users/${encodeURIComponent(id)}/photo`, 'DELETE')
}
