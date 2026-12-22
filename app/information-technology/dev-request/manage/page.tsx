'use client'
// ระบบขอพัฒนาระบบ — หลังบ้านงานคอมพิวเตอร์: ดูคำขอทั้งหมด พิจารณา มอบหมาย ติดตามความคืบหน้า ส่งมอบ
// เฉพาะเจ้าหน้าที่ IT (proxy.ts กั้น URL · backend requireRoles)
import React, { useCallback, useEffect, useRef, useState } from 'react'
import Cookies from 'js-cookie'
import Link from 'next/link'
import {
  Alert, App, Button, ConfigProvider, DatePicker, Drawer, Form, Input, Progress, Segmented, Select, Skeleton, Slider, Table, Tabs, Tag, theme,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { BarChartOutlined, DesktopOutlined, HomeOutlined, ReloadOutlined, SaveOutlined, SearchOutlined, SettingOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import Navbar from '@/app/components/Navbar'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import { useThemeMode } from '@/app/components/ThemeProvider'
import s from '@/app/components/board/board.module.css'
import {
  API, DetailBody, PRIORITY, STATUS, STATUS_ORDER, StatusTag, TYPE, fetchDetail, fmtDate, readJson,
  type DevDetail, type DevListItem, type Priority, type Status,
} from '../shared'
import { PlanEditor, type DevTask } from '../gantt'
import { TechPanel } from '../tech'

interface ListData { items: DevListItem[]; counts: Partial<Record<Status, number>> }
const fetchList = (status: string, search: string) => {
  const q = new URLSearchParams()
  if (status !== 'all') q.set('status', status)
  if (search.trim()) q.set('search', search.trim())
  return fetch(`${API}/manage/list${q.size ? `?${q}` : ''}`, { cache: 'no-store' }).then(async r => {
    if (r.status === 403) throw new Error('หน้านี้สำหรับเจ้าหน้าที่งานคอมพิวเตอร์เท่านั้น')
    return readJson<ListData>(r)
  })
}
const saveTasks = async (id: number, tasks: DevTask[], note: string) => {
  await readJson(await fetch(`${API}/${id}/tasks`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tasks: tasks.map(({ name, phase, start_date, end_date, progress, note }) => ({ name, phase, start_date, end_date, progress, note })), note }),
  }))
}
const viewerId = () => {
  try { return Number(JSON.parse(Cookies.get('user_data') ?? '{}').id) || null } catch { return null }
}
/** สถานะที่ยังต้องทำงาน (ใช้นับ "งานค้าง") */
const OPEN: Status[] = ['pending', 'reviewing', 'approved', 'in_progress', 'testing']

interface ManageValues {
  status: Status; priority: Priority; assigned_to: number | null; progress: number
  plan: [Dayjs | null, Dayjs | null] | null; note_to_requester: string; internal_note: string; history_note: string
}

// ── ฟอร์มจัดการ ──
function ManageForm({ d, staff, onSaved }: { d: DevDetail; staff: { id: number; name: string }[]; onSaved: () => Promise<void> }) {
  const { message } = App.useApp()
  const [form] = Form.useForm<ManageValues>()
  const [saving, setSaving] = useState(false)
  const status = Form.useWatch('status', form)
  const locked = d.status === 'cancelled'
  const hasPlan = d.tasks?.length > 0

  const save = async () => {
    const v = await form.validateFields().catch(() => null)
    if (!v) return
    setSaving(true)
    try {
      await readJson(await fetch(`${API}/${d.id}/manage`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: v.status, priority: v.priority, ...(d.can.assign ? { assigned_to: v.assigned_to ?? null } : {}), progress: v.progress,
          planned_start: v.plan?.[0]?.format('YYYY-MM-DD') ?? null, planned_finish: v.plan?.[1]?.format('YYYY-MM-DD') ?? null,
          note_to_requester: v.note_to_requester ?? '', internal_note: v.internal_note ?? '', history_note: v.history_note ?? '',
        }),
      }))
      form.setFieldValue('history_note', '')
      await onSaved()
      message.success(`บันทึก ${d.request_no} แล้ว`)
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  if (locked) return <Alert type="info" showIcon title="ผู้ขอยกเลิกคำขอนี้แล้ว จัดการต่อไม่ได้" />
  return (
    <Form
      form={form} layout="vertical" disabled={saving}
      initialValues={{
        status: d.status, priority: d.priority, assigned_to: d.assigned_to, progress: d.progress,
        plan: d.planned_start || d.planned_finish ? [d.planned_start ? dayjs(d.planned_start) : null, d.planned_finish ? dayjs(d.planned_finish) : null] : null,
        note_to_requester: d.note_to_requester ?? '', internal_note: d.internal_note ?? '', history_note: '',
      }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0 16px' }}>
        <Form.Item name="status" label="สถานะ">
          <Select options={STATUS_ORDER.filter(x => x !== 'cancelled').map(x => ({ value: x, label: <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: STATUS[x].color, marginRight: 8 }} />{STATUS[x].label}</span> }))} />
        </Form.Item>
        <Form.Item name="priority" label="ความเร่งด่วน">
          <Select options={(Object.keys(PRIORITY) as Priority[]).map(p => ({ value: p, label: PRIORITY[p].label }))} />
        </Form.Item>
        <Form.Item
          name="assigned_to" label="ผู้รับผิดชอบ (ผู้พัฒนา)" extra={d.can.assign ? undefined : 'มอบหมายหรือเปลี่ยนได้เฉพาะหัวหน้า'}
          rules={[{ validator: (_, v) => (['in_progress', 'testing', 'done'].includes(status) && !v ? Promise.reject(new Error(d.can.assign ? 'มอบหมายผู้รับผิดชอบก่อนเริ่มพัฒนา' : 'ต้องให้หัวหน้ามอบหมายผู้รับผิดชอบก่อนเริ่มพัฒนา')) : Promise.resolve()) }]}
        >
          <Select
            allowClear showSearch={{ optionFilterProp: 'label' }} disabled={saving || !d.can.assign}
            placeholder={d.can.assign ? 'เลือกเจ้าหน้าที่' : 'ยังไม่มอบหมาย'}
            options={[...staff.map(x => ({ value: x.id, label: x.name })), ...(d.assigned_to && !staff.some(x => x.id === d.assigned_to) ? [{ value: d.assigned_to, label: d.assigned_name ?? `#${d.assigned_to}` }] : [])]}
          />
        </Form.Item>
        <Form.Item name="plan" label="กำหนดการพัฒนา (เริ่ม – เสร็จ)" extra={hasPlan ? 'คำนวณจากแผนงาน Gantt' : undefined}>
          <DatePicker.RangePicker style={{ width: '100%' }} format="DD/MM/YYYY" allowEmpty={[true, true]} disabled={hasPlan} />
        </Form.Item>
      </div>
      <Form.Item name="progress" label="ความคืบหน้า (%)" extra={hasPlan ? 'คำนวณจากแผนงาน Gantt (ถ่วงตามจำนวนวันของแต่ละขั้นตอน) — ปรับที่แท็บแผนงาน' : undefined}>
        <Slider min={0} max={100} step={5} disabled={status === 'done' || hasPlan} marks={{ 0: '0', 50: '50', 100: '100' }} />
      </Form.Item>
      <Form.Item
        name="note_to_requester" label="ข้อความถึงผู้ขอ (ผู้ขอเห็น)"
        rules={[{ validator: (_, v) => (status === 'rejected' && !String(v ?? '').trim() ? Promise.reject(new Error('ระบุเหตุผลที่ไม่อนุมัติ')) : Promise.resolve()) }]}
      >
        <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} maxLength={5000} placeholder="เช่น ขอข้อมูลเพิ่มเติม / เหตุผลที่ไม่อนุมัติ / นัดทดสอบระบบ" />
      </Form.Item>
      <Form.Item name="internal_note" label="บันทึกภายในงานคอมพิวเตอร์ (ผู้ขอไม่เห็น)">
        <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} maxLength={5000} />
      </Form.Item>
      <Form.Item name="history_note" label="หมายเหตุลงประวัติครั้งนี้ (ผู้ขอเห็นในประวัติ)">
        <Input maxLength={1000} placeholder="ไม่บังคับ" />
      </Form.Item>
      <Button type="primary" icon={<SaveOutlined />} onClick={save} loading={saving} block size="large">บันทึกการดำเนินการ</Button>
    </Form>
  )
}

// ── ลิ้นชักคำขอ (หลังบ้าน) ──
function ManageDrawer({ id, staff, onClose, onChanged }: { id: number | null; staff: { id: number; name: string }[]; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<DevDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState('manage')
  const [me] = useState(viewerId)
  const { modal } = App.useApp()
  const planDirty = useRef(false)
  const onDirty = useCallback((v: boolean) => { planDirty.current = v }, [])
  const techDirty = useRef(false)
  const onTechDirty = useCallback((v: boolean) => { techDirty.current = v }, [])
  const close = () => {
    const go = () => { planDirty.current = false; techDirty.current = false; setD(null); setError(null); setTab('manage'); onClose() }
    if (planDirty.current || techDirty.current) modal.confirm({ title: `ยังไม่ได้บันทึก${[planDirty.current && 'แผนงาน', techDirty.current && 'ข้อมูลระบบ'].filter(Boolean).join('และ')}`, content: 'ปิดแล้วการแก้ไขครั้งนี้จะหายไป', okText: 'ปิดโดยไม่บันทึก', cancelText: 'กลับไปแก้ไข', okButtonProps: { danger: true }, onOk: go })
    else go()
  }

  useEffect(() => {
    if (!id) return
    let alive = true
    fetchDetail(id).then(x => { if (alive) { setD(x); setError(null) } }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [id])
  const reload = async () => {
    if (!id) return
    setD(await fetchDetail(id))
    onChanged()
  }
  const shown = d && d.id === id ? d : null

  return (
    <Drawer
      open={!!id} onClose={close} size={tab === 'plan' ? 1100 : 720}
      title={shown ? <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}><StatusTag status={shown.status} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{shown.request_no} {shown.title}</span></span> : 'คำขอพัฒนาระบบ'}
    >
      {error ? <Alert type="error" showIcon title={error} /> : !shown ? <Skeleton active paragraph={{ rows: 12 }} /> : (
        <Tabs
          activeKey={tab} onChange={setTab}
          items={[
            { key: 'manage', label: 'จัดการคำขอ', children: <ManageForm key={`${shown.id}-${shown.updated_at}`} d={shown} staff={staff} onSaved={reload} /> },
            {
              key: 'plan', label: `แผนงาน (Gantt)${shown.tasks?.length ? ` ${shown.tasks.length}` : ''}`,
              children: (
                <PlanEditor
                  key={`plan-${shown.id}`} onDirty={onDirty} initial={shown.tasks ?? []}
                  locked={shown.can.plan ? null
                    : ['rejected', 'cancelled'].includes(shown.status) ? 'คำขอนี้ปิดแล้ว (ไม่อนุมัติ/ผู้ขอยกเลิก) ปรับแผนไม่ได้'
                    : shown.assigned_name ? `ดูได้อย่างเดียว — แก้แผนได้เฉพาะผู้รับงาน (${shown.assigned_name}) หรือหัวหน้า`
                    : 'ยังไม่ได้มอบหมายผู้รับงาน — แก้แผนได้เฉพาะผู้รับงานหรือหัวหน้า'}
                  onSave={(tasks, note) => saveTasks(shown.id, tasks, note).then(reload)}
                />
              ),
            },
            {
              key: 'tech', label: `ข้อมูลระบบ${shown.repo_name && shown.db_name ? '' : ' (ยังไม่ระบุ)'}`,
              children: (
                <TechPanel
                  key={`tech-${shown.id}`} d={shown} onChanged={reload} onDirty={onTechDirty}
                  locked={shown.can.plan ? null
                    : ['rejected', 'cancelled'].includes(shown.status) ? 'คำขอนี้ปิดแล้ว แก้ข้อมูลระบบไม่ได้'
                    : 'ดูได้อย่างเดียว — แก้ข้อมูลระบบได้เฉพาะผู้รับงานหรือหัวหน้า'}
                />
              ),
            },
            { key: 'detail', label: `รายละเอียด เอกสาร ประวัติ (${shown.files.filter(f => f.kind === 'request' || f.kind === 'staff').length} ไฟล์)`, children: <DetailBody d={shown} onChanged={reload} viewerId={me} /> },
          ]}
        />
      )}
    </Drawer>
  )
}

// ── หน้า ──
function PageContent() {
  const [status, setStatus] = useState<string>('open')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [data, setData] = useState<ListData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [staff, setStaff] = useState<{ id: number; name: string }[]>([])
  const [openId, setOpenId] = useState<number | null>(null)

  // "งานค้าง" = ดึงทั้งหมดแล้วกรองฝั่งหน้า (หลายสถานะ)
  const apiStatus = status === 'open' ? 'all' : status
  const load = () => {
    setLoading(true)
    return fetchList(apiStatus, query).then(x => { setData(x); setError(null) }, e => setError((e as Error).message)).finally(() => setLoading(false))
  }
  useEffect(() => {
    let alive = true
    fetchList(apiStatus, query).then(x => { if (alive) { setData(x); setError(null) } }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [apiStatus, query])
  useEffect(() => {
    let alive = true
    fetch(`${API}/manage/staff`).then(r => readJson<{ id: number; name: string }[]>(r)).then(x => { if (alive) setStaff(x) }, () => {})
    return () => { alive = false }
  }, [])

  const counts = data?.counts ?? {}
  const total = Object.values(counts).reduce((a, n) => a + (n ?? 0), 0)
  const openCount = OPEN.reduce((a, k) => a + (counts[k] ?? 0), 0)
  const rows = (data?.items ?? []).filter(i => status !== 'open' || OPEN.includes(i.status))

  const columns: ColumnsType<DevListItem> = [
    { title: 'เลขที่', dataIndex: 'request_no', width: 130, render: (v, r) => <><b>{v}</b><div style={{ fontSize: 12, color: 'var(--app-text-3)' }}>{fmtDate(r.created_at)}</div></> },
    {
      title: 'เรื่อง', dataIndex: 'title',
      render: (v, r) => <><div style={{ fontWeight: 600 }}>{v}</div><div style={{ fontSize: 12, color: 'var(--app-text-3)' }}>{TYPE[r.request_type]?.label} · เอกสาร {r.file_count} ไฟล์{r.expected_date ? ` · ต้องการใช้ ${fmtDate(r.expected_date)}` : ''}</div></>,
    },
    { title: 'ผู้ขอ', dataIndex: 'requester_name', width: 200, render: (v, r) => <><div>{v}</div><div style={{ fontSize: 12, color: 'var(--app-text-3)' }}>{r.requester_department ?? ''}</div></> },
    { title: 'เร่งด่วน', dataIndex: 'priority', width: 90, render: (v: Priority) => <Tag color={PRIORITY[v]?.color} style={{ margin: 0 }}>{PRIORITY[v]?.label}</Tag> },
    { title: 'สถานะ', dataIndex: 'status', width: 150, render: (v: Status) => <StatusTag status={v} /> },
    {
      title: 'ความคืบหน้า', dataIndex: 'progress', width: 170,
      render: (v, r) => <><Progress percent={v} size="small" strokeColor={STATUS[r.status].color} style={{ margin: 0 }} /><div style={{ fontSize: 12, color: 'var(--app-text-3)' }}>{r.assigned_name ?? 'ยังไม่มอบหมาย'}</div></>,
    },
  ]

  const segOptions = [
    { value: 'open', label: `งานค้าง ${openCount}` },
    { value: 'all', label: `ทั้งหมด ${total}` },
    ...STATUS_ORDER.map(k => ({ value: k, label: `${STATUS[k].label} ${counts[k] ?? 0}` })),
  ]

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text">
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1320, margin: '0 auto' }}>
        <Breadcrumb
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { href: '/information-technology', title: <><DesktopOutlined /> งานคอมพิวเตอร์ฯ</> },
            { href: '/information-technology/dev-request', title: 'ขอพัฒนาระบบ' },
            { title: 'จัดการคำขอ' },
          ]}
          className="mb-6"
        />

        <section className={s.hero} aria-labelledby="devm-title">
          <div>
            <h1 id="devm-title" className={s.heroTitle}><SettingOutlined /> จัดการคำขอพัฒนาระบบ</h1>
            <div className={s.bigPct}>{data ? openCount : '–'}<small> งานค้าง</small></div>
            <p className={s.heroLead}>
              รอพิจารณา {counts.pending ?? 0} · กำลังพิจารณา {counts.reviewing ?? 0} · รอคิว {counts.approved ?? 0} · กำลังพัฒนา {counts.in_progress ?? 0} · ทดสอบ {counts.testing ?? 0}
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(110px, 1fr))', gap: 10, alignSelf: 'center' }}>
            {(['pending', 'in_progress', 'done', 'rejected'] as Status[]).map(k => (
              <button key={k} type="button" onClick={() => setStatus(k)}
                style={{ textAlign: 'left', cursor: 'pointer', color: '#fff', font: 'inherit', background: status === k ? 'rgba(255,255,255,.24)' : 'rgba(255,255,255,.1)', border: `1px solid ${status === k ? '#fff' : 'rgba(255,255,255,.22)'}`, borderRadius: 12, padding: '10px 14px' }}>
                <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.1 }}>{data ? counts[k] ?? 0 : '–'}</div>
                <div style={{ fontSize: 13, opacity: .9 }}>{STATUS[k].label}</div>
              </button>
            ))}
          </div>
        </section>

        <div className={s.toolbar}>
          <div className={s.segWrap}><Segmented value={status} onChange={v => setStatus(String(v))} options={segOptions} /></div>
          <Input.Search
            allowClear placeholder="ค้นหาเลขที่ เรื่อง ผู้ขอ หน่วยงาน" prefix={<SearchOutlined />} style={{ maxWidth: 320 }}
            value={search} onChange={e => { setSearch(e.target.value); if (!e.target.value) setQuery('') }} onSearch={v => setQuery(v)}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <Link href="/information-technology/dev-request/report"><Button icon={<BarChartOutlined />}>รายงานภาระงาน</Button></Link>
            <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>โหลดใหม่</Button>
          </div>
        </div>

        {error ? <Alert type="error" showIcon title={error} /> : !data ? <Skeleton active paragraph={{ rows: 8 }} /> : (
          <Table
            rowKey="id" size="middle" columns={columns} dataSource={rows} scroll={{ x: 960 }}
            pagination={{ pageSize: 20, hideOnSinglePage: true, showTotal: n => `ทั้งหมด ${n} คำขอ` }}
            onRow={r => ({ onClick: () => setOpenId(r.id), style: { cursor: 'pointer' } })}
            locale={{ emptyText: status === 'open' ? 'ไม่มีงานค้าง' : 'ไม่พบคำขอ' }}
            style={{ border: '1px solid var(--app-border)', borderRadius: 12, overflow: 'hidden' }}
          />
        )}
      </main>
      <ManageDrawer id={openId} staff={staff} onClose={() => setOpenId(null)} onChanged={() => void load()} />
    </div>
  )
}

export default function DevRequestManagePage() {
  const { mode } = useThemeMode()
  const dark = mode === 'dark'
  return (
    <ConfigProvider theme={{
      algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: { colorPrimary: '#006a5a', borderRadius: 8 },
      components: { Segmented: { itemSelectedBg: '#006a5a', itemSelectedColor: '#ffffff', trackBg: dark ? '#0b1324' : '#dfe7ee', itemColor: dark ? '#cbd5e1' : '#334155', itemHoverColor: dark ? '#ffffff' : '#0f172a', trackPadding: 3 } },
    }}>
      <App>
        <PageContent />
      </App>
    </ConfigProvider>
  )
}
