'use client'
// Kanban board แสดงสถานะงานซ่อมแบบอ่านอย่างเดียว — หน้าตาเดียวกับบอร์ดหน้า "จัดการงานซ่อม"
// แต่ไม่มีปุ่มจัดการใด ๆ เหลือเฉพาะปุ่มรายละเอียด ใช้ในหน้าแจ้งซ่อม (/information-technology/maintenance)
import { useEffect, useState } from 'react'
import { Button } from 'antd'
import {
  ClockCircleOutlined, UserOutlined, EnvironmentOutlined, BarcodeOutlined,
  ToolOutlined, InfoCircleOutlined, CheckCircleOutlined, CloseCircleOutlined, FileTextOutlined,
} from '@ant-design/icons'
import { Pill, priorityTone, useTone, type ToneName } from './repairTone'
import s from './clean.module.css'
import k from './repairBoard.module.css'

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
  { key: 'in_progress', ids: [2],    title: 'กำลังดำเนินการ',                            accent: 'blue' },
  { key: 'approval',    ids: [6, 9], title: 'รอหัวหน้าอนุมัติ',       accent: 'violet' },
  { key: 'pr',          ids: [3],    title: 'ออกใบ PR',                   accent: 'pink' },
  { key: 'po',          ids: [7],    title: 'ขั้นตอน PO',     accent: 'teal' },
  { key: 'delivery',    ids: [8],    title: 'รอรับของ',                      accent: 'cyan' },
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
        display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 5px', fontSize: 14,
        padding: '8px 12px', borderRadius: 10, background: dc.bg,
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

  // ความคืบหน้าเอกสาร (ออกใบ PR = ช่างติ๊กเอง · ขั้น PO = ยึดสถานะจากระบบพัสดุ)
  const progress = (r: RepairKanbanRow, info: PrInfo) => {
    const isPo = r.process_status_id === 7, ps = info.prStatus
    if (r.process_status_id !== 3 && !isPo) return null
    if (!info.prTaskSteps?.length && !info.prTaskNote && !(isPo && (ps?.found || ps?.issued))) return null
    const steps = stepsFor(r.process_status_id)
    const doneOf = (x: WorkStep) => !isPo ? !!info.prTaskSteps?.includes(x.id)
      : x.step_code === 'pr_approved' ? !!(ps?.issued || ps?.poApproveDate) : x.step_code === 'po_approved' ? !!ps?.poApproveDate : false
    return (
      <div className={k.box}>
        <b>ความคืบหน้า {steps.filter(doneOf).length}/{steps.length} ขั้น</b>
        <ul className={k.steps}>
          {steps.map(x => {
            // ไม่มีข้อมูลยืนยันจากระบบพัสดุ (ไม่พบเลข PR หรือโหลดไม่ได้)
            const missing = isPo && !ps?.found, done = doneOf(x)
            const extra = missing ? 'ไม่พบข้อมูล'
              : isPo && x.step_code === 'pr_approved' ? (ps?.issued && ps.approveDate ? fmtDate(ps.approveDate) : !ps?.issued ? 'รออนุมัติพัสดุ' : '')
              : isPo && x.step_code === 'po_approved' && ps?.poApproveDate ? [fmtDate(ps.poApproveDate), ps.paidStatusName].filter(Boolean).join(' · ') : ''
            return (
              <li key={x.id} className={done ? k.done : ''}>
                {missing ? <CloseCircleOutlined style={{ color: tone('red').fg }} /> : done ? <CheckCircleOutlined style={{ color: tone('green').fg }} /> : <ClockCircleOutlined />}
                <span>{x.name_th}{extra && <em style={missing ? { color: tone('red').fg } : undefined}> {extra}</em>}</span>
              </li>
            )
          })}
        </ul>
        {info.prTaskNote && <p>{info.prTaskNote}</p>}
      </div>
    )
  }

  return (
    <div className={k.scroll}>
      <div className={k.board}>
        {COLUMNS.map(col => {
          const items = rows
            .filter(r => col.ids.includes(r.process_status_id))
            .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
          return (
            <section key={col.key} className={k.col} aria-label={col.title} style={{ ['--t' as string]: tone(col.accent).bd, ['--h' as string]: tone(col.accent).solid }}>
              <h2>{col.title}<span className={k.count}>{items.length}</span></h2>
              {items.length === 0 && <div className={k.none}>ไม่มีงาน</div>}
              {items.map(r => {
                const days = daysSince(r.created_at)
                const exts = extMap[r.it_repair_request_id] ?? []
                const info: PrInfo = prMap[r.it_repair_request_id] ?? {}
                const prNo = info.prNumber ?? (r.process_status_id === 7 ? info.prStatus?.requestNo : undefined)
                const ward = r.submajor_name?.trim()
                return (
                  <article key={r.it_repair_request_id} className={`${k.card} ${k.click}`} onClick={() => onDetail?.(r)}>
                    <header>
                      <span className={s.no}>IT-{String(r.it_repair_request_id).padStart(4, '0')}</span>
                      <Pill tone={priorityTone(r.priority_name)}>{r.priority_name ?? '-'}</Pill>
                    </header>
                    <h3>{r.brand || r.equipment_type_name}</h3>
                    <div className={s.sub}>{[r.brand ? r.equipment_type_name : null, r.problem_category_name].filter(Boolean).join(' · ')}</div>
                    <p className={k.symptom} title={r.problem_description}>{r.problem_description}</p>
                    <ul className={k.meta}>
                      {/* หอผู้ป่วย/หน่วยงานของผู้แจ้ง เด่นกว่าแถวอื่น ช่างรู้ทันทีว่าต้องไปที่ไหน */}
                      <li className={k.where} data-testid="kanban-ward"><EnvironmentOutlined /><span>{[ward || r.major_name, r.location].filter(Boolean).join(' · ') || '-'}</span></li>
                      {r.created_by_name && <li><UserOutlined /><span>{r.created_by_name}{ward && r.major_name ? ` · ${r.major_name}` : ''}</span></li>}
                      {r.equipment_number && <li><BarcodeOutlined /><span>{r.equipment_number}</span></li>}
                      <li><ClockCircleOutlined /><span>แจ้ง {fmtDateTime(r.created_at)}{days ? <> <b style={{ color: tone(daysTone(days)).fg }}>({days} วันแล้ว)</b></> : null}</span></li>
                      {r.assigned_to_name && <li><ToolOutlined /><span>ช่าง {r.assigned_to_name}{r.technician_priority_name ? <> · ประเมิน <b style={{ color: tone(priorityTone(r.technician_priority_name)).fg }}>{r.technician_priority_name}</b></> : null}</span></li>}
                      {prNo && <li><FileTextOutlined /><span>PR <b>{prNo}</b></span></li>}
                    </ul>
                    {/* สถานะย่อย — แยกให้เห็นว่างานค้างอยู่ขั้นไหน */}
                    {r.process_status_id === 3 && !info.prNumber && <div><Pill tone="pink">อยู่ขั้นออกใบ PR</Pill></div>}
                    {r.process_status_id === 6 && <div><Pill tone="violet">รอหัวหน้า IT</Pill></div>}
                    {r.process_status_id === 9 && <div><Pill tone="pink">รอหัวหน้ากลุ่มภารกิจ</Pill></div>}
                    {r.process_status_id === 2 && renderDue(r, exts)}
                    <ExtensionHistory exts={exts} />
                    {progress(r, info)}
                    {/* ดูอย่างเดียว — ไม่มีปุ่มจัดการ */}
                    <footer><Button icon={<InfoCircleOutlined />} onClick={e => { e.stopPropagation(); onDetail?.(r) }}>รายละเอียด</Button></footer>
                  </article>
                )
              })}
            </section>
          )
        })}
      </div>
    </div>
  )
}
