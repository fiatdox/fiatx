// ชนิดข้อมูลและตัวช่วยของระบบขอข้อมูลสถิติทางการแพทย์
import Cookies from 'js-cookie'
import type { ToneName } from '@/app/components/repairTone'

export const HEAD_ROLES = ['CHIEF_GROUP_MEDSTAT', 'ADMIN']
export const API = '/api/v1/medical-stat'

export type StatStatus = 'pending' | 'processing' | 'delivered' | 'rejected' | 'cancelled'

export interface StatFile { id: number; kind: 'sample' | 'result'; stored_name: string; original_name: string; created_at: string }
export interface RestrictedField { id: number; field_name: string; note?: string | null }
export interface HistoryItem { id: number; step_name: string; action: string; note?: string | null; created_at: string; actor_name?: string | null }

export interface StatRequest {
  id: number
  request_no: string
  requester_id: number
  requester_name: string
  requester_department?: string | null
  email?: string | null
  purpose_category_id?: number | null
  purpose_category_name?: string | null
  purpose_detail?: string | null
  data_detail?: string | null
  period_from?: string | null
  period_to?: string | null
  format?: string | null
  urgency_id?: number | null
  urgency_name?: string | null
  status: StatStatus
  review_type?: 'full' | 'partial' | null
  review_note?: string | null
  reviewed_by_name?: string | null
  reviewed_at?: string | null
  assigned_to?: number | null
  assigned_to_name?: string | null
  delivered_note?: string | null
  delivered_at?: string | null
  created_at: string
  updated_at: string
  // เฉพาะหน้ารายละเอียด
  files?: StatFile[]
  restricted_fields?: RestrictedField[]
  history?: HistoryItem[]
  can?: { review: boolean; deliver: boolean; cancel: boolean }
}

export interface PurposeCategory { id: number; name: string; description?: string }
export interface UrgencyLevel { id: number; code: string; name: string; color_hex: string }
export interface StatMeta { purpose_categories: PurposeCategory[]; urgency_levels: UrgencyLevel[]; formats: string[] }
export interface StatStaff { id: number; name: string; position_name?: string }

/** step = จำนวนขั้นที่ผ่านแล้ว (−1 = จบโดยไม่ส่งมอบ) */
export const STATUS: Record<StatStatus, { label: string; tone: ToneName; step: number }> = {
  pending:    { label: 'รอตรวจสอบ',     tone: 'amber', step: 1 },
  processing: { label: 'กำลังจัดทำ',     tone: 'blue',  step: 3 },
  delivered:  { label: 'ส่งมอบแล้ว',     tone: 'green', step: 4 },
  rejected:   { label: 'ไม่อนุมัติ',     tone: 'red',   step: -1 },
  cancelled:  { label: 'ผู้ขอยกเลิก',    tone: 'slate', step: -1 },
}
export const STEPS = ['ยื่นคำขอ', 'ตรวจสอบ PDPA', 'จัดทำข้อมูล', 'ส่งมอบ']

export const SAMPLE_EXT = ['xlsx', 'xls', 'csv']
export const RESULT_EXT = [...SAMPLE_EXT, 'pdf']
export const accept = (ext: string[]) => ext.map(e => `.${e}`).join(',')
/** กติกาเดียวกับ backend: ไม่เกิน 5 ไฟล์ รวมไม่เกิน 10MB */
export const filesError = (files: File[], ext: string[]): string | null => {
  if (files.length > 5) return 'แนบไฟล์ได้ไม่เกิน 5 ไฟล์'
  const bad = files.find(f => !ext.includes(f.name.split('.').pop()?.toLowerCase() ?? ''))
  if (bad) return `${bad.name}: รองรับเฉพาะ ${ext.join(', ')}`
  return files.reduce((a, f) => a + f.size, 0) > 10 * 1024 * 1024 ? 'ไฟล์แนบรวมกันต้องไม่เกิน 10MB' : null
}

export const hasRole = (allowed: string[]) => {
  try {
    const roles = JSON.parse(Cookies.get('user_data') || '{}').roles
    return Array.isArray(roles) && roles.some(r => allowed.includes(String(r).toUpperCase()))
  } catch { return false }
}

export const fmtDate = (v?: string | null) => {
  const d = v ? new Date(v) : null
  return d && !isNaN(d.getTime()) ? d.toLocaleDateString('th-TH', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '-'
}
export const fmtDateTime = (v?: string | null) => {
  const d = v ? new Date(v) : null
  return d && !isNaN(d.getTime()) ? `${fmtDate(v)} ${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : '-'
}

/** เรียก API แล้วคืน data · ผิดพลาดโยน Error พร้อมข้อความจาก backend */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, { cache: 'no-store', ...init })
  const j = await res.json().catch(() => null)
  if (!res.ok || !j?.success) throw new Error(j?.error?.message ?? j?.message ?? 'ทำรายการไม่สำเร็จ กรุณาลองใหม่')
  return j.data as T
}
export const postJson = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
