'use client'
// แผนงาน (Gantt) ของคำขอพัฒนาระบบ — ผู้พัฒนาลากแถบเพื่อเลื่อน/ยืดช่วงงานรายสัปดาห์ · ผู้ขอเห็นแบบอ่านอย่างเดียว
// ไม่พึ่งไลบรารี Gantt: วาดด้วย div + pointer events (ลากเลื่อน = ทั้งแถบ, ลากขอบซ้าย/ขวา = ยืด/หด)
import React, { useEffect, useRef, useState } from 'react'
import { Alert, App, Button, DatePicker, Empty, Form, Input, Modal, Popconfirm, Select, Slider, Tooltip } from 'antd'
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined, SaveOutlined, ThunderboltOutlined, UndoOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import g from './gantt.module.css'

export type Phase = 'analysis' | 'design' | 'develop' | 'test' | 'deploy' | 'other'
export interface DevTask { id?: number; name: string; phase: Phase; start_date: string; end_date: string; progress: number; note: string | null }

export const PHASE: Record<Phase, { label: string; color: string }> = {
  analysis: { label: 'วิเคราะห์', color: '#0891b2' },
  design: { label: 'ออกแบบ', color: '#6366f1' },
  develop: { label: 'พัฒนา', color: '#d97706' },
  test: { label: 'ทดสอบ', color: '#7c3aed' },
  deploy: { label: 'ส่งมอบ/อบรม', color: '#16a34a' },
  other: { label: 'อื่น ๆ', color: '#64748b' },
}
const PHASES = Object.keys(PHASE) as Phase[]

// ── วันที่: ใช้เลขวันแบบ UTC กันปัญหาเขตเวลา ──
const MS = 86_400_000
const dn = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / MS) }
const ds = (n: number) => new Date(n * MS).toISOString().slice(0, 10)
const todayN = () => { const t = new Date(); return Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / MS) }
const mondayOf = (n: number) => n - ((new Date(n * MS).getUTCDay() + 6) % 7)
const short = (n: number) => new Date(n * MS).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const span = (t: DevTask) => dn(t.end_date) - dn(t.start_date) + 1
const isLate = (t: DevTask, today: number) => t.progress < 100 && dn(t.end_date) < today

/** ความคืบหน้ารวม (ถ่วงตามจำนวนวัน) — สูตรเดียวกับ backend */
export const planProgress = (tasks: DevTask[]) => {
  const days = tasks.reduce((a, t) => a + span(t), 0)
  return days ? Math.round(tasks.reduce((a, t) => a + t.progress * span(t), 0) / days) : 0
}

// ── สรุปรายสัปดาห์: สัปดาห์นี้ทำอะไร สัปดาห์หน้าทำอะไร ──
export function WeekSummary({ tasks }: { tasks: DevTask[] }) {
  const today = todayN()
  const mon = mondayOf(today)
  const weeks = [
    { title: 'สัปดาห์นี้', from: mon, to: mon + 6 },
    { title: 'สัปดาห์หน้า', from: mon + 7, to: mon + 13 },
  ]
  const late = tasks.filter(t => isLate(t, today))
  return (
    <div className={g.weeks}>
      {weeks.map(w => {
        const items = tasks.filter(t => dn(t.start_date) <= w.to && dn(t.end_date) >= w.from)
        return (
          <div key={w.title} className={g.week}>
            <div className={g.weekHead}><b>{w.title}</b><span>{short(w.from)} – {short(w.to)}</span></div>
            {items.length === 0 ? <div className={g.weekNone}>ไม่มีงานตามแผน</div> : items.map((t, i) => (
              <div key={i} className={g.weekItem}>
                <i style={{ background: PHASE[t.phase].color }} />
                <span className={g.weekName}>{t.name}</span>
                <span className={t.progress === 100 ? g.weekDone : isLate(t, today) ? g.weekLate : g.weekPct}>
                  {t.progress === 100 ? 'เสร็จแล้ว' : `${t.progress}%`}
                </span>
              </div>
            ))}
          </div>
        )
      })}
      {late.length > 0 && (
        <div className={`${g.week} ${g.weekWarn}`}>
          <div className={g.weekHead}><b>เลยกำหนดแต่ยังไม่เสร็จ</b><span>{late.length} งาน</span></div>
          {late.map((t, i) => (
            <div key={i} className={g.weekItem}>
              <i style={{ background: PHASE[t.phase].color }} />
              <span className={g.weekName}>{t.name}</span>
              <span className={g.weekLate}>{t.progress}% · ครบ {short(dn(t.end_date))}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── แผนภูมิ Gantt ──
const DAY_W = 20 // px ต่อวัน (1 สัปดาห์ = 140px)
type Drag = { idx: number; mode: 'move' | 'start' | 'end'; delta: number }
const applyDrag = (tasks: DevTask[], { idx, mode, delta }: Drag) => tasks.map((t, i) => {
  if (i !== idx || !delta) return t
  let s = dn(t.start_date), e = dn(t.end_date)
  if (mode === 'move') { s += delta; e += delta }
  else if (mode === 'start') s = Math.min(e, s + delta)
  else e = Math.max(s, e + delta)
  return { ...t, start_date: ds(s), end_date: ds(e) }
})

export function GanttChart({ tasks, editable = false, onChange, onEdit }: {
  tasks: DevTask[]; editable?: boolean; onChange?: (next: DevTask[]) => void; onEdit?: (idx: number) => void
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const today = todayN()

  // แถบที่กำลังลาก → แสดงตำแหน่งชั่วคราว
  const shown = drag ? applyDrag(tasks, drag) : tasks

  // ช่วงเวลาของแผนภูมิอิงแผนก่อนลาก — ไม่ให้แกนเลื่อนใต้เมาส์ระหว่างลาก
  const starts = tasks.map(t => dn(t.start_date)), ends = tasks.map(t => dn(t.end_date))
  const origin = mondayOf(Math.min(today, ...starts) - (editable ? 7 : 0))
  const last = Math.max(today + 21, ...ends) + (editable ? 14 : 0)
  const weekCount = Math.ceil((last - origin + 1) / 7)
  const width = weekCount * 7 * DAY_W
  const thisMon = mondayOf(today)

  // เปิดมาให้เห็นสัปดาห์นี้ (เหลือสัปดาห์ก่อนหน้าไว้เล็กน้อย)
  const wrapRef = useRef<HTMLDivElement>(null)
  const nowLeft = (thisMon - origin) * DAY_W
  const firstLeft = useRef(nowLeft)
  useEffect(() => { const el = wrapRef.current; if (el) el.scrollLeft = Math.max(0, firstLeft.current - (el.clientWidth > 700 ? 7 : 1) * DAY_W) }, [])

  // ฟังที่ window ระหว่างลาก — เมาส์หลุดออกนอกแถบก็ยังลากต่อได้ (pointer capture หลุดได้ในบางเบราว์เซอร์)
  const down = (e: React.PointerEvent<HTMLDivElement>, idx: number) => {
    if (e.button !== 0) return
    if (!editable) { onEdit?.(idx); return }
    const mode = ((e.target as HTMLElement).dataset.h as Drag['mode']) || 'move'
    const { clientX: x0, pointerId } = e
    let delta = 0
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      const d = Math.round((ev.clientX - x0) / DAY_W)
      if (d !== delta) { delta = d; setDrag({ idx, mode, delta }) }
    }
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setDrag(null)
      if (ev.type === 'pointercancel') return
      if (delta) onChange?.(applyDrag(tasks, { idx, mode, delta }))
      else onEdit?.(idx) // คลิกเฉย ๆ = เปิดแก้ไข
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    setDrag({ idx, mode, delta: 0 })
  }

  if (!tasks.length) return null
  return (
    <div className={g.wrap} ref={wrapRef}>
      <div className={g.grid} style={{ width: `calc(var(--lab) + ${width}px)` }}>
        {/* หัวตาราง: สัปดาห์ */}
        <div className={g.headRow}>
          <div className={`${g.label} ${g.labelHead}`}>ขั้นตอนงาน</div>
          <div className={g.timeline} style={{ width }}>
            {Array.from({ length: weekCount }, (_, w) => {
              const mon = origin + w * 7
              return (
                <div key={w} className={`${g.weekCol} ${mon === thisMon ? g.weekColNow : ''}`} style={{ left: w * 7 * DAY_W, width: 7 * DAY_W }}>
                  {mon === thisMon ? 'สัปดาห์นี้' : mon === thisMon + 7 ? 'สัปดาห์หน้า' : `สัปดาห์ที่ ${w + 1}`}
                  <small>{short(mon)} – {short(mon + 6)}</small>
                </div>
              )
            })}
          </div>
        </div>

        {shown.map((t, i) => {
          const left = (dn(t.start_date) - origin) * DAY_W
          const w = span(t) * DAY_W
          const color = PHASE[t.phase].color
          const late = isLate(t, today)
          const active = drag?.idx === i
          return (
            <div key={i} className={g.row}>
              <button type="button" className={g.label} onClick={() => onEdit?.(i)} disabled={!onEdit} title={t.name}>
                <i style={{ background: color }} />
                <span className={g.labelName}>{t.name}</span>
                <span className={late ? g.weekLate : g.labelPct}>{t.progress}%</span>
              </button>
              <div className={g.timeline} style={{ width, backgroundSize: `${7 * DAY_W}px 100%` }}>
                <div className={g.nowCol} style={{ left: (thisMon - origin) * DAY_W, width: 7 * DAY_W }} />
                <Tooltip
                  open={active ? true : undefined} styles={{ root: { pointerEvents: 'none' } }}
                  title={<>{t.name}<br />{short(dn(t.start_date))} – {short(dn(t.end_date))} ({span(t)} วัน) · {t.progress}%{t.note ? <><br />{t.note}</> : null}</>}
                >
                  <div
                    className={`${g.bar} ${editable ? g.barEdit : ''} ${active ? g.barDrag : ''} ${late ? g.barLate : ''}`}
                    style={{ left, width: w, borderColor: color, background: `color-mix(in srgb, ${color} 22%, var(--app-surface))` }}
                    onPointerDown={e => down(e, i)}
                    role="group" aria-label={`${t.name} ${short(dn(t.start_date))} ถึง ${short(dn(t.end_date))} ความคืบหน้า ${t.progress}%`}
                  >
                    <div className={g.barFill} style={{ width: `${t.progress}%`, background: color }} />
                    {editable && <><span data-h="start" className={`${g.handle} ${g.handleL}`} /><span data-h="end" className={`${g.handle} ${g.handleR}`} /></>}
                    {w >= 56 && <span className={g.barText}>{t.progress}%</span>}
                  </div>
                </Tooltip>
              </div>
            </div>
          )
        })}
        <div className={g.today} style={{ left: `calc(var(--lab) + ${(today - origin) * DAY_W + DAY_W / 2}px)` }} title="วันนี้" />
      </div>
    </div>
  )
}

export function PhaseLegend() {
  return (
    <div className={g.legend} aria-hidden>
      {PHASES.map(p => <span key={p}><i style={{ background: PHASE[p].color }} />{PHASE[p].label}</span>)}
      <span><i className={g.legendToday} />วันนี้</span>
    </div>
  )
}

/** แบบอ่านอย่างเดียว (ผู้ขอ / แท็บรายละเอียด) */
export function PlanView({ tasks }: { tasks: DevTask[] }) {
  if (!tasks.length) return null
  return (
    <>
      <WeekSummary tasks={tasks} />
      <PhaseLegend />
      <GanttChart tasks={tasks} />
    </>
  )
}

// ── ตัวแก้ไขแผน (ผู้รับงานหรือหัวหน้า · คนอื่นได้ locked = อ่านอย่างเดียว) ──
const TEMPLATE: [string, Phase, number][] = [
  ['เก็บความต้องการ/วิเคราะห์ระบบ', 'analysis', 7],
  ['ออกแบบหน้าจอและฐานข้อมูล', 'design', 7],
  ['พัฒนาโปรแกรม', 'develop', 21],
  ['ทดสอบระบบร่วมกับผู้ขอ', 'test', 7],
  ['ส่งมอบ/อบรมการใช้งาน', 'deploy', 3],
]
interface EditValues { name: string; phase: Phase; range: [Dayjs, Dayjs]; progress: number; note: string }

export function PlanEditor({ initial, locked, onSave, onDirty }: {
  initial: DevTask[]; locked?: string | null; onDirty?: (dirty: boolean) => void; onSave: (tasks: DevTask[], note: string) => Promise<void>
}) {
  const { message } = App.useApp()
  const [tasks, setTasks] = useState<DevTask[]>(initial)
  const [editIdx, setEditIdx] = useState<number | null>(null) // -1 = เพิ่มใหม่
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const [form] = Form.useForm<EditValues>()
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial))
  const dirty = JSON.stringify(tasks) !== baseline
  useEffect(() => { onDirty?.(dirty) }, [dirty, onDirty])

  const openEdit = (idx: number) => {
    if (locked) return
    const t = idx >= 0 ? tasks[idx] : null
    const startN = t ? dn(t.start_date) : tasks.length ? Math.max(...tasks.map(x => dn(x.end_date))) + 1 : todayN()
    form.setFieldsValue({
      name: t?.name ?? '', phase: t?.phase ?? 'develop', progress: t?.progress ?? 0, note: t?.note ?? '',
      range: [dayjs(ds(startN)), dayjs(ds(t ? dn(t.end_date) : startN + 6))],
    })
    setEditIdx(idx)
  }
  const applyEdit = async () => {
    const v = await form.validateFields().catch(() => null)
    if (!v || editIdx == null) return
    const t: DevTask = {
      ...(editIdx >= 0 ? tasks[editIdx] : {}), name: v.name.trim(), phase: v.phase, progress: v.progress ?? 0, note: v.note?.trim() || null,
      start_date: v.range[0].format('YYYY-MM-DD'), end_date: v.range[1].format('YYYY-MM-DD'),
    }
    setTasks(editIdx >= 0 ? tasks.map((x, i) => (i === editIdx ? t : x)) : [...tasks, t])
    setEditIdx(null)
  }
  const moveRow = (d: -1 | 1) => {
    if (editIdx == null || editIdx < 0) return
    const j = editIdx + d
    if (j < 0 || j >= tasks.length) return
    const next = [...tasks];
    [next[editIdx], next[j]] = [next[j], next[editIdx]]
    setTasks(next)
    setEditIdx(j)
  }
  const useTemplate = () => {
    let s = mondayOf(todayN())
    setTasks(TEMPLATE.map(([name, phase, days]) => {
      const t: DevTask = { name, phase, start_date: ds(s), end_date: ds(s + days - 1), progress: 0, note: null }
      s += days
      return t
    }))
  }
  const save = async () => {
    setSaving(true)
    try {
      await onSave(tasks, note)
      setBaseline(JSON.stringify(tasks))
      setNote('')
      message.success('บันทึกแผนงานแล้ว ผู้ขอเห็นความคืบหน้าล่าสุดแล้ว')
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      {locked ? <Alert type="info" showIcon title={locked} style={{ marginBottom: 12 }} /> : (
        <Alert
          type="info" showIcon style={{ marginBottom: 12 }}
          title="ลากแถบเพื่อเลื่อนช่วงงาน · ลากขอบซ้าย/ขวาเพื่อยืดหรือหด · คลิกแถบหรือชื่องานเพื่อแก้ไขความคืบหน้า"
          description="บันทึกแล้วผู้ขอเห็นแผนและความคืบหน้าทันที ความคืบหน้ารวมและกำหนดเสร็จของคำขอคำนวณจากแผนนี้อัตโนมัติ"
        />
      )}
      <div className={g.toolbar}>
        <span className={g.total}>ความคืบหน้ารวม <b>{planProgress(tasks)}%</b>{tasks.length ? ` · ${tasks.length} ขั้นตอน` : ''}</span>
        {!locked && <Button icon={<PlusOutlined />} onClick={() => openEdit(-1)}>เพิ่มขั้นตอน</Button>}
        {!locked && !tasks.length && <Button icon={<ThunderboltOutlined />} onClick={useTemplate}>ใช้แม่แบบ 5 ขั้นตอน</Button>}
      </div>

      {tasks.length === 0 ? <Empty description={locked ? 'ยังไม่มีแผนงาน' : 'ยังไม่มีแผนงาน เริ่มจากแม่แบบหรือเพิ่มขั้นตอนเอง'} /> : (
        <>
          <WeekSummary tasks={tasks} />
          <PhaseLegend />
          <GanttChart tasks={tasks} editable={!locked} onChange={setTasks} onEdit={locked ? undefined : openEdit} />
        </>
      )}

      {!locked && (dirty || tasks.length > 0) && (
        <div className={g.saveBar}>
          <Input value={note} onChange={e => setNote(e.target.value)} maxLength={1000} placeholder="หมายเหตุถึงผู้ขอ (ไม่บังคับ) เช่น สัปดาห์นี้เริ่มพัฒนาหน้ารายงาน" />
          <Button icon={<UndoOutlined />} disabled={!dirty || saving} onClick={() => setTasks(JSON.parse(baseline))}>คืนค่า</Button>
          <Button type="primary" icon={<SaveOutlined />} loading={saving} disabled={!dirty && !note.trim()} onClick={save}>บันทึกแผนงาน</Button>
        </div>
      )}

      <Modal
        open={editIdx != null} onCancel={() => setEditIdx(null)} onOk={applyEdit} okText="ตกลง" cancelText="ยกเลิก" forceRender
        title={editIdx === -1 ? 'เพิ่มขั้นตอนงาน' : 'แก้ไขขั้นตอนงาน'}
        footer={(_, { OkBtn, CancelBtn }) => (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {editIdx != null && editIdx >= 0 && <>
              <Popconfirm title="ลบขั้นตอนนี้?" okText="ลบ" cancelText="ไม่" onConfirm={() => { setTasks(tasks.filter((_, i) => i !== editIdx)); setEditIdx(null) }}>
                <Button danger icon={<DeleteOutlined />}>ลบ</Button>
              </Popconfirm>
              <Button icon={<ArrowUpOutlined />} aria-label="ย้ายขึ้น" disabled={editIdx === 0} onClick={() => moveRow(-1)} />
              <Button icon={<ArrowDownOutlined />} aria-label="ย้ายลง" disabled={editIdx === tasks.length - 1} onClick={() => moveRow(1)} />
            </>}
            <span style={{ flex: 1 }} />
            <CancelBtn /><OkBtn />
          </div>
        )}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="ชื่องาน" rules={[{ required: true, whitespace: true, message: 'ระบุชื่องาน' }]}>
            <Input maxLength={200} placeholder="เช่น พัฒนาหน้าบันทึกข้อมูล" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 12 }}>
            <Form.Item name="phase" label="ประเภทขั้นตอน">
              <Select options={PHASES.map(p => ({ value: p, label: <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: PHASE[p].color, marginRight: 8 }} />{PHASE[p].label}</span> }))} />
            </Form.Item>
            <Form.Item name="range" label="ช่วงวันที่" rules={[{ required: true, message: 'เลือกช่วงวันที่' }]}>
              <DatePicker.RangePicker style={{ width: '100%' }} format="DD/MM/YYYY" allowClear={false} />
            </Form.Item>
          </div>
          <Form.Item name="progress" label="ความคืบหน้าของขั้นตอนนี้ (%)">
            <Slider min={0} max={100} step={5} marks={{ 0: '0', 50: '50', 100: 'เสร็จ' }} />
          </Form.Item>
          <Form.Item name="note" label="รายละเอียด/หมายเหตุ (ผู้ขอเห็น)">
            <Input.TextArea maxLength={1000} autoSize={{ minRows: 2, maxRows: 5 }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
