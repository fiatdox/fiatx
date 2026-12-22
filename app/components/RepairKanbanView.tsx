'use client'
// Kanban board แสดงสถานะงานซ่อมแบบอ่านอย่างเดียว — หน้าตาเดียวกับบอร์ดหน้า "จัดการงานซ่อม"
// แต่ไม่มีปุ่มจัดการใด ๆ เหลือเฉพาะปุ่มรายละเอียด ใช้ในหน้าแจ้งซ่อม (/information-technology/maintenance)
import { useEffect, useState } from 'react'
import { Button } from 'antd'
import {
  ClockCircleOutlined, UserOutlined, EnvironmentOutlined, BarcodeOutlined,
  ToolOutlined, InfoCircleOutlined, CheckSquareOutlined, CloseCircleOutlined, MedicineBoxOutlined,
} from '@ant-design/icons'
import { Pill, categoryTone, priorityTone, useTone, type ToneName } from './repairTone'

// แถวข้อมูลดิบจาก API /it/repair-requests — ใช้เฉพาะ field ที่บอร์ดต้องแสดง
export interface RepairKanbanRow {
  it_repair_request_id: number
  equipment_number?: string | null
  brand?: string | null
  location?: string | null
  problem_description: string
  created_at: string
  equipment_type_name?: string
  problem_category_name?: string
  priority_name?: string
  process_status_id: number
  created_by_name?: string
  major_name?: string
  submajor_name?: string | null   // หอผู้ป่วย/หน่วยงานย่อยของผู้แจ้ง
  assigned_to_name?: string | null
  estimated_days?: number | null
  estimated_completion_date?: string | null
  technician_priority_name?: string | null
}

interface Extension {
  days: number
  reason: string
  date: string
  by?: string
  prevDueIso?: string
  newDueIso?: string
}

// ── ขั้นตอนออกเอกสาร / ติดตาม PO (อ่านอย่างเดียว — เหมือนบอร์ดหน้า manage) ──
interface WorkStep {
  id: number
  step_code: string
  name_th: string
  sort_order: number
}

// ขั้นตอนติดตาม PO ของพัสดุ (คอลัมน์ po_processing) — รายการคงที่ เช่นเดียวกับหน้า manage
const PO_TRACKING_STEPS: WorkStep[] = [
  { id: 1, step_code: 'pr_approved', name_th: 'อนุมัติ PR แล้ว', sort_order: 1 },
  { id: 2, step_code: 'po_approved', name_th: 'อนุมัติ PO แล้ว', sort_order: 2 },
]

// สถานะ PR จากระบบพัสดุ (ตรวจว่าออกเลข/อนุมัติแล้วหรือยัง)
interface PrStatus {
  found: boolean
  issued: boolean
  requestNo?: string
  approveDate?: string
  poApproveDate?: string
  paidStatusName?: string
}

// ข้อมูลความคืบหน้าออกเอกสาร/ติดตาม PO ต่อคำร้อง — โหลดจาก API
interface PrInfo {
  prStatus?: PrStatus
  prNumber?: string
  prTaskSteps?: number[]
  prTaskNote?: string
}

// ── คอลัมน์ตาม process_status_id (ชุดเดียวกับหน้า manage + เสร็จสิ้น/ยกเลิกต่อท้าย) ──
// คอลัมน์รออนุมัติรวม 2 สถานะ: 6 = รอหัวหน้า IT, 9 = หัวหน้า IT อนุมัติแล้ว รอหัวหน้าภารกิจ
const COLUMNS: { key: string; ids: number[]; title: string; accent: ToneName }[] = [
  { key: 'pending',     ids: [1],    title: 'รอดำเนินการ',                              accent: 'amber' },
  { key: 'in_progress', ids: [2],    title: 'กำลังดำเนินการ',                            accent: 'cyan' },
  { key: 'approval',    ids: [6, 9], title: 'รออนุมัติหัวหน้า IT / หัวหน้าภารกิจ',       accent: 'violet' },
  { key: 'pr',          ids: [3],    title: 'ออกใบ PR เจ้าหน้าที่ IT',                   accent: 'orange' },
  { key: 'po',          ids: [7],    title: 'ขั้นตอน PO โดยพัสดุ / เสนอผู้อำนวยการ',     accent: 'teal' },
  { key: 'delivery',    ids: [8],    title: 'รอรับของ / รับอะไหล่',                      accent: 'blue' },
]

// ── Date helpers (พ.ศ.) ──
const fmtDate = (iso: string): string => {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear() + 543}`
}

const fmtDateTime = (iso?: string): string | null => {
  if (!iso) return null
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return `${fmtDate(iso)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} น.`
}

const daysSince = (iso: string): number | null => {
  const from = new Date(iso)
  if (isNaN(from.getTime())) return null
  return Math.max(0, Math.floor((Date.now() - from.getTime()) / 86400000))
}

const daysTone = (days: number): ToneName => (days <= 3 ? 'green' : days <= 7 ? 'amber' : days <= 14 ? 'orange' : 'red')

const daysUntil = (iso?: string): number | null => {
  if (!iso) return null
  const due = new Date(iso)
  if (isNaN(due.getTime())) return null
  const t = new Date(); t.setHours(0, 0, 0, 0)
  due.setHours(0, 0, 0, 0)
  return Math.round((due.getTime() - t.getTime()) / 86400000)
}

const dueStatus = (left: number): { tone: ToneName; label: string } => {
  if (left > 1)   return { tone: 'green', label: `เหลืออีก ${left} วัน` }
  if (left === 1) return { tone: 'amber', label: 'เหลืออีก 1 วัน' }
  if (left === 0) return { tone: 'amber', label: 'ครบกำหนดวันนี้' }
  return { tone: 'red', label: `เกินกำหนด ${Math.abs(left)} วัน` }
}

// กำหนดเสร็จล่าสุด — ถ้าเคยผลัดสัญญา ใช้กำหนดใหม่ของครั้งล่าสุด (extensions[0])
const effectiveDueIso = (row: RepairKanbanRow, exts: Extension[]): string | undefined => {
  const base = row.estimated_completion_date ?? undefined
  const latest = exts[0]?.newDueIso
  if (!latest) return base
  if (!base) return latest
  return new Date(latest) > new Date(base) ? latest : base
}

// กำหนดเสร็จครั้งแรกที่สัญญาไว้ — กำหนดเดิมของการขอครั้งแรกสุด
const originalDueIso = (row: RepairKanbanRow, exts: Extension[]): string | undefined => {
  const first = exts[exts.length - 1]?.prevDueIso
  return first ?? row.estimated_completion_date ?? undefined
}

// ประวัติผลัดสัญญาต่อท้ายการ์ด — ย่อเหลือรายการล่าสุด กดขยายดูทั้งหมดได้ (กันการ์ดยาว)
const ExtensionHistory = ({ exts }: { exts: Extension[] }) => {
  const amber = useTone()('amber')
  const [open, setOpen] = useState(false)
  if (exts.length === 0) return null
  const shown = open ? exts : exts.slice(0, 1)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 6 }}>
      {shown.map((ex, i) => (
        <div key={i} style={{
          fontSize: 13, lineHeight: 1.5, padding: '3px 7px', borderRadius: 6,
          background: amber.bg, border: `1px dashed ${amber.bd}`,
        }}>
          <span style={{ color: amber.fg, fontWeight: 700 }}>+{ex.days} วัน</span>
          {ex.newDueIso && <span style={{ color: 'var(--app-text)' }}> → กำหนดใหม่ {fmtDate(ex.newDueIso)}</span>}
          <span style={{ color: 'var(--app-text)' }}> · {ex.date}</span>
          <div style={{ color: 'var(--app-text)' }}>
            {ex.reason}
            {ex.by && <span style={{ color: 'var(--app-text)' }}> — {ex.by}</span>}
          </div>
        </div>
      ))}
      {exts.length > 1 && (
        <button
          type="button" aria-expanded={open}
          onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
          style={{ fontSize: 13, color: amber.fg, background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }}
        >
          {open ? '▲ ย่อประวัติผลัดสัญญา' : `▼ ดูประวัติผลัดสัญญาทั้งหมด (${exts.length} ครั้ง)`}
        </button>
      )}
    </div>
  )
}

export default function RepairKanbanView({
  rows,
  onDetail,
}: {
  rows: RepairKanbanRow[]
  onDetail?: (row: RepairKanbanRow) => void
}) {
  const tone = useTone()
  // ประวัติผลัดสัญญาต่อคำร้อง — โหลดจาก API เฉพาะงานที่ช่างรับแล้ว
  const [extMap, setExtMap] = useState<Record<number, Extension[]>>({})
  // เช็กลิสต์ขั้นงาน (ออกเอกสาร) + ความคืบหน้า PR/PO ต่อคำร้อง
  const [workSteps, setWorkSteps] = useState<WorkStep[]>([])
  const [prMap, setPrMap] = useState<Record<number, PrInfo>>({})

  // เลือกชุดเช็คลิสต์ตามสถานะ — คอลัมน์ PO ใช้ขั้นตอนติดตาม PO, ที่เหลือใช้ขั้นงานช่าง/IT
  const stepsFor = (statusId: number): WorkStep[] =>
    statusId === 7 ? PO_TRACKING_STEPS : workSteps

  // โหลดนิยามขั้นงานครั้งเดียว — ใช้แสดงเช็คลิสต์บนการ์ดช่วงออกเอกสาร
  useEffect(() => {
    fetch('/api/v1/it/repair-work-steps')
      .then(res => res.json())
      .then(json => {
        if (json.success && Array.isArray(json.data)) {
          setWorkSteps([...json.data].sort((a: WorkStep, b: WorkStep) => a.sort_order - b.sort_order))
        }
      })
      .catch(() => {})
  }, [])

  // โหลดความคืบหน้า/เลข PR/สถานะพัสดุ เฉพาะคอลัมน์ออกใบ PR (3) และ PO (7)
  useEffect(() => {
    const targets = rows.filter(r => r.process_status_id === 3 || r.process_status_id === 7)
    if (targets.length === 0) return
    targets.forEach(r => {
      const id = r.it_repair_request_id
      // ความคืบหน้าล่าสุด → เช็คลิสต์ขั้นงานที่ทำเสร็จ + หมายเหตุ
      fetch(`/api/v1/it/repair-requests/${id}/progress`)
        .then(res => res.json())
        .then(json => {
          if (json.success && Array.isArray(json.data)) {
            const latest = json.data[0]
            setPrMap(prev => ({
              ...prev,
              [id]: {
                ...prev[id],
                prTaskSteps: latest ? latest.completed_steps.map((s: { id: number }) => s.id) : [],
                prTaskNote: latest?.note || undefined,
              },
            }))
          }
        })
        .catch(() => {})
      // เลขที่ใบ PR ที่บันทึกไว้ในฐานข้อมูล
      fetch(`/api/v1/it/repair-requests/${id}/pr`)
        .then(res => res.json())
        .then(json => {
          const d = json?.data
          if (json?.success && d) {
            setPrMap(prev => ({ ...prev, [id]: { ...prev[id], prNumber: d.pr_number || undefined } }))
          }
        })
        .catch(() => {})
      // สถานะ PR จากระบบพัสดุ — เฉพาะคอลัมน์ PO เพื่อแสดงวันที่อนุมัติ
      if (r.process_status_id === 7) {
        fetch(`/api/v1/it/repair-requests/${id}/pr-status`)
          .then(res => res.json())
          .then(json => {
            const d = json?.data
            if (json?.success && d) {
              setPrMap(prev => ({
                ...prev,
                [id]: {
                  ...prev[id],
                  prStatus: {
                    found: !!d.found,
                    issued: !!d.issued,
                    requestNo: d.request_no || undefined,
                    approveDate: d.stock_approve_date || undefined,
                    poApproveDate: d.request_receive_date || undefined,
                    paidStatusName: d.paid_status_name || undefined,
                  },
                },
              }))
            }
          })
          .catch(() => {})
      }
    })
  }, [rows])

  useEffect(() => {
    const targets = rows.filter(r => r.process_status_id !== 1)
    if (targets.length === 0) return
    Promise.all(targets.map(r =>
      fetch(`/api/v1/it/repair-requests/${r.it_repair_request_id}/extensions`)
        .then(res => res.json())
        .then(json => [
          r.it_repair_request_id,
          (json.success && Array.isArray(json.data))
            ? json.data.map((e: {
                extension_days: number; extension_reason: string; requested_at: string
                requested_by_name?: string; previous_estimated_completion_date?: string; new_estimated_completion_date?: string
              }): Extension => ({
                days:       e.extension_days,
                reason:     e.extension_reason,
                date:       fmtDateTime(e.requested_at) ?? '',
                by:         e.requested_by_name || undefined,
                prevDueIso: e.previous_estimated_completion_date || undefined,
                newDueIso:  e.new_estimated_completion_date || undefined,
              }))
            : [],
        ] as const)
        .catch(() => [r.it_repair_request_id, []] as const)
    )).then(entries => {
      setExtMap(Object.fromEntries(entries.filter(([, v]) => v.length > 0)))
    })
  }, [rows])

  // แถบกำหนดเวลาซ่อม — สัญญาแรก / ผลัดสัญญา / กำหนดล่าสุด (เหมือนบอร์ดหน้า manage)
  const renderDue = (row: RepairKanbanRow, exts: Extension[]) => {
    const dueIso = effectiveDueIso(row, exts)
    const left = daysUntil(dueIso)
    if (left === null) return null
    const ds = dueStatus(left)
    const dc = tone(ds.tone)
    const firstIso = originalDueIso(row, exts)
    return (
      <div style={{
        display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 5px', marginBottom: 6, fontSize: 13,
        padding: '4px 7px', borderRadius: 6, background: dc.bg, border: `1px solid ${dc.bd}`,
      }}>
        <ClockCircleOutlined style={{ fontSize: 13, color: dc.fg }} />
        {exts.length > 0 && firstIso ? (
          <>
            <span style={{ color: 'var(--app-text)' }}>สัญญาแรก {fmtDate(firstIso)}</span>
            <span style={{ color: 'var(--app-text)' }}>·</span>
            <span style={{ color: tone('amber').fg, fontWeight: 700 }}>ผลัดสัญญา {exts.length} ครั้ง</span>
            <span style={{ color: 'var(--app-text)' }}>·</span>
            {dueIso && <span style={{ color: 'var(--app-text)', fontWeight: 600 }}>ล่าสุด {fmtDate(dueIso)}</span>}
          </>
        ) : (
          <>
            {row.estimated_days != null && (
              <>
                <span style={{ color: 'var(--app-text)' }}>ขอเวลา {row.estimated_days} วัน</span>
                <span style={{ color: 'var(--app-text)' }}>·</span>
              </>
            )}
            {dueIso && <span style={{ color: 'var(--app-text)' }}>กำหนดเสร็จ {fmtDate(dueIso)}</span>}
          </>
        )}
        <span style={{ color: 'var(--app-text)' }}>·</span>
        <span style={{ color: dc.fg, fontWeight: 600 }}>{ds.label}</span>
      </div>
    )
  }

  return (
    <div style={{ overflowX: 'auto', paddingBottom: 8 }}>
      <div style={{ display: 'flex', gap: 10, minWidth: 'max-content', alignItems: 'flex-start', padding: '4px 2px 12px' }}>
        {COLUMNS.map(col => {
          const items = rows
            .filter(r => col.ids.includes(r.process_status_id))
            .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
          const c = tone(col.accent)
          return (
            <div key={col.key} style={{ width: 290, flexShrink: 0 }}>
              {/* Column header */}
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 56,
                padding: '8px 12px', borderRadius: 10, marginBottom: 8, background: c.solid, color: '#fff',
              }}>
                <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35 }}>{col.title}</span>
                <span style={{ background: '#fff', color: c.solid, borderRadius: 999, minWidth: 28, textAlign: 'center', padding: '1px 8px', fontSize: 14, fontWeight: 800 }}>{items.length}</span>
              </div>
              {/* Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, minHeight: 80 }}>
                {items.length === 0 && (
                  <div style={{
                    textAlign: 'center', color: 'var(--app-text-3)', padding: '24px 0',
                    border: '1px dashed var(--app-border-strong)', borderRadius: 8, fontSize: 14,
                  }}>ไม่มีงาน</div>
                )}
                {items.map(r => {
                  const days = ![5, 10].includes(r.process_status_id) ? daysSince(r.created_at) : null
                  const exts = extMap[r.it_repair_request_id] ?? []
                  const info: PrInfo = prMap[r.it_repair_request_id] ?? {}
                  return (
                    <div key={r.it_repair_request_id}
                      onClick={() => onDetail?.(r)}
                      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 6px 16px rgba(15,23,42,.22)'; e.currentTarget.style.transform = 'translateY(-2px)' }}
                      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 3px rgba(15,23,42,0.08), 0 1px 2px rgba(15,23,42,0.04)'; e.currentTarget.style.transform = 'none' }}
                      style={{
                        background: 'var(--app-surface)',
                        border: '1px solid var(--app-border-strong)',
                        borderLeft: `4px solid ${c.bd}`,
                        borderRadius: 8, padding: '10px 11px',
                        cursor: 'pointer', transition: 'box-shadow .18s, transform .18s',
                        boxShadow: '0 1px 3px rgba(15,23,42,0.08), 0 1px 2px rgba(15,23,42,0.04)',
                      }}>
                      {/* Row 1: id + days + urgency */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 4 }}>
                        <code style={{ color: 'var(--app-text)', fontSize: 14, fontWeight: 700 }}>
                          IT-{String(r.it_repair_request_id).padStart(4, '0')}
                        </code>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          {days !== null && (
                            <span style={{ fontSize: 13, color: tone(daysTone(days)).fg, fontWeight: 600, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                              <ClockCircleOutlined style={{ fontSize: 12 }} />{days} วัน
                            </span>
                          )}
                          <Pill tone={priorityTone(r.priority_name)}>{r.priority_name ?? '-'}</Pill>
                        </div>
                      </div>
                      {/* Row 2: brand + type */}
                      <div style={{ color: 'var(--app-text)', fontWeight: 600, fontSize: 15, marginBottom: 2, lineHeight: 1.4 }}>
                        {r.brand || r.equipment_type_name}
                        {r.equipment_type_name && r.brand && (
                          <span style={{ color: 'var(--app-text-3)', fontSize: 13, fontWeight: 400 }}> · {r.equipment_type_name}</span>
                        )}
                      </div>
                      {/* Row 3: asset no */}
                      {r.equipment_number && (
                        <div style={{ color: tone('orange').fg, fontSize: 13, fontFamily: 'monospace', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <BarcodeOutlined style={{ fontSize: 13 }} />{r.equipment_number}
                        </div>
                      )}
                      {/* หอผู้ป่วย/หน่วยงานของผู้แจ้ง — เด่นกว่าแถวอื่น ช่างรู้ทันทีว่าต้องไปที่ไหน */}
                      {r.submajor_name?.trim() && (
                        <div data-testid="kanban-ward" title="หอผู้ป่วย / หน่วยงานผู้แจ้ง" style={{
                          color: tone('blue').fg, fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'flex-start', gap: 4,
                          marginBottom: 3, lineHeight: 1.35,
                        }}>
                          <MedicineBoxOutlined style={{ fontSize: 14, marginTop: 2 }} />{r.submajor_name.trim()}
                        </div>
                      )}
                      {/* Row 4: location */}
                      {r.location && (
                        <div style={{ color: 'var(--app-text-2)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, marginBottom: 3 }}>
                          <EnvironmentOutlined style={{ fontSize: 13 }} />{r.location}
                        </div>
                      )}
                      {/* Row 5: requester + dept */}
                      {r.created_by_name && (
                        <div style={{ color: 'var(--app-text)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, marginBottom: 1 }}>
                          <UserOutlined style={{ fontSize: 13 }} />{r.created_by_name}
                        </div>
                      )}
                      {r.major_name && (
                        <div style={{ color: 'var(--app-text-3)', fontSize: 13, marginLeft: 14, marginBottom: 5 }}>{r.major_name}</div>
                      )}
                      {/* วันเวลาที่ส่งคำขอ */}
                      {fmtDateTime(r.created_at) && (
                        <div style={{ color: 'var(--app-text-3)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, marginBottom: 5 }}>
                          <ClockCircleOutlined style={{ fontSize: 13 }} />
                          <span>ส่งคำขอ {fmtDateTime(r.created_at)}</span>
                        </div>
                      )}
                      {/* Row 6: category */}
                      {r.problem_category_name && (
                        <div style={{ marginBottom: 4 }}>
                          <Pill tone={categoryTone(r.problem_category_name)}>{r.problem_category_name}</Pill>
                        </div>
                      )}
                      {/* Row 7: symptom */}
                      <div style={{ color: 'var(--app-text)', fontSize: 14, marginBottom: 5, lineHeight: 1.5 }}>
                        “{r.problem_description.length > 60 ? r.problem_description.slice(0, 60) + '…' : r.problem_description}”
                      </div>
                      {/* เส้นคั่น — แยกข้อมูลคำร้องออกจากส่วนงานของช่าง (ลำดับเดียวกับหน้า manage) */}
                      {r.assigned_to_name && (
                        <>
                          <div style={{ borderTop: '1px dashed var(--app-border-strong)', margin: '6px 0 7px' }} />
                          <div style={{ color: tone('green').fg, fontSize: 13, fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <ToolOutlined style={{ fontSize: 12 }} />{r.assigned_to_name}
                          </div>
                        </>
                      )}
                      {/* ความเร่งด่วนที่ช่างประเมิน */}
                      {r.technician_priority_name && (() => {
                        const dot = tone(priorityTone(r.technician_priority_name)).bd
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6, fontSize: 13 }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: dot, flexShrink: 0 }} />
                            <span style={{ color: 'var(--app-text-3)' }}>ช่างประเมิน:</span>
                            <span style={{ color: 'var(--app-text)', fontWeight: 600 }}>{r.technician_priority_name}</span>
                          </div>
                        )
                      })()}
                      {/* กำหนดเวลาซ่อม + ผลัดสัญญา (เฉพาะงานที่กำลังซ่อม) */}
                      {r.process_status_id === 2 && renderDue(r, exts)}
                      {/* ประวัติผลัดสัญญา — ต่อท้ายการ์ด */}
                      <ExtensionHistory exts={exts} />
                      {/* เลขที่ใบ PR บนหัวการ์ด — รวมคอลัมน์ PO ด้วย (ใช้เลขที่บันทึกไว้ หรือ request_no จากพัสดุ) */}
                      {(() => {
                        const prNo = info.prNumber ?? (r.process_status_id === 7 ? info.prStatus?.requestNo : undefined)
                        if (!prNo) return null
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4, flexWrap: 'wrap' }}>
                            <span style={{ color: 'var(--app-text-3)', fontSize: 13 }}>เลขที่ PR</span>
                            <code style={{ color: tone('orange').fg, fontSize: 13, background: tone('orange').bg, padding: '1px 5px', borderRadius: 4, fontWeight: 700 }}>
                              {prNo}
                            </code>
                          </div>
                        )
                      })()}
                      {/* ความคืบหน้างาน (ออกเอกสาร / ขั้นตอน PO) — เช็คลิสต์อ่านอย่างเดียว เหมือนหน้า manage */}
                      {(r.process_status_id === 3 || r.process_status_id === 7) && ((info.prTaskSteps && info.prTaskSteps.length > 0) || info.prTaskNote || (r.process_status_id === 7 && (info.prStatus?.found || info.prStatus?.issued))) && (() => {
                        const cardSteps = stepsFor(r.process_status_id)
                        const sel = info.prTaskSteps ?? []
                        const isPo = r.process_status_id === 7
                        const ac = tone(isPo ? 'teal' : 'orange')
                        // PO นับจากสถานะพัสดุเท่านั้น: issued → 'อนุมัติ PR แล้ว', request_receive_date → 'อนุมัติ PO แล้ว'
                        let done: Set<number>
                        if (isPo) {
                          const ps = info.prStatus
                          done = new Set<number>()
                          cardSteps.forEach(s => {
                            if (s.step_code === 'pr_approved' && (ps?.issued || ps?.poApproveDate)) done.add(s.id)
                            if (s.step_code === 'po_approved' && ps?.poApproveDate) done.add(s.id)
                          })
                        } else {
                          done = new Set(sel)
                        }
                        return (
                          <div style={{
                            marginBottom: 6, fontSize: 13,
                            padding: '5px 7px', borderRadius: 6, background: ac.bg, border: `1px solid ${ac.bd}`,
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
                              <ToolOutlined style={{ fontSize: 13, color: ac.fg }} />
                              <span style={{ color: 'var(--app-text)' }}>
                                ความคืบหน้างาน{' '}
                                <span style={{ color: ac.fg, fontWeight: 700 }}>{done.size}/{cardSteps.length} ขั้น</span>
                              </span>
                            </div>
                            {cardSteps.map(s => {
                              const checked = done.has(s.id)
                              // ไม่มีข้อมูลยืนยันการอนุมัติ (found:false หรือ pr-status โหลดไม่ได้) → ขึ้นกากบาท
                              const notFound = isPo && (s.step_code === 'pr_approved' || s.step_code === 'po_approved') && !info.prStatus?.found
                              return (
                                <div key={s.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 4, lineHeight: 1.5 }}>
                                  {notFound
                                    ? <CloseCircleOutlined style={{ fontSize: 13, marginTop: 1, color: tone('red').fg }} />
                                    : <CheckSquareOutlined style={{ fontSize: 13, marginTop: 1, color: checked ? tone('green').fg : 'var(--app-text)' }} />}
                                  <span style={{ color: notFound ? 'var(--app-text)' : (checked ? 'var(--app-text)' : 'var(--app-text)') }}>
                                    {s.name_th}
                                    {notFound && <span style={{ color: tone('red').fg, marginLeft: 4 }}>· ไม่พบข้อมูล</span>}
                                    {isPo && s.step_code === 'pr_approved' && (() => {
                                      const prNo = info.prNumber ?? info.prStatus?.requestNo
                                      return (
                                        <>
                                          {prNo && <span style={{ marginLeft: 4 }}>เลขที่ <code style={{ color: tone('orange').fg, fontSize: 13 }}>{prNo}</code></span>}
                                          {info.prStatus?.issued && info.prStatus.approveDate && (
                                            <span style={{ color: tone('green').fg, marginLeft: 4 }}>· อนุมัติวันที่ {fmtDate(info.prStatus.approveDate)}</span>
                                          )}
                                          {info.prStatus?.found && !info.prStatus.issued && (
                                            <span style={{ color: tone('amber').fg, marginLeft: 4 }}>· รออนุมัติพัสดุ</span>
                                          )}
                                        </>
                                      )
                                    })()}
                                    {isPo && s.step_code === 'po_approved' && info.prStatus?.poApproveDate && (
                                      <>
                                        <span style={{ color: tone('green').fg, marginLeft: 4 }}>· อนุมัติ PO วันที่ {fmtDate(info.prStatus.poApproveDate)}</span>
                                        {info.prStatus.paidStatusName && (
                                          <span style={{ color: tone('blue').fg, marginLeft: 4 }}>· {info.prStatus.paidStatusName}</span>
                                        )}
                                      </>
                                    )}
                                  </span>
                                </div>
                              )
                            })}
                            {info.prTaskNote && (
                              <div style={{ marginTop: 4, paddingTop: 4, borderTop: `1px dashed ${ac.bd}`, color: 'var(--app-text)', lineHeight: 1.5 }}>
                                <span style={{ color: 'var(--app-text)' }}>หมายเหตุ: </span>{info.prTaskNote}
                              </div>
                            )}
                          </div>
                        )
                      })()}
                      {/* Badge สถานะย่อย — แยกให้เห็นว่างานค้างอยู่ขั้นไหน */}
                      {r.process_status_id === 3 && !info.prNumber && (
                        <div style={{ marginBottom: 6 }}><Pill tone="orange">อยู่ขั้นออกใบ PR — รออะไหล่</Pill></div>
                      )}
                      {r.process_status_id === 6 && (
                        <div style={{ marginBottom: 6 }}><Pill tone="violet">รอหัวหน้า IT</Pill></div>
                      )}
                      {r.process_status_id === 9 && (
                        <div style={{ marginBottom: 6 }}><Pill tone="pink">หัวหน้า IT อนุมัติแล้ว — รอหัวหน้าภารกิจ</Pill></div>
                      )}
                      {r.process_status_id === 11 && (
                        <div style={{ marginBottom: 6 }}><Pill tone="cyan">อนุมัติซื้อทดแทนแล้ว</Pill></div>
                      )}
                      {/* สิทธิ์ดูอย่างเดียว — ไม่มีปุ่มจัดการ มีแค่ดูรายละเอียด */}
                      <Button size="small" block icon={<InfoCircleOutlined />}
                        style={{ fontSize: 14, marginTop: 4 }}
                        onClick={(e) => { e.stopPropagation(); onDetail?.(r) }}>
                        รายละเอียด
                      </Button>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
