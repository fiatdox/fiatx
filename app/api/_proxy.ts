import { NextRequest, NextResponse } from 'next/server'

const BASE = process.env.NEXT_PUBLIC_API_URL

export function authHeader(req: NextRequest): Record<string, string> {
  const token = req.cookies.get('auth_token')?.value
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// ส่ง IP / User-Agent ของผู้ใช้ต่อให้ backend — ไม่งั้น log และ rate limit ฝั่ง backend
// เห็นทุก request เป็น IP ของเครื่อง Next.js และ User-Agent "node"
// (Next.js ใส่ x-forwarded-for จาก socket ให้เอง ถ้ามี nginx ข้างหน้าจะต่อท้าย chain เดิม)
export function clientHeaders(req: NextRequest): Record<string, string> {
  const h: Record<string, string> = {}
  const xff = req.headers.get('x-forwarded-for')
  if (xff) h['X-Forwarded-For'] = xff
  const ua = req.headers.get('user-agent')
  if (ua) h['User-Agent'] = ua
  return h
}

export async function proxy(
  req: NextRequest,
  path: string,
  method = 'GET',
  body?: unknown,
) {
  const url = `${BASE}${path}`
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...clientHeaders(req), ...authHeader(req) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  // log เฉพาะ request ที่ผิดพลาด และไม่ log token / response body (กัน PII รั่วลง log)
  if (!res.ok) console.error(`[proxy] ${method} ${path} → ${res.status}`)

  const out = NextResponse.json(data, { status: res.status })

  // 401 = token ใช้ไม่ได้ (หมดอายุ หรือ JWT_SECRET ฝั่ง backend เปลี่ยนไปแล้ว)
  // ล้าง cookie ทิ้งเลย ไม่งั้นผู้ใช้จะค้างอยู่ในสภาพ "ล็อกอินแล้วแต่ทุกอย่าง 401"
  // โดยไม่มีอะไรบอก และกด refresh กี่ครั้งก็ไม่หาย
  if (res.status === 401) {
    for (const c of ['auth_token', 'user_data', 'user_type_id']) {
      out.cookies.set(c, '', { path: '/', maxAge: 0 })
    }
  }
  return out
}

// ส่งไฟล์ภาพ/ไฟล์ไบนารีจาก backend ต่อให้เบราว์เซอร์ตรง ๆ (ใช้กับ <img src>) — ผิดพลาดคืนสถานะเดิมแบบไม่มีเนื้อหา
export async function proxyBinary(req: NextRequest, path: string) {
  const res = await fetch(`${BASE}${path}`, { headers: { ...clientHeaders(req), ...authHeader(req) } })
  if (!res.ok) {
    if (res.status !== 404) console.error(`[proxy] GET ${path} (binary) → ${res.status}`)
    return new NextResponse(null, { status: res.status })
  }
  const headers: Record<string, string> = { 'X-Content-Type-Options': 'nosniff' }
  for (const h of ['content-type', 'cache-control', 'content-length']) {
    const v = res.headers.get(h)
    if (v) headers[h] = v
  }
  return new NextResponse(res.body, { status: 200, headers })
}

export async function proxyForm(req: NextRequest, path: string) {
  const url = `${BASE}${path}`
  const contentType = req.headers.get('content-type') ?? ''
  const bodyBlob = await req.blob()
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': contentType, ...clientHeaders(req), ...authHeader(req) },
    body: bodyBlob,
  })
  const data = await res.json().catch(() => ({}))
  // log เฉพาะ request ที่ผิดพลาด และไม่ log token / response body (กัน PII รั่วลง log)
  if (!res.ok) console.error(`[proxy] POST ${path} (multipart) → ${res.status}`)
  return NextResponse.json(data, { status: res.status })
}
