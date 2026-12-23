'use client'
// ขอรหัสผู้ใช้งานระบบ — ชนิดข้อมูล ป้ายสถานะ และชิ้นส่วนที่หน้ารายการ (page.tsx) กับสรุปภาพรวม (Dashboard.tsx) ใช้ร่วมกัน
import React, { useSyncExternalStore } from 'react'
import Cookies from 'js-cookie'
import { Typography } from 'antd'
import { FaHospital, FaBoxes, FaBed, FaBuilding, FaMoneyBillWave, FaWifi } from 'react-icons/fa'
import { IT_STAFF_ROLES } from '@/app/lib/menuAccess'
import type { ToneName } from '@/app/components/repairTone'
import { SoftPill } from '@/app/components/CleanTheme'

const { Text } = Typography

export type ReqStatus = 'pending' | 'issued' | 'rejected' | 'cancelled'

// ผู้ใช้จาก /api/v1/users และ /api/v1/users/{id}/info
export interface SystemUser {
  id: number
  id_card?: string
  employee_name?: string
  pname?: string
  fname?: string
  lname?: string
  username?: string
  position_name?: string
  mission_name?: string
  major_name?: string
  submajor_name?: string
  user_type_name?: string
  phone?: string
}

// ระบบที่เปิดให้ขอใช้งาน — จาก GET /systems
export interface SystemOption {
  id: number
  system_code: string
  label: string
  icon_key?: string
  color?: string
  requires_license?: boolean
}

// คำร้อง — จาก GET /api/v1/it/user-requests
export interface CredentialRequest {
  id: number
  request_no: string
  request_date: string
  requester_user_id?: number | null
  requester_name: string
  position_name?: string | null
  department?: string | null
  phone?: string | null
  system_id: number
  system_code?: string
  system_name?: string
  purpose?: string | null
  license_type?: string | null
  license_no?: string | null
  consent_term_id?: number | null
  consent_version?: string | null
  consent_accepted_at?: string | null
  consent_method?: 'self' | 'staff' | null
  status: ReqStatus
  issued_by?: string | null
  issued_by_name?: string | null
  issued_date?: string | null
  notified_at?: string | null
  note?: string | null
}

// แดชบอร์ด — จาก GET /dashboard
export interface DashboardData {
  kpi: { total: number; pending: number; issued: number; rejected: number; issued_rate: number }
  by_system: { system_code: string; system_name: string; count: number }[]
  by_department: { department: string; count: number }[]
  by_status: { status: string; count: number }[]
  fiscal_by_system: {
    fiscal_years: number[]
    systems: { system_code: string; system_name: string; data: number[] }[]
    total_line: number[]
  }
}

// map icon_key (จาก backend) → react-icons
export const ICON_MAP: Record<string, React.ReactNode> = {
  hospital: <FaHospital />,
  boxes: <FaBoxes />,
  bed: <FaBed />,
  building: <FaBuilding />,
  money: <FaMoneyBillWave />,
  wifi: <FaWifi />,
}

export const STATUS: Record<ReqStatus, { label: string; tone: ToneName }> = {
  pending:   { label: 'รอออกรหัส',   tone: 'amber' },
  issued:    { label: 'ออกรหัสแล้ว', tone: 'green' },
  rejected:  { label: 'ปฏิเสธ',      tone: 'red' },
  cancelled: { label: 'ยกเลิก',      tone: 'slate' },
}
export const StatusPill = ({ status }: { status: ReqStatus }) => <SoftPill tone={STATUS[status]?.tone ?? 'slate'}>{STATUS[status]?.label ?? status}</SoftPill>

const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
/** จำนวนวันที่รอ (ตามวันปฏิทิน) */
export const waitDays = (s: string) => {
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? 0 : Math.max(0, Math.round((dayOf(new Date()) - dayOf(d)) / 86400000))
}

export const fullName = (u: SystemUser) =>
  u.employee_name?.trim() || `${u.pname ?? ''}${u.fname ?? ''} ${u.lname ?? ''}`.trim()

// บทบาท IT จาก cookie login — server ไม่เห็น cookie นี้ จึงเริ่มที่ false แล้วอ่านจริงฝั่งเบราว์เซอร์ (กัน hydration ไม่ตรง)
const noSubscribe = () => () => {}
const readIsIt = () => {
  try {
    const roles = JSON.parse(Cookies.get('user_data') || '{}').roles
    return Array.isArray(roles) && roles.some(x => IT_STAFF_ROLES.includes(String(x).toUpperCase()))
  } catch { return false }
}

export const useIsIt = () => useSyncExternalStore(noSubscribe, readIsIt, () => false)

// 1234567890123 → 1-2345-67890-12-3 (แสดงผล · ปุ่มคัดลอกได้ตัวเลขล้วนไว้วางในระบบปลายทาง)
const fmtCitizenId = (v: string) => v.replace(/^(\d)(\d{4})(\d{5})(\d{2})(\d)$/, '$1-$2-$3-$4-$5')
export const CitizenId = ({ user, loading }: { user: SystemUser | null; loading: boolean }) => {
  const id = user?.id_card?.trim()
  if (id) {
    return (
      <Text strong style={{ fontSize: 16, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }} copyable={{ text: id, tooltips: ['คัดลอกเลข 13 หลัก', 'คัดลอกแล้ว'] }}>
        {fmtCitizenId(id)}
      </Text>
    )
  }
  return loading ? <Text type="secondary">กำลังโหลด…</Text> : <Text type="danger">ไม่พบในทะเบียนบุคลากร</Text>
}

// สุ่มรหัสผ่านอ่านง่าย (ช่วยเจ้าหน้าที่ — ไม่มีอักขระกำกวม 0/O, 1/l)
export const genPassword = (len = 10) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%'
  let out = ''
  const rnd = typeof crypto !== 'undefined' && crypto.getRandomValues
    ? () => crypto.getRandomValues(new Uint32Array(1))[0]
    : () => Math.floor(Math.random() * 0xffffffff)
  for (let i = 0; i < len; i++) out += chars[rnd() % chars.length]
  return out
}

export const fmtDate = (s?: string | null) => {
  if (!s) return '-'
  const d = new Date(s)
  return isNaN(d.getTime()) ? s : d.toLocaleDateString('th-TH', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export const fmtDateTime = (s?: string | null) => {
  if (!s) return '-'
  const d = new Date(s)
  return isNaN(d.getTime()) ? s : d.toLocaleString('th-TH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
