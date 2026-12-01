'use client'
// ของใช้ร่วมของหน้าจอระบบคืนหลักประกันสัญญา: เรียก API, ป้ายกำกับ, โครงหน้า, ลิ้นชักรายละเอียดสัญญา
import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert, App, Button, Card, ConfigProvider, Descriptions, Divider, Drawer, Empty, Progress, Result, Select, Space, Spin, Steps, Table, Tag, theme, Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { CheckCircleOutlined, ClockCircleOutlined, ExclamationCircleOutlined, HomeOutlined } from '@ant-design/icons'
import generatePicker from 'antd/es/date-picker/generatePicker'
import thTH from 'antd/locale/th_TH'
import dayjsGenerateConfig from '@rc-component/picker/generate/dayjs'
import dayjs, { type Dayjs } from 'dayjs'
import 'dayjs/locale/th'
import buddhistEra from 'dayjs/plugin/buddhistEra'
import Link from 'next/link'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import Navbar from '@/app/components/Navbar'
import { useThemeMode } from '@/app/components/ThemeProvider'

dayjs.extend(buddhistEra)

const { Title, Text } = Typography

// ปีในหัวปฏิทินเป็น พ.ศ. (locale ของ antd ไม่ได้แปลงให้)
const TH_LOCALE = { ...thTH, DatePicker: { ...thTH.DatePicker!, lang: { ...thTH.DatePicker!.lang, yearFormat: 'BBBB' } } }
export const DATE_FORMAT = 'DD/MM/BBBB'

// dayjs แสดงปี พ.ศ. ด้วย BBBB ได้ แต่อ่านกลับจากข้อความที่พิมพ์ไม่ได้ จึงต้องแปลงเอง
// แปลงปีก่อนตรวจวันที่ เพื่อให้ปีอธิกสุรทินถูก เช่น 29/02/2567 คือ ค.ศ. 2024
export const parseThaiDate = (text: string): Dayjs | null => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim())
  if (!m) return null
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const ad = year >= 2400 ? year - 543 : year
  const date = dayjs(new Date(ad, month - 1, day))
  return date.year() === ad && date.month() === month - 1 && date.date() === day ? date : null
}

// ตัวเลือกวันที่ของระบบนี้ แสดงปี พ.ศ. และพิมพ์วันที่ พ.ศ. ลงช่องได้
export const ThaiDatePicker = generatePicker<Dayjs>({
  ...dayjsGenerateConfig,
  locale: { ...dayjsGenerateConfig.locale, parse: (_locale, text) => parseThaiDate(text) },
})

export const fmtDate = (d?: string | null) => (d ? dayjs(d).locale('th').format(DATE_FORMAT) : '—')
export const fmtMoney = (n?: number | null) => (n == null ? '—' : Number(n).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
export const toApiDate = (v?: dayjs.Dayjs | null) => (v ? v.format('YYYY-MM-DD') : null)
export const toFormDate = (s?: string | null) => (s ? dayjs(s) : null)

export class ApiError extends Error {
  constructor(message: string, public field?: string) { super(message) }
}

export async function api<T = any>(path: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const res = await fetch(`/api/v1/contracts/${path}`, {
    method,
    ...(body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok || j.success === false) throw new ApiError(j.error?.message ?? j.message ?? 'เกิดข้อผิดพลาด กรุณาลองใหม่', j.error?.field)
  return j.data as T
}

// ─── ป้ายกำกับ ───────────────────────────────────────────────────────────────
export const WORK_TYPES: Record<string, string> = { construction: 'ก่อสร้าง', purchase: 'ซื้อ', hire: 'จ้าง', maintenance: 'บำรุงรักษา' }

// หมวดค่าใช้จ่าย (จ่ายเกี่ยวกับด้านไหน) — รายการอยู่ในฐานข้อมูล ctr_expense_categories โหลดครั้งเดียวต่อหน้า
export const NO_CATEGORY = 'ยังไม่ระบุหมวด'
let categoriesCache: Promise<{ key: string; label: string }[]> | null = null
export function useExpenseCategories() {
  const [rows, setRows] = useState<{ key: string; label: string }[]>([])
  useEffect(() => {
    categoriesCache ??= api('meta').then(m => m.categories ?? []).catch(() => { categoriesCache = null; return [] })
    categoriesCache.then(setRows)
  }, [])
  const label = useCallback((k?: string | null) => (k ? rows.find(r => r.key === k)?.label ?? k : NO_CATEGORY), [rows])
  return { categories: rows, label, options: rows.map(r => ({ value: r.key, label: r.label })) }
}
export const DUTIES: Record<string, string> = {
  committee: 'กรรมการตรวจรับ', supervisor: 'ผู้ควบคุมงาน', custodian: 'ผู้ครอบครองพัสดุ', approver: 'หัวหน้าหน่วยงาน/ผู้รับมอบอำนาจ',
}
export const TASK_DUTIES: Record<string, string> = {
  procurement: 'พัสดุ', finance: 'การเงิน', committee: 'กรรมการ/ผู้ครอบครอง', custodian: 'ผู้ครอบครองพัสดุ', approver: 'ผู้อนุมัติ',
}
export const GUARANTEE_TYPES: Record<string, string> = { cash: 'เงินสด', bank_guarantee: 'หนังสือค้ำประกันธนาคาร', other: 'อื่น ๆ' }
export const GUARANTEE_PURPOSES: Record<string, string> = { performance: 'หลักประกันสัญญา', advance: 'ค้ำประกันเงินล่วงหน้า', other: 'อื่น ๆ' }
export const GUARANTEE_STATUS: Record<string, { label: string; color: string }> = {
  held: { label: 'ถือไว้', color: 'blue' }, returned: { label: 'คืนแล้ว', color: 'green' },
  escrow: { label: 'วางทรัพย์แล้ว', color: 'purple' }, treasury: { label: 'ส่งคลังแล้ว', color: 'purple' },
}
export const PAYOUT_METHODS: Record<string, string> = { returned: 'คืนผู้รับจ้าง', escrow: 'วางทรัพย์ที่กรมบังคับคดี', treasury: 'ส่งเงินเข้าคลัง' }
export const AMENDMENT_TYPES: Record<string, string> = { extend_time: 'ขยายเวลา', value: 'เปลี่ยนวงเงิน', warranty: 'เปลี่ยนระยะประกัน', other: 'อื่น ๆ' }
export const DOC_TYPES: Record<string, string> = {
  contract_original: 'ต้นฉบับสัญญา', contract_copy: 'สำเนาสัญญา', project_file: 'แฟ้มโครงการ (TOR/ประกาศ/ผลคัดเลือก)',
  acceptance: 'ใบตรวจรับ', inspection_report: 'รายงานผลตรวจ', defect_letter: 'บันทึกแจ้งชำรุด/หนังสือแจ้งซ่อม', other: 'อื่น ๆ',
}
export const CONTRACT_STATUS: Record<string, { label: string; color: string }> = {
  active: { label: 'อยู่ระหว่างดำเนินการ', color: 'processing' }, returned: { label: 'คืนหลักประกันแล้ว', color: 'success' }, cancelled: { label: 'ยกเลิก', color: 'default' },
}
export const RETURN_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'รออนุมัติ', color: 'processing' }, approved: { label: 'อนุมัติแล้ว', color: 'success' }, sent_back: { label: 'ส่งกลับแก้ไข', color: 'warning' },
}

export const PAY_STATUS: Record<string, { label: string; color: string }> = {
  unpaid: { label: 'ค้างจ่าย', color: 'blue' }, partial: { label: 'จ่ายบางส่วน', color: 'gold' }, paid: { label: 'จ่ายครบ', color: 'green' }, cancelled: { label: 'ยกเลิก', color: 'default' },
}

export const toOptions = (m: Record<string, string>) => Object.entries(m).map(([value, label]) => ({ value, label }))

// สถานะครบกำหนดต้องมีทั้งไอคอนและข้อความ ไม่ใช้สีอย่างเดียว
export const DueTag = ({ state, date }: { state?: string | null; date?: string | null }) => {
  if (!date) return <Text type="secondary">—</Text>
  if (state === 'overdue') return <Tag color="error" icon={<ExclamationCircleOutlined />}>เกินกำหนด {fmtDate(date)}</Tag>
  if (state === 'near') return <Tag color="warning" icon={<ClockCircleOutlined />}>ใกล้กำหนด {fmtDate(date)}</Tag>
  if (state === 'normal') return <Tag color="success" icon={<CheckCircleOutlined />}>ปกติ {fmtDate(date)}</Tag>
  return <Text>{fmtDate(date)}</Text>
}

// ─── สิทธิ์ของผู้ใช้ ──────────────────────────────────────────────────────────
export type ScreenKey = 'procurement' | 'finance' | 'inspection' | 'custodian' | 'approval' | 'executive' | 'settings' | 'vendors' | 'analytics'
export interface ContractMe {
  uid: number; isAdmin: boolean; isDirector: boolean; isExecutive: boolean; procurement: boolean; finance: boolean; canEditRules: boolean; seeAll: boolean; duties: string[]
  editContracts: boolean   // เพิ่ม/แก้ไขสัญญา = พัสดุ หรือ ADMIN
  editGuarantees: boolean  // เพิ่ม/แก้ไขหลักประกัน = การเงิน หรือ ADMIN
  screens: Record<ScreenKey, boolean>
}

// ─── โครงหน้า: Navbar, breadcrumb, ตรวจสิทธิ์หน้าจอ ─────────────────────────
export function ContractPage({ title, icon, screen, subtitle, crumbs, children }: {
  title: string
  icon: React.ReactNode
  screen?: ScreenKey
  subtitle?: string
  /** แทน breadcrumb ระหว่างหน้าหลักกับชื่อหน้า สำหรับหน้าที่อยู่นอกเมนูสัญญา */
  crumbs?: { href?: string; title: React.ReactNode }[]
  children: (me: ContractMe) => React.ReactNode
}) {
  const { mode } = useThemeMode()
  const [me, setMe] = useState<ContractMe | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => { api<ContractMe>('me').then(setMe).catch(e => setFailed(e.message)) }, [])
  const denied = !!me && !!screen && !me.screens[screen]
  return (
    <ConfigProvider locale={TH_LOCALE} theme={{ algorithm: mode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm, token: { colorPrimary: '#0891b2', borderRadius: 8 } }}>
      <App>
        <div className="min-h-screen bg-app-bg text-app-text">
          <Navbar />
          <div className="p-4 md:p-8">
            <Breadcrumb className="mb-4" items={[
              { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
              ...(crumbs ?? [
                { href: '/general', title: 'งานทั่วไป' },
                ...(screen ? [{ href: '/general/contracts', title: 'สัญญาและหลักประกัน' }] : []),
              ]),
              { title },
            ]} />
            <div className="flex items-center gap-3 mb-1">
              <span style={{ fontSize: 22, color: '#0891b2', display: 'inline-flex' }} aria-hidden>{icon}</span>
              <Title level={3} style={{ margin: 0, color: 'var(--app-text)' }}>{title}</Title>
            </div>
            {subtitle && <Text type="secondary">{subtitle}</Text>}
            <div className="mt-4">
              {failed && <Alert type="error" showIcon title="โหลดสิทธิ์ผู้ใช้ไม่สำเร็จ" description={failed} />}
              {!me && !failed && <div className="py-16 text-center"><Spin /></div>}
              {denied && (
                <Result status="403" title="หน้าจอนี้ไม่ใช่งานของคุณ" subTitle="หน้านี้เปิดตามหน่วยงานหรือหน้าที่ที่ได้รับมอบหมายในสัญญา"
                  extra={<Link href="/general/contracts"><Button type="primary">กลับหน้ารวม</Button></Link>} />
              )}
              {me?.isAdmin && screen !== 'settings' && (
                <Alert className="mb-4" type="info" showIcon title="ผู้ดูแลระบบเพิ่ม แก้ไข และลบสัญญาและหลักประกันได้"
                  description="ขั้นตอนตามหน้าที่ เช่น ตรวจรับ เสนอคืน อนุมัติคืน และบันทึกการคืนเงิน ยังต้องทำโดยผู้มีหน้าที่" />
              )}
              {me && !denied && children(me)}
            </div>
          </div>
        </div>
      </App>
    </ConfigProvider>
  )
}

export const cardStyle: React.CSSProperties = { background: 'var(--app-surface)', border: '1px solid var(--app-border-strong)' }

// กล่องสรุปตัวเลข: สูงเท่ากันทั้งแถว (Col ยืดตามกล่องที่สูงสุด) หัวข้อบรรทัดเดียว ตัวเลขย่อตามความกว้างจอ
// หน่วยเงินให้อยู่ในหัวข้อ เช่น "ค้างจ่าย (บาท)" เพื่อไม่ให้ตัวเลขบนมือถือถูกดันขึ้นบรรทัดใหม่
export function StatCard({ title, value, unit, note, danger, loading }: {
  title: string; value: React.ReactNode; unit?: string; note?: React.ReactNode; danger?: boolean; loading?: boolean
}) {
  return (
    <Card style={{ ...cardStyle, height: '100%' }} styles={{ body: { padding: '14px 16px' } }} loading={loading}>
      <div style={{ fontSize: 13, color: 'var(--app-text-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={title}>{title}</div>
      <div style={{ fontSize: 'clamp(17px, 4.4vw, 24px)', fontWeight: 600, lineHeight: 1.3, marginTop: 4, fontVariantNumeric: 'tabular-nums', color: danger ? 'var(--ant-color-error)' : 'var(--app-text)' }}>
        {value}{unit && <span style={{ fontSize: 13, fontWeight: 400, marginLeft: 4, color: 'var(--app-text-2)' }}>{unit}</span>}
      </div>
      {note && <div style={{ fontSize: 12, color: 'var(--app-text-2)', marginTop: 2 }}>{note}</div>}
    </Card>
  )
}

// ─── เลือกบุคลากร (ค้นหาจาก backend) ─────────────────────────────────────────
export function UserSelect({ value, onChange, initial, placeholder, allowClear, ariaLabel }: {
  value?: number | null
  onChange?: (v: number | null) => void
  initial?: { value: number; label: string }[]
  placeholder?: string
  allowClear?: boolean
  ariaLabel?: string
}) {
  const [options, setOptions] = useState<{ value: number; label: string }[]>(initial ?? [])
  const [loading, setLoading] = useState(false)
  const search = useCallback(async (q: string) => {
    setLoading(true)
    try {
      const rows = await api<{ id: number; name: string; position_name: string | null }[]>(`user-options?search=${encodeURIComponent(q)}`)
      const found = rows.map(r => ({ value: r.id, label: r.position_name ? `${r.name} (${r.position_name})` : r.name }))
      // คงคนที่เลือกไว้แล้วในตัวเลือก ไม่งั้นช่องจะแสดงเป็นตัวเลข
      setOptions(prev => [...prev.filter(p => p.value === value && !found.some(f => f.value === p.value)), ...found])
    } catch { /* ค้นไม่สำเร็จให้ใช้ตัวเลือกเดิม */ } finally { setLoading(false) }
  }, [value])
  return (
    <Select showSearch={{ filterOption: false, onSearch: search }} allowClear={allowClear} value={value ?? undefined} onChange={v => onChange?.(v ?? null)}
      options={options} loading={loading} placeholder={placeholder ?? 'พิมพ์ชื่อเพื่อค้นหา'} style={{ width: '100%' }}
      aria-label={ariaLabel} notFoundContent="พิมพ์ชื่อเพื่อค้นหา" onOpenChange={o => { if (o && options.length === 0) search('') }} />
  )
}

// ─── ลิ้นชักรายละเอียดสัญญา ───────────────────────────────────────────────────
/* eslint-disable @typescript-eslint/no-explicit-any */
export type ContractDetail = any

// ─── ความเสี่ยงรายสัญญา (ใช้ร่วมหน้าวิเคราะห์) ─────────────────────────────────
export const RISK_FLAGS: Record<string, string> = {
  return_overdue: 'เลยกำหนดคืนหลักประกัน',
  overdue_tasks: 'มีงานเกินกำหนด',
  guarantee_expiring: 'หนังสือค้ำประกันหมดอายุก่อนกำหนด',
  open_defects: 'ชำรุดยังไม่ซ่อม',
  no_guarantee: 'ยังไม่บันทึกหลักประกัน',
  no_t: 'ยังไม่ตั้งวันหมดประกัน',
  missing_docs: 'ตรวจนับเอกสารไม่พบ',
  no_committee: 'ยังไม่มอบหมายกรรมการ',
  no_custodian: 'ยังไม่มอบหมายผู้ครอบครองพัสดุ',
  near_tasks: 'มีงานใกล้กำหนด',
}
export const RISK_LEVELS: Record<string, { label: string; color: string; hex: string }> = {
  high: { label: 'เสี่ยงสูง', color: 'error', hex: '#dc2626' },
  medium: { label: 'เสี่ยงปานกลาง', color: 'warning', hex: '#f59e0b' },
  low: { label: 'เฝ้าระวัง', color: 'processing', hex: '#0891b2' },
  none: { label: 'ปกติ', color: 'success', hex: '#94a3b8' },
}

/** ส่งออกตารางเป็น CSV (UTF-8 BOM ให้ Excel อ่านภาษาไทยได้) */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const cell = (v: unknown) => {
    const s = String(v ?? '')
    // กันสูตร Excel ที่ฝังมากับข้อมูล (CSV injection)
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const csv = '﻿' + [header, ...rows].map(r => r.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ─── ติดตามสถานะรายสัญญา: ขั้นตอน ระยะประกัน และสิ่งที่ติดค้าง ─────────────────
const daysBetween = (a: string, b: string) => dayjs(b).startOf('day').diff(dayjs(a).startOf('day'), 'day')
type StepStatus = 'finish' | 'process' | 'wait' | 'error'

function ContractTracker({ d }: { d: ContractDetail }) {
  const today = dayjs().format('YYYY-MM-DD')
  const tasks = d.tasks as any[]
  const task = (code: string) => tasks.find(t => t.code === code)
  const periodic = tasks.filter(t => t.code === 'PERIODIC_INSPECTION')
  const finals = (d.inspections as any[]).filter(i => i.kind === 'final')
  const finalPass = finals.some(i => i.result === 'pass')
  const finalDefect = !finalPass && finals[0]?.result === 'defect'
  const closed = d.status === 'returned'
  const late = (t: any) => t?.status === 'open' && t.due_state === 'overdue'
  // สถานะของขั้น: เสร็จ = finish · งานของขั้นเปิดอยู่และเกินกำหนด = error · อื่น ๆ = wait (ขั้นแรกที่ยังไม่เสร็จจะเป็น process)
  const stepOf = (done: boolean, code?: string): StepStatus => done || closed ? 'finish' : code && late(task(code)) ? 'error' : 'wait'
  const due = (code: string, doneText: string) => {
    const t = task(code)
    return t?.status === 'done' ? doneText : t ? `กำหนด ${fmtDate(t.due_date)}` : '—'
  }
  const raw: { title: string; desc: React.ReactNode; status: StepStatus }[] = [
    { title: 'ตรวจรับ', desc: d.accepted_date ? fmtDate(d.accepted_date) : 'ยังไม่ตรวจรับ', status: stepOf(!!d.accepted_date) },
    { title: 'ตั้งวันหมดประกัน', desc: d.warranty_end_date ? fmtDate(d.warranty_end_date) : 'ยังไม่ตั้ง', status: stepOf(!!d.warranty_end_date) },
    {
      title: 'ตรวจตามรอบ',
      desc: periodic.length ? `${periodic.filter(t => t.status === 'done').length}/${periodic.length} รอบ` : 'ไม่มีรอบตรวจ',
      status: closed ? 'finish' : periodic.some(late) ? 'error' : d.warranty_end_date && periodic.every(t => t.status === 'done') ? 'finish' : 'wait',
    },
    { title: 'ตรวจรอบสุดท้าย', desc: finalPass ? 'ผ่าน' : finalDefect ? 'พบชำรุด รอตรวจซ้ำ' : due('FINAL_INSPECTION', 'ผ่าน'), status: finalDefect && !closed ? 'error' : stepOf(finalPass, 'FINAL_INSPECTION') },
    { title: 'เสนอคืน', desc: due('PROPOSE_RETURN', 'เสนอแล้ว'), status: stepOf(task('PROPOSE_RETURN')?.status === 'done', 'PROPOSE_RETURN') },
    { title: 'อนุมัติคืน', desc: due('APPROVE_RETURN', 'อนุมัติแล้ว'), status: stepOf(task('APPROVE_RETURN')?.status === 'done', 'APPROVE_RETURN') },
    { title: 'คืนหลักประกัน', desc: closed ? 'ปิดสัญญาแล้ว' : due('PAY_RETURN', 'จ่ายแล้ว'), status: stepOf(closed, 'PAY_RETURN') },
  ]
  const firstOpen = raw.findIndex(x => x.status !== 'finish')
  const items = raw.map((x, i) => ({ title: x.title, content: x.desc, status: i === firstOpen && x.status === 'wait' ? 'process' as const : x.status }))

  const start = d.accepted_date as string | null, end = d.warranty_end_date as string | null
  const total = start && end ? Math.max(1, daysBetween(start, end)) : 0
  const passed = start && end ? Math.min(total, Math.max(0, daysBetween(start, today))) : 0
  const left = end ? daysBetween(today, end) : null

  const open = tasks.filter(t => t.status === 'open')
  const nextTask = open[0]
  const blockers: { level: 'error' | 'warning'; text: string }[] = []
  if (d.status === 'active') {
    for (const t of open.filter(late)) blockers.push({ level: 'error', text: `${t.title} — เกินกำหนด ${daysBetween(t.due_date, today).toLocaleString('th-TH')} วัน (${TASK_DUTIES[t.duty] ?? t.duty})` })
    const openDefects = (d.defects as any[]).filter(x => !x.fixed_date)
    if (openDefects.length) blockers.push({ level: 'error', text: `ชำรุดยังไม่ซ่อม ${openDefects.length} รายการ — เสนอคืนหลักประกันไม่ได้จนกว่าจะซ่อมเสร็จ` })
    if ((d.guarantees as any[]).some(g => g.expiring)) blockers.push({ level: 'error', text: 'หนังสือค้ำประกันหมดอายุก่อนวันหมดประกัน — ต้องเรียกต่ออายุ' })
    if (d.can.see_money && d.accepted_date && (d.guarantees as any[]).length === 0) blockers.push({ level: 'warning', text: 'การเงินยังไม่ได้บันทึกหลักประกัน' })
    if (!d.warranty_end_date) blockers.push({ level: 'warning', text: 'ยังไม่ตั้งวันหมดประกัน — ระบบยังไม่สร้างงานตามกำหนด' })
    if (!(d.staff as any[]).some(s => s.duty === 'committee' || s.duty === 'supervisor')) blockers.push({ level: 'warning', text: 'ยังไม่มอบหมายกรรมการตรวจรับ/ผู้ควบคุมงาน' })
    if (!(d.staff as any[]).some(s => s.duty === 'custodian')) blockers.push({ level: 'warning', text: 'ยังไม่มอบหมายผู้ครอบครองพัสดุ' })
    if ((d.documents as any[]).some(x => x.check_result === 'missing')) blockers.push({ level: 'warning', text: 'ตรวจนับเอกสารแล้วไม่พบต้นฉบับ' })
  }
  const n = (v: number) => v.toLocaleString('th-TH')

  return (
    <Card size="small" className="mb-3" style={cardStyle} title="ติดตามสถานะ">
      <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
        <Steps size="small" titlePlacement="vertical" items={items} style={{ minWidth: 720 }} />
      </div>
      {start && end && (
        <div className="mt-3">
          <div className="flex justify-between flex-wrap gap-2" style={{ fontSize: 12, color: 'var(--app-text-2)' }}>
            <span>ระยะประกัน {fmtDate(start)} – {fmtDate(end)}</span>
            <span>{closed ? 'ปิดสัญญาแล้ว' : left != null && left >= 0 ? `ผ่านไป ${n(passed)}/${n(total)} วัน · เหลือ ${n(left)} วัน` : `หมดประกันมาแล้ว ${n(Math.abs(left ?? 0))} วัน`}</span>
          </div>
          <Progress percent={Math.round((passed / total) * 100)} showInfo={false} size="small" status={closed ? 'success' : left != null && left < 0 ? 'exception' : 'active'} aria-label="สัดส่วนระยะประกันที่ผ่านไป" />
        </div>
      )}
      {nextTask && d.status === 'active' && (
        <div className="mt-2" style={{ fontSize: 13 }}>
          <Text type="secondary">งานถัดไป: </Text><Text strong>{nextTask.title}</Text> <Text type="secondary">({TASK_DUTIES[nextTask.duty] ?? nextTask.duty})</Text> <DueTag state={nextTask.due_state} date={nextTask.due_date} />
        </div>
      )}
      {blockers.length > 0 ? (
        <Alert className="mt-3" type={blockers.some(b => b.level === 'error') ? 'error' : 'warning'} showIcon title={`สิ่งที่ต้องแก้ ${blockers.length} เรื่อง`}
          description={<ul style={{ margin: 0, paddingLeft: 18 }}>{blockers.map((b, i) => <li key={i}>{b.level === 'error' ? <ExclamationCircleOutlined style={{ color: 'var(--ant-color-error)', marginRight: 4 }} /> : <ClockCircleOutlined style={{ color: 'var(--ant-color-warning)', marginRight: 4 }} />}{b.text}</li>)}</ul>} />
      ) : d.status === 'active' && (
        <Alert className="mt-3" type="success" showIcon title="ไม่มีเรื่องติดค้าง" />
      )}
    </Card>
  )
}

const miniTable = (columns: ColumnsType<any>, data: any[], empty: string) => (
  <Table size="small" rowKey="id" columns={columns} dataSource={data} pagination={false} scroll={{ x: 'max-content' }}
    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} /> }} />
)

export function ContractDrawer({ id, onClose, renderActions, renderExtraColumns, refreshKey }: {
  id: number | null
  onClose: () => void
  renderActions?: (d: ContractDetail, reload: () => void) => React.ReactNode
  renderExtraColumns?: (d: ContractDetail, reload: () => void) => { tasks?: ColumnsType<any>; documents?: ColumnsType<any>; defects?: ColumnsType<any>; guarantees?: ColumnsType<any> }
  refreshKey?: number
}) {
  // ผูกผลกับ id ที่โหลดมา เปิดสัญญาอื่นจะไม่เห็นข้อมูลของฉบับก่อนค้างอยู่
  const [loaded, setLoaded] = useState<{ id: number; data?: ContractDetail; error?: string } | null>(null)
  const load = useCallback(() => {
    if (id == null) return
    api(`list/${id}`).then(data => setLoaded({ id, data })).catch(e => setLoaded({ id, error: e.message }))
  }, [id])
  useEffect(() => { load() }, [load, refreshKey])
  const d = loaded?.id === id ? loaded?.data ?? null : null
  const error = loaded?.id === id ? loaded?.error ?? null : null
  const extra = d && renderExtraColumns ? renderExtraColumns(d, load) : {}
  const { label: categoryLabel } = useExpenseCategories()
  return (
    <Drawer title={d ? `${d.contract_no} — ${d.project_name}` : 'รายละเอียดสัญญา'} open={id != null} onClose={onClose} size={980} destroyOnHidden>
      {error && <Alert type="error" showIcon title={error} />}
      {!d && !error && <div className="py-16 text-center"><Spin /></div>}
      {d && (
        <>
          <Space wrap className="mb-3">
            <Tag color={CONTRACT_STATUS[d.status]?.color}>{CONTRACT_STATUS[d.status]?.label}</Tag>
            {renderActions?.(d, load)}
          </Space>
          {d.status === 'cancelled' && <Alert className="mb-3" type="warning" showIcon title={`ยกเลิกแล้ว: ${d.cancel_reason ?? '-'}`} />}
          {d.status !== 'cancelled' && <ContractTracker d={d} />}
          <Descriptions size="small" bordered column={{ xs: 1, md: 2 }} styles={{ label: { width: 150, color: 'var(--app-text-2)' } }}>
            <Descriptions.Item label="ประเภทงาน">{WORK_TYPES[d.work_type]}</Descriptions.Item>
            <Descriptions.Item label="หมวดค่าใช้จ่าย">{d.category ? categoryLabel(d.category) : <Tag color="warning">{NO_CATEGORY}</Tag>}</Descriptions.Item>
            <Descriptions.Item label="หน่วยงานเจ้าของ">{d.owner_major_name ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="ผู้รับจ้าง">{d.vendor_name}</Descriptions.Item>
            <Descriptions.Item label="เจ้าหน้าที่พัสดุ">{d.officer_name ?? '—'}</Descriptions.Item>
            {d.can.see_money
              ? <Descriptions.Item label="วงเงิน">{fmtMoney(d.contract_value)} บาท</Descriptions.Item>
              : <Descriptions.Item label="วงเงิน"><Text type="secondary">เฉพาะพัสดุ การเงิน และผู้อนุมัติ</Text></Descriptions.Item>}
            {d.can.see_money && <Descriptions.Item label="ผู้ติดต่อ">{[d.vendor_contact, d.vendor_phone].filter(Boolean).join(' · ') || '—'}</Descriptions.Item>}
            {d.can.see_money && <Descriptions.Item label="เลขผู้เสียภาษี">{d.vendor_tax_id ?? '—'}</Descriptions.Item>}
            <Descriptions.Item label="วันลงนาม">{fmtDate(d.signed_date)}</Descriptions.Item>
            <Descriptions.Item label="วันส่งมอบ">{fmtDate(d.delivered_date)}</Descriptions.Item>
            <Descriptions.Item label="วันตรวจรับ">{fmtDate(d.accepted_date)}</Descriptions.Item>
            <Descriptions.Item label="ระยะประกัน">{d.warranty_months} เดือน</Descriptions.Item>
            <Descriptions.Item label="วันหมดประกัน (T)"><Text strong>{fmtDate(d.warranty_end_date)}</Text></Descriptions.Item>
            <Descriptions.Item label="รอบตรวจตามสัญญา">{d.periodic_months ? `ทุก ${d.periodic_months} เดือน` : 'ไม่มี'}</Descriptions.Item>
            {d.special_terms && <Descriptions.Item label="เงื่อนไขพิเศษ" span={2}>{d.special_terms}</Descriptions.Item>}
          </Descriptions>

          <Divider titlePlacement="left">งานตามกำหนด</Divider>
          {miniTable([
            { title: 'งาน', dataIndex: 'title' },
            { title: 'ผู้รับผิดชอบ', dataIndex: 'duty', render: (v: string) => TASK_DUTIES[v] },
            { title: 'กำหนด', dataIndex: 'due_date', render: (v: string, r: any) => r.status === 'open' ? <DueTag state={r.due_state} date={v} /> : fmtDate(v) },
            { title: 'สถานะ', dataIndex: 'status', render: (v: string, r: any) => v === 'done' ? <Tag color="success" icon={<CheckCircleOutlined />}>เสร็จ {r.done_at ? dayjs(r.done_at).locale('th').format(DATE_FORMAT) : ''}</Tag> : <Tag>ยังไม่เสร็จ</Tag> },
            ...(extra.tasks ?? []),
          ], d.tasks, 'ยังไม่มีงาน — พัสดุตั้งวันหมดประกันแล้วระบบจะสร้างงานให้')}

          <Divider titlePlacement="left">ผู้รับผิดชอบ</Divider>
          {miniTable([
            { title: 'หน้าที่', dataIndex: 'duty', render: (v: string) => DUTIES[v] },
            { title: 'ผู้รับผิดชอบ', dataIndex: 'user_name' },
            { title: 'ผู้สำรอง', dataIndex: 'backup_name', render: (v: string | null) => v ?? '—' },
          ], d.staff, 'ยังไม่ได้มอบหมาย')}

          {d.can.see_money && (
            <>
              <Divider titlePlacement="left">หลักประกัน</Divider>
              {miniTable([
                { title: 'ประเภท', dataIndex: 'guarantee_type', render: (v: string, r: any) => <>{GUARANTEE_TYPES[v]}{r.doc_no ? ` · ${r.doc_no}` : ''}</> },
                { title: 'จำนวนเงิน', dataIndex: 'amount', align: 'right', render: fmtMoney },
                { title: 'หมดอายุ', dataIndex: 'expiry_date', render: (v: string | null, r: any) => r.expiring ? <Tag color="error" icon={<ExclamationCircleOutlined />}>{fmtDate(v)} ไม่คุ้มวันหมดประกัน</Tag> : fmtDate(v) },
                { title: 'ที่เก็บ', dataIndex: 'storage_location' },
                { title: 'สถานะ', dataIndex: 'status', render: (v: string, r: any) => <><Tag color={GUARANTEE_STATUS[v]?.color}>{GUARANTEE_STATUS[v]?.label}</Tag>{r.paid_date ? fmtDate(r.paid_date) : ''}</> },
                { title: 'ยอดสุทธิ', dataIndex: 'net_amount', align: 'right', render: (v: number | null, r: any) => v == null ? '—' : <>{fmtMoney(v)}{r.deduct_amount > 0 ? <Text type="secondary"> (หัก {fmtMoney(r.deduct_amount)})</Text> : null}</> },
                ...(extra.guarantees ?? []),
              ], d.guarantees, 'การเงินยังไม่ได้บันทึกหลักประกัน')}

              <Divider titlePlacement="left">เรื่องเสนอคืน</Divider>
              {miniTable([
                { title: 'วันพ้นภาระ', dataIndex: 'released_date', render: fmtDate },
                { title: 'กำหนดคืน', dataIndex: 'due_date', render: fmtDate },
                { title: 'ผู้เสนอ', dataIndex: 'proposer_name' },
                { title: 'สถานะ', dataIndex: 'status', render: (v: string) => <Tag color={RETURN_STATUS[v]?.color}>{RETURN_STATUS[v]?.label}</Tag> },
                { title: 'ผู้พิจารณา', dataIndex: 'decider_name', render: (v: string | null) => v ?? '—' },
                { title: 'หมายเหตุ', dataIndex: 'decision_note', render: (v: string | null, r: any) => v ?? r.memo ?? '—' },
              ], d.returns, 'ยังไม่มีเรื่องเสนอคืน')}

              <Divider titlePlacement="left">ทะเบียนเอกสาร</Divider>
              {miniTable([
                { title: 'เอกสาร', dataIndex: 'title', render: (v: string, r: any) => <>{v} <Text type="secondary">({DOC_TYPES[r.doc_type] ?? r.doc_type})</Text></> },
                { title: 'ผู้ถือ', dataIndex: 'holder_name' },
                { title: 'ผู้เก็บสำรอง', dataIndex: 'backup_name', render: (v: string | null) => v ?? '—' },
                { title: 'ที่เก็บ', dataIndex: 'location' },
                { title: 'ตรวจนับล่าสุด', dataIndex: 'last_checked_date', render: (v: string | null, r: any) => v ? <>{fmtDate(v)} {r.check_result === 'missing' ? <Tag color="error">ไม่พบ</Tag> : <Tag color="success">พบ</Tag>}</> : '—' },
                ...(extra.documents ?? []),
              ], d.documents, 'ยังไม่ได้ลงทะเบียนเอกสาร')}
            </>
          )}

          <Divider titlePlacement="left">ผลการตรวจ</Divider>
          {miniTable([
            { title: 'วันที่ตรวจ', dataIndex: 'inspected_date', render: fmtDate },
            { title: 'รอบ', dataIndex: 'kind', render: (v: string) => v === 'final' ? 'รอบสุดท้าย' : 'ตามรอบสัญญา' },
            { title: 'ผู้ตรวจ', dataIndex: 'inspector_name' },
            { title: 'ผล', dataIndex: 'result', render: (v: string) => v === 'pass' ? <Tag color="success" icon={<CheckCircleOutlined />}>ไม่พบชำรุด</Tag> : <Tag color="error" icon={<ExclamationCircleOutlined />}>พบชำรุด</Tag> },
            { title: 'รายละเอียด', dataIndex: 'detail', render: (v: string | null) => v ?? '—' },
          ], d.inspections, 'ยังไม่มีผลตรวจ')}

          <Divider titlePlacement="left">ความชำรุด</Divider>
          {miniTable([
            { title: 'วันที่พบ', dataIndex: 'found_date', render: fmtDate },
            { title: 'รายละเอียด', dataIndex: 'detail' },
            { title: 'ผู้แจ้ง', dataIndex: 'reporter_name' },
            { title: 'แจ้งผู้รับจ้าง', dataIndex: 'notified_vendor_date', render: fmtDate },
            { title: 'สถานะ', dataIndex: 'fixed_date', render: (v: string | null) => v ? <Tag color="success" icon={<CheckCircleOutlined />}>ซ่อมเสร็จ {fmtDate(v)}</Tag> : <Tag color="error" icon={<ExclamationCircleOutlined />}>ค้าง</Tag> },
            ...(extra.defects ?? []),
          ], d.defects, 'ไม่มีรายการชำรุด')}

          <Divider titlePlacement="left">บันทึกแก้ไขสัญญา</Divider>
          {miniTable([
            { title: 'เลขที่', dataIndex: 'amendment_no' },
            { title: 'วันที่', dataIndex: 'amendment_date', render: fmtDate },
            { title: 'ประเภท', dataIndex: 'change_type', render: (v: string) => AMENDMENT_TYPES[v] },
            { title: 'รายละเอียด', dataIndex: 'detail' },
            { title: 'วันหมดประกัน', dataIndex: 'new_warranty_end_date', render: (v: string | null, r: any) => v ? <>{fmtDate(r.old_warranty_end_date)} → {fmtDate(v)}</> : '—' },
            { title: 'เดือนประกัน', dataIndex: 'add_warranty_months', align: 'right', render: (v: number) => v ? (v > 0 ? `+${v}` : v) : '—' },
          ], d.amendments, 'ไม่มีการแก้ไขสัญญา')}

          {d.audit?.length > 0 && (
            <>
              <Divider titlePlacement="left">ประวัติการทำรายการ</Divider>
              {miniTable([
                { title: 'เวลา', dataIndex: 'created_at', render: (v: string) => dayjs(v).locale('th').format('DD/MM/BBBB HH:mm') },
                { title: 'ผู้ทำรายการ', dataIndex: 'actor_name' },
                { title: 'รายการ', dataIndex: 'action' },
                { title: 'ข้อมูล', dataIndex: 'entity' },
              ], d.audit, '')}
            </>
          )}
        </>
      )}
    </Drawer>
  )
}
