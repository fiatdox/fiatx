import { NextRequest, NextResponse } from 'next/server'
import { IT_STAFF_ROLES, SALARY_ID_ROLES, HR_POST_MANAGER_ROLES, HRD_ALLOWANCE_ROLES, underPrefix } from '@/app/lib/menuAccess'

// Smart Hospital และแผนโครงการ IT — เมนูซ่อนไว้ใน menuAccess.ts แล้ว ที่นี่กั้นทั้งสาขา
// ทะเบียนทรัพย์สินงาน IT — ครุภัณฑ์คอมพิวเตอร์ทั้งโรงพยาบาล (backend requireRoles ด้วย)
// สถิติการเข้าใช้งานระบบ — เมนูอยู่ในลิ้นชักโปรไฟล์ (Navbar) แสดงเฉพาะ IT_STAFF_ROLES
const IT_ONLY_PREFIXES = ['/information-technology/dev-request/manage', '/information-technology/dev-request/report', '/information-technology/smart-hospital', '/information-technology/grant-charts', '/information-technology/his-users-session', '/information-technology/assets', '/information-technology/bia', '/information-technology/risk-register', '/information-technology/third-party-risk', '/account/usage']

// ถอดรหัส cookie ที่ js-cookie เขียนไว้ (percent-encoded) — เผื่อกรณีไม่ได้ encode ด้วย
function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v)
  } catch {
    return v
  }
}

// อ่าน roles ของผู้ใช้จาก cookie `user_data`
function getRoles(req: NextRequest): string[] {
  const raw = req.cookies.get('user_data')?.value
  if (!raw) return []
  for (const candidate of [raw, safeDecode(raw)]) {
    try {
      const data = JSON.parse(candidate)
      if (Array.isArray(data?.roles)) return data.roles.map(String)
    } catch {
      /* ลองค่าถัดไป */
    }
  }
  return []
}

function isTokenExpired(token: string): boolean {
  try {
    const payload = token.split('.')[1]
    if (!payload) return true
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    if (typeof decoded.exp !== 'number') return false
    return Date.now() / 1000 > decoded.exp
  } catch {
    return true
  }
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Allow login page and auth API through
  if (pathname === '/' || pathname.startsWith('/api/auth')) {
    return NextResponse.next()
  }

  const token = req.cookies.get('auth_token')?.value

  if (!token || isTokenExpired(token)) {
    // API routes must return JSON, not a redirect
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    }
    const loginUrl = req.nextUrl.clone()
    loginUrl.pathname = '/'
    loginUrl.search = ''
    const res = NextResponse.redirect(loginUrl)
    res.cookies.delete('auth_token')
    res.cookies.delete('user_data')
    return res
  }

  // กั้นหน้าจัดการสิทธิ์การใช้งาน — ต้องมีสิทธิ์ IT_STAFF หรือ ADMIN เท่านั้น
  if (pathname === '/account/roles' || pathname.startsWith('/account/roles/')) {
    const roles = getRoles(req)
    if (!roles.includes('IT_STAFF') && !roles.includes('ADMIN')) {
      const homeUrl = req.nextUrl.clone()
      homeUrl.pathname = '/home'
      homeUrl.search = ''
      return NextResponse.redirect(homeUrl)
    }
  }

  // กั้นหน้าจัดการงานซ่อม IT — เฉพาะเจ้าหน้าที่/หัวหน้ากลุ่ม IT, หัวหน้าภารกิจ และผู้ดูแลระบบ
  if (pathname === '/information-technology/maintenance/manage' || pathname === '/information-technology/maintenance/manage/') {
    const allowed = ['CHIEF_GROUP_IT', 'IT_STAFF', 'CHIEF_MISSION_IT', 'ADMIN']
    const roles = getRoles(req).map(r => r.toUpperCase())
    if (!roles.some(r => allowed.includes(r))) {
      const homeUrl = req.nextUrl.clone()
      homeUrl.pathname = '/home'
      homeUrl.search = ''
      return NextResponse.redirect(homeUrl)
    }
  }

  // จัดการข่าว / เอกสาร / ป๊อปอัปงาน HR · ตรวจวันลา / วันหยุด · Dashboard การลา
  // · ตรวจแก้วันลาสะสม · ตรวจสอบการโอนยอดวันลาสะสม · สรุปวันลารายบุคคล — เฉพาะ ADMIN / HR (ตรงกับ backend)
  // ประวัติการลาเจ้าหน้าที่ไม่อยู่ในนี้ — ผอ. เข้าได้ด้วย (สิทธิ์มาจาก hr_settings ไม่ใช่ role) backend ตอบ 403 แล้วหน้าเว็บพากลับหน้าหลัก
  if (underPrefix(pathname, '/hr/leave/posts') || underPrefix(pathname, '/hr/leave/day-check')
      || underPrefix(pathname, '/hr/leave/dashboard') || underPrefix(pathname, '/hr/leave/balance-audit')
      || underPrefix(pathname, '/hr/leave/balance-transfer') || underPrefix(pathname, '/hr/leave/person-summary')) {
    const roles = getRoles(req).map(r => r.toUpperCase())
    if (!roles.some(r => HR_POST_MANAGER_ROLES.includes(r))) {
      const homeUrl = req.nextUrl.clone()
      homeUrl.pathname = '/home'
      homeUrl.search = ''
      return NextResponse.redirect(homeUrl)
    }
  }

  // ตั้งค่าการแจ้งเตือนระบบลา (ส่งข้อความหมอพร้อมถึงบุคลากรทั้งองค์กร) · ยกเว้นการแจ้งเตือนรายคน · ปรับสายอนุมัติใบลา (แก้ประวัติการอนุมัติ)
  // · โอนข้อมูลโปรแกรมเดิม (เขียน/ถอนประวัติการลาทั้งองค์กร) — เฉพาะ ADMIN
  if (underPrefix(pathname, '/hr/leave/notify-settings') || underPrefix(pathname, '/hr/leave/notify-exempt') || underPrefix(pathname, '/hr/leave/chain-resync')
      || underPrefix(pathname, '/hr/leave/legacy-import')) {
    if (!getRoles(req).map(r => r.toUpperCase()).includes('ADMIN')) {
      const homeUrl = req.nextUrl.clone()
      homeUrl.pathname = '/home'
      homeUrl.search = ''
      return NextResponse.redirect(homeUrl)
    }
  }

  // จัดการเลขที่เงินเดือนบุคลากร — เฉพาะ IT_STAFF / ADMIN
  if (underPrefix(pathname, '/accounting/salary-ids') || underPrefix(pathname, '/accounting/salary-register')) {
    const roles = getRoles(req).map(r => r.toUpperCase())
    if (!roles.some(r => SALARY_ID_ROLES.includes(r))) {
      const homeUrl = req.nextUrl.clone()
      homeUrl.pathname = '/home'
      homeUrl.search = ''
      return NextResponse.redirect(homeUrl)
    }
  }

  // ตั้งค่าเบี้ยเลี้ยงบุคลากร · ตั้งค่าการเดินทาง (เดินทางไปราชการ) — เฉพาะ ADMIN / HRD
  // + หน้าภาพรวม (การ์ดเมนู) เฉพาะหน้านั้นหน้าเดียว — หน้าขอ/รายการคำขอ/อนุมัติยังเข้าได้ตามสิทธิ์ของแต่ละหน้า
  if (pathname.replace(/\/+$/, '') === '/hss/hrd/official-travel'
    || ['allowance', 'transport', 'lodging', 'signing', 'budget', 'tasks'].some(p => underPrefix(pathname, `/hss/hrd/official-travel/${p}`))) {
    const roles = getRoles(req).map(r => r.toUpperCase())
    if (!roles.some(r => HRD_ALLOWANCE_ROLES.includes(r))) {
      const homeUrl = req.nextUrl.clone()
      homeUrl.pathname = '/home'
      homeUrl.search = ''
      return NextResponse.redirect(homeUrl)
    }
  }

  // หน้าที่เปิดเฉพาะเจ้าหน้าที่ IT — ซ่อนเมนูอย่างเดียวไม่พอ พิมพ์ URL ตรงก็ยังเข้าได้
  if (IT_ONLY_PREFIXES.some(p => underPrefix(pathname, p))) {
    const roles = getRoles(req).map(r => r.toUpperCase())
    if (!roles.some(r => IT_STAFF_ROLES.includes(r))) {
      const homeUrl = req.nextUrl.clone()
      homeUrl.pathname = '/home'
      homeUrl.search = ''
      return NextResponse.redirect(homeUrl)
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
