'use client'
// วิเคราะห์เชิงลึก: สุขภาพระบบ ทะเบียนความเสี่ยงรายสัญญา ติดตามงานทุกสัญญา ภาระงานเจ้าหน้าที่พัสดุ แนวโน้ม ผู้รับจ้าง หน่วยงาน
// เปิดให้พัสดุ การเงิน และ ADMIN (เห็นยอดเงิน) — ภาระงานรายคนเห็นทุกคนเฉพาะ ผอ. หัวหน้าพัสดุ และ ADMIN
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, App, Button, Card, Col, Empty, Input, Progress, Row, Segmented, Select, Space, Table, Tabs, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { DownloadOutlined, InfoCircleOutlined, ReloadOutlined } from '@ant-design/icons'
import { FaChartLine } from 'react-icons/fa'
import dayjs from 'dayjs'
import EChart from '@/app/components/EChart'
import { useThemeMode } from '@/app/components/ThemeProvider'
import { escHtml, PALETTES } from '@/app/lib/chartKit'
import {
  api, cardStyle, ContractDrawer, ContractPage, downloadCsv, DueTag, fmtDate, fmtMoney, GUARANTEE_TYPES, RISK_FLAGS, RISK_LEVELS, StatCard, TASK_DUTIES, WORK_TYPES,
} from '../contractShared'
import { CashflowPanel } from '../cashflowPanel'

const { Text } = Typography

/* eslint-disable @typescript-eslint/no-explicit-any */
const STATUS_HEX = { overdue: '#dc2626', near: '#f59e0b', normal: '#0d9488' }
// อายุงานค้างเกินกำหนด: สีแดงเดียวจากอ่อนไปเข้ม ยิ่งค้างนานยิ่งเข้ม
const AGING = [
  { key: 'a7', label: '1–7 วัน', max: 7, hex: '#fca5a5' },
  { key: 'a30', label: '8–30 วัน', max: 30, hex: '#f87171' },
  { key: 'a90', label: '31–90 วัน', max: 90, hex: '#dc2626' },
  { key: 'aMax', label: 'เกิน 90 วัน', max: Infinity, hex: '#7f1d1d' },
]
const STAGES: Record<string, string> = {
  no_t: 'ยังไม่ตั้งวันหมดประกัน', warranty: 'อยู่ในระยะประกัน', expired: 'หมดประกัน รอเสนอคืน', pending: 'เสนอคืน รออนุมัติ', approved: 'อนุมัติแล้ว รอจ่ายคืน',
}
const TASK_NAMES: Record<string, string> = {
  NOTIFY_WARRANTY: 'แจ้งวันหมดประกันให้ผู้ครอบครอง', REGISTER_GUARANTEE: 'บันทึกทะเบียนคุมหลักประกัน', PERIODIC_INSPECTION: 'ตรวจตามรอบสัญญา',
  SCHEDULE_FINAL: 'นัดกรรมการตรวจรอบสุดท้าย', FINAL_INSPECTION: 'ตรวจรอบสุดท้าย', PROPOSE_RETURN: 'ทำบันทึกเสนอคืน', APPROVE_RETURN: 'อนุมัติคืนหลักประกัน', PAY_RETURN: 'จ่ายเงิน/คืนหนังสือค้ำประกัน',
}
const TASK_ORDER = Object.keys(TASK_NAMES)
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const monthLabel = (ym: string) => { const d = dayjs(`${ym}-01`); return `${TH_MONTHS[d.month()]} ${String(d.year() + 543).slice(2)}` }
const n = (v?: number | null) => (v ?? 0).toLocaleString('th-TH')
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null)
const days = (v?: number | null) => (v == null ? '—' : `${v.toFixed(1)} วัน`)
const short = (v: number) => v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(Math.round(v))
const stamp = () => dayjs().format('YYYYMMDD')

const RiskTag = ({ level, score }: { level: string; score?: number }) => (
  <Tag color={RISK_LEVELS[level]?.color}>{RISK_LEVELS[level]?.label}{score ? ` · ${score}` : ''}</Tag>
)

// ─── กราฟ ─────────────────────────────────────────────────────────────────────
function useChartBase() {
  const { mode } = useThemeMode()
  const theme: 'dark' | 'light' = mode === 'dark' ? 'dark' : 'light'
  const P = PALETTES[theme]
  const axis = { axisLabel: { fontSize: 11, color: P.muted }, splitLine: { lineStyle: { color: P.grid } } }
  const base = {
    backgroundColor: 'transparent', textStyle: { color: P.text },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: P.surface, borderColor: P.grid, textStyle: { color: P.text } },
    legend: { bottom: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: P.muted } },
  }
  return { theme, P, axis, base }
}

const ChartCard = ({ title, sub, children, extra }: { title: string; sub?: string; children: React.ReactNode; extra?: React.ReactNode }) => (
  <Card size="small" title={title} extra={extra} style={{ ...cardStyle, height: '100%' }}>
    {sub && <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>{sub}</Text>}
    {children}
  </Card>
)
const NoData = () => <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีข้อมูล" style={{ padding: '40px 0' }} />

// ─── แท็บ: สุขภาพระบบ ─────────────────────────────────────────────────────────
function HealthTab({ d, goRisk }: { d: any; goRisk: (f: { level?: string; flag?: string }) => void }) {
  const { theme, axis, base } = useChartBase()
  const rows: any[] = d.contracts
  const doneAll = (d.sla as any[]).reduce((s, x) => s + x.done, 0)
  const onTimeAll = (d.sla as any[]).reduce((s, x) => s + x.on_time, 0)
  const overdueTasks = (d.open_tasks as any[]).filter(t => t.due_state === 'overdue')
  const high = rows.filter(r => r.level === 'high').length
  const openDefects = rows.reduce((s, r) => s + r.open_defects, 0)
  const watchSoon = (d.guarantee_watch as any[]).filter(g => g.too_soon).length

  const levels = ['high', 'medium', 'low', 'none'].map(k => ({ k, n: rows.filter(r => r.level === k).length }))
  const flags = Object.keys(RISK_FLAGS).map(k => ({ k, n: rows.filter(r => r.flags.includes(k)).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n)
  const stages = Object.keys(STAGES).map(k => ({ k, n: rows.filter(r => r.stage === k).length }))
  const duties = [...new Set(overdueTasks.map(t => t.duty))]
  const aging = duties.map(duty => {
    const ts = overdueTasks.filter(t => t.duty === duty)
    const out: Record<string, number> = {}
    AGING.forEach((b, i) => { out[b.key] = ts.filter(t => t.late_days <= b.max && t.late_days > (i ? AGING[i - 1].max : 0)).length })
    return { duty, total: ts.length, ...out }
  }).sort((a, b) => b.total - a.total)

  const hbar = (cats: string[], data: any[], onClick?: (i: number) => void) => (
    <EChart theme={theme} height={Math.max(200, cats.length * 32 + 40)} onClick={onClick ? p => onClick(p.dataIndex) : undefined} option={{
      ...base, legend: undefined,
      grid: { left: 8, right: 40, top: 8, bottom: 8, containLabel: true },
      xAxis: { type: 'value', minInterval: 1, ...axis },
      yAxis: { type: 'category', data: cats, inverse: true, axisLabel: { fontSize: 11 }, axisTick: { show: false } },
      series: [{ type: 'bar', barMaxWidth: 18, label: { show: true, position: 'right', fontSize: 11, formatter: (p: any) => p.value || '' }, data }],
    }} />
  )

  return (
    <>
      <Row gutter={[12, 12]} className="mb-3">
        <Col xs={12} md={6}><StatCard title="สัญญาที่ดำเนินการ" value={n(d.counts.active)} unit="ฉบับ" note={`คืนแล้ว ${n(d.counts.returned)} ฉบับ`} /></Col>
        <Col xs={12} md={6}><StatCard title="สัญญาเสี่ยงสูง" value={n(high)} unit="ฉบับ" danger={high > 0} note={`${pct(high, rows.length) ?? 0}% ของสัญญาที่ดำเนินการ`} /></Col>
        <Col xs={12} md={6}><StatCard title="งานเกินกำหนด" value={n(overdueTasks.length)} unit="งาน" danger={overdueTasks.length > 0} note={`ค้างนานสุด ${n(Math.max(0, ...overdueTasks.map(t => t.late_days)))} วัน`} /></Col>
        <Col xs={12} md={6}><StatCard title="ชำรุดยังไม่ซ่อม" value={n(openDefects)} unit="รายการ" danger={openDefects > 0} note={`ซ่อมเฉลี่ย ${days(d.defects.avg_fix_days)}`} /></Col>
        <Col xs={12} md={6}><StatCard title="งานเสร็จทันกำหนด (12 เดือน)" value={pct(onTimeAll, doneAll) == null ? '—' : `${pct(onTimeAll, doneAll)}%`} note={`${n(onTimeAll)} จาก ${n(doneAll)} งาน`} /></Col>
        <Col xs={12} md={6}><StatCard title="คืนหลักประกันทันกำหนด" value={pct(d.cycle.on_time, d.cycle.n) == null ? '—' : `${pct(d.cycle.on_time, d.cycle.n)}%`} note={`${n(d.cycle.on_time)} จาก ${n(d.cycle.n)} สัญญา (12 เดือน)`} /></Col>
        <Col xs={12} md={6}><StatCard title="หมดประกัน → คืนเงิน" value={d.cycle.avg_days_from_t == null ? '—' : d.cycle.avg_days_from_t.toFixed(0)} unit={d.cycle.avg_days_from_t == null ? undefined : 'วัน'} note={`รออนุมัติเฉลี่ย ${days(d.cycle.avg_approve_days)}`} /></Col>
        <Col xs={12} md={6}><StatCard title="หนังสือค้ำไม่คุ้มประกัน" value={n(watchSoon)} unit="ฉบับ" danger={watchSoon > 0} note="ต้องเรียกต่ออายุ" /></Col>
      </Row>

      <Row gutter={[12, 12]}>
        <Col xs={24} lg={12}>
          <ChartCard title="ระดับความเสี่ยงของสัญญา" sub="คลิกแท่งเพื่อดูรายชื่อสัญญา">
            {rows.length === 0 ? <NoData /> : hbar(levels.map(x => RISK_LEVELS[x.k].label), levels.map(x => ({ value: x.n, itemStyle: { color: RISK_LEVELS[x.k].hex, borderRadius: [0, 4, 4, 0] } })), i => goRisk({ level: levels[i].k }))}
          </ChartCard>
        </Col>
        <Col xs={24} lg={12}>
          <ChartCard title="ปัจจัยเสี่ยงที่พบ" sub="จำนวนสัญญาที่มีปัจจัยนั้น · คลิกเพื่อดูรายชื่อ">
            {flags.length === 0 ? <NoData /> : hbar(flags.map(x => RISK_FLAGS[x.k]), flags.map(x => ({ value: x.n, itemStyle: { color: '#0891b2', borderRadius: [0, 4, 4, 0] } })), i => goRisk({ flag: flags[i].k }))}
          </ChartCard>
        </Col>
        <Col xs={24} lg={12}>
          <ChartCard title="อายุงานที่เกินกำหนด แยกผู้รับผิดชอบ" sub="ยิ่งสีเข้มยิ่งค้างนาน">
            {aging.length === 0 ? <NoData /> : (
              <EChart theme={theme} height={Math.max(220, aging.length * 36 + 70)} option={{
                ...base,
                grid: { left: 8, right: 24, top: 8, bottom: 36, containLabel: true },
                xAxis: { type: 'value', minInterval: 1, ...axis },
                yAxis: { type: 'category', data: aging.map(a => TASK_DUTIES[a.duty] ?? a.duty), inverse: true, axisLabel: { fontSize: 11 }, axisTick: { show: false } },
                series: AGING.map(b => ({
                  name: b.label, type: 'bar', stack: 'age', barMaxWidth: 18, itemStyle: { color: b.hex, borderColor: 'transparent', borderWidth: 1 },
                  label: { show: true, fontSize: 10, color: '#fff', formatter: (p: any) => p.value || '' },
                  data: aging.map((a: any) => a[b.key]),
                })),
              }} />
            )}
          </ChartCard>
        </Col>
        <Col xs={24} lg={12}>
          <ChartCard title="สัญญาที่ดำเนินการ แยกตามขั้นตอน" sub="ไม่นับสัญญาที่คืนหลักประกันแล้ว">
            {rows.length === 0 ? <NoData /> : hbar(stages.map(x => STAGES[x.k]), stages.map(x => ({ value: x.n, itemStyle: { color: x.k === 'expired' ? STATUS_HEX.overdue : '#0891b2', borderRadius: [0, 4, 4, 0] } })))}
          </ChartCard>
        </Col>
      </Row>
    </>
  )
}

// ─── แท็บ: ทะเบียนความเสี่ยง ─────────────────────────────────────────────────
function RiskTab({ d, filter, setFilter, open }: { d: any; filter: any; setFilter: (f: any) => void; open: (id: number) => void }) {
  const rows: any[] = d.contracts
  const majors = [...new Set(rows.map(r => r.owner_major_name))].sort()
  const officers = [...new Map(rows.filter(r => r.officer_id).map(r => [r.officer_id, r.officer_name])).entries()]
  const q = (filter.q ?? '').trim().toLowerCase()
  const shown = rows
    .filter(r => !filter.level || filter.level === 'all' || r.level === filter.level)
    .filter(r => !filter.flag || r.flags.includes(filter.flag))
    .filter(r => !filter.major || r.owner_major_name === filter.major)
    .filter(r => !filter.officer || r.officer_id === filter.officer)
    .filter(r => !q || `${r.contract_no} ${r.project_name} ${r.vendor_name}`.toLowerCase().includes(q))
    .sort((a, b) => b.score - a.score || (a.next_due ?? '9').localeCompare(b.next_due ?? '9'))
  const count = (lv: string) => rows.filter(r => r.level === lv).length

  const columns: ColumnsType<any> = [
    { title: 'ความเสี่ยง', dataIndex: 'score', width: 130, sorter: (a, b) => a.score - b.score, render: (v: number, r: any) => <RiskTag level={r.level} score={v} /> },
    { title: 'สัญญา', dataIndex: 'contract_no', width: 300, render: (v: string, r: any) => <><Button type="link" size="small" style={{ padding: 0 }} onClick={() => open(r.id)}>{v}</Button><div style={{ fontSize: 13 }}>{r.project_name}</div><Text type="secondary" style={{ fontSize: 12 }}>{r.vendor_name} · {r.owner_major_name}</Text></> },
    { title: 'ขั้นตอน', dataIndex: 'stage', width: 150, render: (v: string) => STAGES[v] ?? v },
    { title: 'ปัจจัยเสี่ยง', dataIndex: 'flags', width: 260, render: (v: string[]) => v.length ? <Space size={[0, 4]} wrap>{v.map(f => <Tag key={f} color={['return_overdue', 'overdue_tasks', 'guarantee_expiring', 'open_defects'].includes(f) ? 'error' : 'default'}>{RISK_FLAGS[f]}</Tag>)}</Space> : '—' },
    { title: 'งานเกินกำหนด', dataIndex: 'overdue_tasks', width: 110, align: 'center', sorter: (a, b) => a.overdue_tasks - b.overdue_tasks, render: (v: number, r: any) => v ? <Tooltip title={`ค้างนานสุด ${r.max_overdue_days} วัน`}><Tag color="error">{v} · {r.max_overdue_days} วัน</Tag></Tooltip> : '—' },
    { title: 'ชำรุดค้าง', dataIndex: 'open_defects', width: 90, align: 'center', render: (v: number, r: any) => v ? <Tooltip title={`เก่าสุด ${r.oldest_defect_days} วัน`}><Tag color="error">{v}</Tag></Tooltip> : '—' },
    { title: 'งานถัดไป', dataIndex: 'next_task', width: 230, render: (v: string | null, r: any) => v ? <><div style={{ fontSize: 13 }}>{v}</div><DueTag state={r.overdue_tasks ? 'overdue' : r.near_tasks ? 'near' : 'normal'} date={r.next_due} /></> : '—' },
    { title: 'เจ้าหน้าที่', dataIndex: 'officer_name', width: 160, render: (v: string | null) => v ?? <Tag color="warning">ยังไม่กำหนด</Tag> },
    { title: 'หลักประกัน', dataIndex: 'held_amount', width: 120, align: 'right', sorter: (a, b) => a.held_amount - b.held_amount, render: fmtMoney },
  ]
  const exportCsv = () => downloadCsv(`ทะเบียนความเสี่ยงสัญญา-${stamp()}.csv`,
    ['ระดับ', 'คะแนน', 'เลขที่สัญญา', 'โครงการ', 'ผู้รับจ้าง', 'หน่วยงาน', 'เจ้าหน้าที่พัสดุ', 'ขั้นตอน', 'ปัจจัยเสี่ยง', 'งานเกินกำหนด', 'ค้างนานสุด(วัน)', 'ชำรุดค้าง', 'งานถัดไป', 'กำหนด', 'หลักประกัน(บาท)'],
    shown.map(r => [RISK_LEVELS[r.level].label, r.score, r.contract_no, r.project_name, r.vendor_name, r.owner_major_name, r.officer_name, STAGES[r.stage], r.flags.map((f: string) => RISK_FLAGS[f]).join(' / '),
      r.overdue_tasks, r.max_overdue_days, r.open_defects, r.next_task, r.next_due, r.held_amount]))

  const watch: any[] = d.guarantee_watch
  return (
    <>
      <Card style={cardStyle} styles={{ body: { padding: 12 } }} className="mb-3">
        <div className="flex flex-wrap gap-2 mb-3 items-center">
          <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
            <Segmented value={filter.level ?? 'all'} onChange={v => setFilter({ ...filter, level: v })} options={[
              { value: 'all', label: `ทั้งหมด (${rows.length})` },
              ...['high', 'medium', 'low', 'none'].map(k => ({ value: k, label: `${RISK_LEVELS[k].label} (${count(k)})` })),
            ]} />
          </div>
          <Select allowClear placeholder="ปัจจัยเสี่ยง" style={{ minWidth: 200 }} value={filter.flag} onChange={v => setFilter({ ...filter, flag: v })} options={Object.entries(RISK_FLAGS).map(([value, label]) => ({ value, label }))} aria-label="กรองปัจจัยเสี่ยง" />
          <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="หน่วยงาน" style={{ minWidth: 180 }} value={filter.major} onChange={v => setFilter({ ...filter, major: v })} options={majors.map(m => ({ value: m, label: m }))} aria-label="กรองหน่วยงาน" />
          <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="เจ้าหน้าที่พัสดุ" style={{ minWidth: 180 }} value={filter.officer} onChange={v => setFilter({ ...filter, officer: v })} options={officers.map(([value, label]) => ({ value, label }))} aria-label="กรองเจ้าหน้าที่" />
          <Input.Search allowClear placeholder="ค้นหาสัญญา โครงการ ผู้รับจ้าง" style={{ maxWidth: 280 }} defaultValue={filter.q} onSearch={v => setFilter({ ...filter, q: v })} aria-label="ค้นหา" />
          <Button icon={<DownloadOutlined />} onClick={exportCsv} disabled={!shown.length}>ส่งออก CSV</Button>
        </div>
        <Table size="small" rowKey="id" columns={columns} dataSource={shown} pagination={{ pageSize: 20, hideOnSinglePage: true, showTotal: t => `${n(t)} สัญญา` }} scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ไม่มีสัญญาตามเงื่อนไข" /> }} />
        <Text type="secondary" style={{ fontSize: 12 }}>
          <InfoCircleOutlined /> คะแนน = ผลรวมน้ำหนักปัจจัย: เลยกำหนดคืน 4 · งานเกินกำหนด 3 (+1 ทุก 30 วันที่ค้าง สูงสุด +3) · หนังสือค้ำไม่คุ้มประกัน 3 · ชำรุดค้าง 2 (+1 ถ้าเกิน 30 วัน) · ไม่มีหลักประกัน/ไม่ตั้ง T/เอกสารหาย 2 · ไม่มีกรรมการ/ผู้ครอบครอง/มีงานใกล้กำหนด 1 — 6 ขึ้นไป = เสี่ยงสูง · 3–5 = ปานกลาง
        </Text>
      </Card>

      <Card style={cardStyle} title={`หนังสือค้ำประกันที่ต้องเฝ้าระวัง (${watch.length})`} styles={{ body: { padding: 12 } }}>
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>หมดอายุภายใน 90 วัน หรือหมดก่อนวันหมดประกัน + {d.rules.guarantee_margin_days} วัน</Text>
        <Table size="small" rowKey="id" dataSource={watch} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ไม่มีหนังสือค้ำประกันที่ต้องเฝ้าระวัง" /> }}
          columns={[
            { title: 'สัญญา', dataIndex: 'contract_no', render: (v: string, r: any) => <><Button type="link" size="small" style={{ padding: 0 }} onClick={() => open(r.contract_id)}>{v}</Button><div><Text type="secondary" style={{ fontSize: 12 }}>{r.vendor_name}</Text></div></> },
            { title: 'หลักประกัน', dataIndex: 'guarantee_type', render: (v: string, r: any) => <>{GUARANTEE_TYPES[v] ?? v}{r.bank_name ? ` · ${r.bank_name}` : ''}{r.doc_no ? ` · ${r.doc_no}` : ''}</> },
            { title: 'จำนวนเงิน', dataIndex: 'amount', align: 'right', render: fmtMoney },
            { title: 'หมดอายุ', dataIndex: 'expiry_date', render: (v: string, r: any) => <>{fmtDate(v)} <Tag color={r.days_left < 0 ? 'error' : r.days_left <= 30 ? 'warning' : 'default'}>{r.days_left < 0 ? `หมดแล้ว ${n(-r.days_left)} วัน` : `อีก ${n(r.days_left)} วัน`}</Tag></> },
            { title: 'วันหมดประกัน (T)', dataIndex: 'warranty_end_date', render: fmtDate },
            { title: '', dataIndex: 'too_soon', render: (v: boolean) => v ? <Tag color="error">ไม่คุ้มวันหมดประกัน — เรียกต่ออายุ</Tag> : null },
          ]} />
      </Card>
    </>
  )
}

// ─── แท็บ: ติดตามงาน ─────────────────────────────────────────────────────────
function TasksTab({ d, open }: { d: any; open: (id: number) => void }) {
  const [duty, setDuty] = useState<string | undefined>()
  const [state, setState] = useState<string>('all')
  const [q, setQ] = useState('')
  const tasks: any[] = d.open_tasks
  const stateOf = (t: any) => t.waiting ? 'waiting' : t.due_state
  const base = tasks.filter(t => !duty || t.duty === duty).filter(t => !q || `${t.contract_no} ${t.project_name} ${t.title} ${t.assignees ?? ''} ${t.officer_name ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  const shown = state === 'all' ? base : base.filter(t => stateOf(t) === state)
  const cnt = (s: string) => base.filter(t => stateOf(t) === s).length
  const sla = [...(d.sla as any[])].sort((a, b) => TASK_ORDER.indexOf(a.code) - TASK_ORDER.indexOf(b.code))
  const who = (t: any) => ['procurement', 'finance'].includes(t.duty) ? (t.duty === 'procurement' && t.officer_name ? t.officer_name : TASK_DUTIES[t.duty]) : t.assignees ?? (t.duty === 'approver' ? 'ผอ. (ไม่ได้ระบุผู้อนุมัติ)' : 'ยังไม่มอบหมาย')

  const exportCsv = () => downloadCsv(`ติดตามงานสัญญา-${stamp()}.csv`, ['งาน', 'เลขที่สัญญา', 'โครงการ', 'หน่วยงาน', 'หน้าที่', 'ผู้รับผิดชอบ', 'กำหนด', 'เกินกำหนด(วัน)', 'สถานะ'],
    shown.map(t => [t.title, t.contract_no, t.project_name, t.owner_major_name, TASK_DUTIES[t.duty], who(t), t.due_date, t.late_days > 0 ? t.late_days : 0,
      t.waiting ? 'รอขั้นก่อนหน้า' : t.due_state === 'overdue' ? 'เกินกำหนด' : t.due_state === 'near' ? 'ใกล้กำหนด' : 'ปกติ']))

  return (
    <>
      <Card style={cardStyle} className="mb-3" title="ประสิทธิภาพตามขั้นงาน (SLA)" styles={{ body: { padding: 12 } }}>
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>งานที่ปิดใน 12 เดือนล่าสุด เทียบวันที่ปิดกับวันกำหนด · งานเปิดนับเฉพาะสัญญาที่ดำเนินการ</Text>
        <Table size="small" rowKey="code" dataSource={sla} pagination={false} scroll={{ x: 'max-content' }} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีข้อมูล" /> }}
          columns={[
            { title: 'ขั้นงาน', dataIndex: 'code', render: (v: string) => TASK_NAMES[v] ?? v },
            { title: 'ผู้รับผิดชอบ', dataIndex: 'duty', render: (v: string) => TASK_DUTIES[v] ?? v },
            { title: 'ปิดแล้ว', dataIndex: 'done', align: 'right', render: n },
            {
              title: 'ทันกำหนด', dataIndex: 'on_time', width: 200, render: (v: number, r: any) => {
                const p = pct(v, r.done)
                return p == null ? '—' : <div className="flex items-center gap-2"><Progress percent={p} size="small" showInfo={false} strokeColor={p >= 80 ? STATUS_HEX.normal : p >= 50 ? STATUS_HEX.near : STATUS_HEX.overdue} style={{ width: 100, margin: 0 }} aria-label={`ทันกำหนด ${p}%`} /><span>{p}%</span></div>
              },
            },
            { title: 'ช้าเฉลี่ย (งานที่ช้า)', dataIndex: 'avg_late_days', align: 'right', render: (v: number) => v ? `${v.toFixed(1)} วัน` : '—' },
            { title: 'เปิดอยู่', dataIndex: 'open', align: 'right', render: n },
            { title: 'เกินกำหนด', dataIndex: 'overdue', align: 'right', render: (v: number) => v ? <Tag color="error">{v}</Tag> : 0 },
          ]} />
      </Card>

      <Card style={cardStyle} title={`งานที่เปิดอยู่ทุกสัญญา (${n(tasks.length)})`} styles={{ body: { padding: 12 } }}>
        <div className="flex flex-wrap gap-2 mb-3 items-center">
          <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
            <Segmented value={state} onChange={v => setState(v as string)} options={[
              { value: 'all', label: `ทั้งหมด (${base.length})` },
              { value: 'overdue', label: `เกินกำหนด (${cnt('overdue')})` },
              { value: 'near', label: `ใกล้กำหนด (${cnt('near')})` },
              { value: 'normal', label: `ปกติ (${cnt('normal')})` },
              { value: 'waiting', label: `รอขั้นก่อนหน้า (${cnt('waiting')})` },
            ]} />
          </div>
          <Select allowClear placeholder="ผู้รับผิดชอบ" style={{ minWidth: 200 }} value={duty} onChange={setDuty} options={Object.entries(TASK_DUTIES).map(([value, label]) => ({ value, label }))} aria-label="กรองผู้รับผิดชอบ" />
          <Input.Search allowClear placeholder="ค้นหางาน สัญญา ชื่อผู้รับผิดชอบ" style={{ maxWidth: 300 }} onSearch={setQ} aria-label="ค้นหางาน" />
          <Button icon={<DownloadOutlined />} onClick={exportCsv} disabled={!shown.length}>ส่งออก CSV</Button>
        </div>
        <Table size="small" rowKey="id" dataSource={shown} pagination={{ pageSize: 20, hideOnSinglePage: true, showTotal: t => `${n(t)} งาน` }} scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ไม่มีงานตามเงื่อนไข" /> }}
          columns={[
            { title: 'งาน', dataIndex: 'title', render: (v: string, r: any) => <><div>{v}</div><Button type="link" size="small" style={{ padding: 0, fontSize: 12 }} onClick={() => open(r.contract_id)}>{r.contract_no}</Button> <Text type="secondary" style={{ fontSize: 12 }}>{r.project_name}</Text></> },
            { title: 'หน้าที่', dataIndex: 'duty', width: 150, render: (v: string) => TASK_DUTIES[v] ?? v },
            { title: 'ผู้รับผิดชอบ', width: 200, render: (_: unknown, r: any) => who(r) },
            { title: 'กำหนด', dataIndex: 'due_date', width: 200, sorter: (a, b) => a.due_date.localeCompare(b.due_date), render: (v: string, r: any) => r.waiting ? <><Tag>รอขั้นก่อนหน้า</Tag><Text type="secondary" style={{ fontSize: 12 }}>{fmtDate(v)}</Text></> : <DueTag state={r.due_state} date={v} /> },
            { title: 'ช้า/เหลือ', dataIndex: 'late_days', width: 110, align: 'right', sorter: (a, b) => a.late_days - b.late_days, defaultSortOrder: 'descend', render: (v: number, r: any) => v > 0 && !r.waiting ? <Text type="danger">ช้า {n(v)} วัน</Text> : <Text type="secondary">{v > 0 ? `เลยมา ${n(v)} วัน` : `อีก ${n(-v)} วัน`}</Text> },
          ]} />
      </Card>
    </>
  )
}

// ─── แท็บ: ภาระงานเจ้าหน้าที่พัสดุ ──────────────────────────────────────────────
function WorkloadTab({ d, goOfficer }: { d: any; goOfficer: (id: number) => void }) {
  const { theme, axis, base } = useChartBase()
  const rows: any[] = d.workload
  const withWork = rows.filter(r => r.active_contracts > 0 || r.open_tasks > 0 || r.done_12m > 0)
  const totalActive = rows.reduce((s, r) => s + r.active_contracts, 0)
  const avg = withWork.length ? totalActive / withWork.length : 0
  const maxActive = Math.max(1, ...rows.map(r => r.active_contracts))
  const chartRows = withWork.slice(0, 25)

  const columns: ColumnsType<any> = [
    { title: 'เจ้าหน้าที่', dataIndex: 'name', fixed: 'left', render: (v: string, r: any) => <><div>{v}{!r.is_active && <Tag className="ml-1">พ้นสภาพ</Tag>}</div><Text type="secondary" style={{ fontSize: 12 }}>{r.position_name ?? ''}</Text></> },
    {
      title: 'สัญญาในมือ', dataIndex: 'active_contracts', width: 170, sorter: (a, b) => a.active_contracts - b.active_contracts, defaultSortOrder: 'descend',
      render: (v: number, r: any) => (
        <div>
          <div className="flex items-center gap-2"><Progress percent={Math.round((v / maxActive) * 100)} showInfo={false} size="small" strokeColor="#0891b2" status="normal" style={{ width: 80, margin: 0 }} aria-hidden /><Text strong>{n(v)}</Text></div>
          {avg > 0 && v > 0 && <Text type="secondary" style={{ fontSize: 11 }}>{v >= avg * 1.5 ? 'สูงกว่าเฉลี่ยมาก' : v > avg * 1.15 ? 'สูงกว่าเฉลี่ย' : v < avg * 0.85 ? 'ต่ำกว่าเฉลี่ย' : 'ใกล้เคียงเฉลี่ย'} ({(v / avg).toFixed(1)}×)</Text>}
          {r.no_t > 0 && <div><Tag color="warning" style={{ fontSize: 11 }}>ยังไม่ตั้ง T {r.no_t}</Tag></div>}
        </div>
      ),
    },
    { title: 'วงเงินในมือ', dataIndex: 'active_value', width: 130, align: 'right', sorter: (a, b) => a.active_value - b.active_value, render: (v: number) => short(v) },
    { title: 'งานพัสดุเปิด', dataIndex: 'open_tasks', width: 100, align: 'right', sorter: (a, b) => a.open_tasks - b.open_tasks, render: n },
    { title: 'เกินกำหนด', dataIndex: 'overdue_tasks', width: 95, align: 'right', sorter: (a, b) => a.overdue_tasks - b.overdue_tasks, render: (v: number) => v ? <Tag color="error">{v}</Tag> : 0 },
    { title: 'ครบใน 30 วัน', dataIndex: 'due_30', width: 100, align: 'right', render: (v: number) => v ? <Tag color="warning">{v}</Tag> : 0 },
    { title: <Tooltip title="งานของกรรมการ การเงิน หรือผู้อนุมัติในสัญญาที่รับผิดชอบ ซึ่งเกินกำหนด — เจ้าหน้าที่ต้องติดตาม">หน้าที่อื่นค้าง <InfoCircleOutlined /></Tooltip>, dataIndex: 'others_overdue', width: 110, align: 'right', render: (v: number) => v ? <Tag color="orange">{v}</Tag> : 0 },
    { title: 'ชำรุดค้าง', dataIndex: 'open_defects', width: 85, align: 'right', render: (v: number) => v ? <Tag color="error">{v}</Tag> : 0 },
    { title: 'ปิดงาน (12 ด.)', dataIndex: 'done_12m', width: 110, align: 'right', sorter: (a, b) => a.done_12m - b.done_12m, render: n },
    {
      title: 'ทันกำหนด', dataIndex: 'done_on_time_12m', width: 120, sorter: (a, b) => (pct(a.done_on_time_12m, a.done_12m) ?? -1) - (pct(b.done_on_time_12m, b.done_12m) ?? -1),
      render: (v: number, r: any) => { const p = pct(v, r.done_12m); return p == null ? '—' : <Tag color={p >= 80 ? 'success' : p >= 50 ? 'warning' : 'error'}>{p}%</Tag> },
    },
    { title: 'ช้าเฉลี่ย', dataIndex: 'avg_late_days', width: 90, align: 'right', render: (v: number | null) => v ? `${v.toFixed(1)} วัน` : '—' },
    { title: 'เสนอคืน (12 ด.)', dataIndex: 'proposed_12m', width: 110, align: 'right', render: n },
    { title: 'ลงทะเบียน (12 ด.)', dataIndex: 'registered_12m', width: 120, align: 'right', render: n },
    { title: 'บันทึกในระบบ (90 วัน)', dataIndex: 'actions_90d', width: 140, align: 'right', sorter: (a, b) => a.actions_90d - b.actions_90d, render: n },
    { title: 'ใช้งานล่าสุด', dataIndex: 'last_action_at', width: 120, render: (v: string | null) => v ? dayjs(v).locale('th').format('DD/MM/BBBB') : '—' },
    { title: '', width: 90, render: (_: unknown, r: any) => r.active_contracts > 0 ? <Button size="small" onClick={() => goOfficer(r.user_id)}>ดูสัญญา</Button> : null },
  ]
  const exportCsv = () => downloadCsv(`ภาระงานเจ้าหน้าที่พัสดุ-${stamp()}.csv`,
    ['เจ้าหน้าที่', 'ตำแหน่ง', 'สัญญาในมือ', 'วงเงินในมือ', 'ยังไม่ตั้ง T', 'งานพัสดุเปิด', 'เกินกำหนด', 'ครบใน 30 วัน', 'หน้าที่อื่นค้าง', 'ชำรุดค้าง', 'ปิดงาน 12 เดือน', 'ทันกำหนด %', 'ช้าเฉลี่ย(วัน)', 'เสนอคืน 12 เดือน', 'ลงทะเบียน 12 เดือน', 'บันทึกในระบบ 90 วัน', 'ปิดสัญญา 12 เดือน'],
    rows.map(r => [r.name, r.position_name, r.active_contracts, r.active_value, r.no_t, r.open_tasks, r.overdue_tasks, r.due_30, r.others_overdue, r.open_defects, r.done_12m,
      pct(r.done_on_time_12m, r.done_12m), r.avg_late_days?.toFixed(1), r.proposed_12m, r.registered_12m, r.actions_90d, r.closed_12m]))

  return (
    <>
      {!d.can_see_all_staff && <Alert className="mb-3" type="info" showIcon title="แสดงเฉพาะภาระงานของคุณ" description="ภาระงานของเจ้าหน้าที่ทุกคนเปิดให้ ผอ. หัวหน้ากลุ่มงานพัสดุ และผู้ดูแลระบบ" />}
      {d.counts.no_officer > 0 && <Alert className="mb-3" type="warning" showIcon title={`มี ${d.counts.no_officer} สัญญาที่ยังไม่กำหนดเจ้าหน้าที่ผู้รับผิดชอบ — ไม่ถูกนับในภาระงานของใคร`} />}
      <Row gutter={[12, 12]} className="mb-3">
        <Col xs={12} md={6}><StatCard title="เจ้าหน้าที่ที่มีงาน" value={n(withWork.length)} unit="คน" note={`จากทั้งหมด ${n(rows.length)} คน`} /></Col>
        <Col xs={12} md={6}><StatCard title="สัญญาเฉลี่ยต่อคน" value={avg.toFixed(1)} unit="ฉบับ" note={`รวม ${n(totalActive)} ฉบับ`} /></Col>
        <Col xs={12} md={6}><StatCard title="งานพัสดุเกินกำหนด" value={n(rows.reduce((s, r) => s + r.overdue_tasks, 0))} unit="งาน" danger={rows.some(r => r.overdue_tasks > 0)} note={`ครบใน 30 วัน ${n(rows.reduce((s, r) => s + r.due_30, 0))} งาน`} /></Col>
        <Col xs={12} md={6}><StatCard title="ปิดงานใน 12 เดือน" value={n(rows.reduce((s, r) => s + r.done_12m, 0))} unit="งาน" note={`ทันกำหนด ${pct(rows.reduce((s, r) => s + r.done_on_time_12m, 0), rows.reduce((s, r) => s + r.done_12m, 0)) ?? '—'}%`} /></Col>
      </Row>
      <Row gutter={[12, 12]} className="mb-3">
        <Col xs={24} lg={12}>
          <ChartCard title="สัญญาในมือรายคน" sub={`เส้นประ = ค่าเฉลี่ย ${avg.toFixed(1)} ฉบับต่อคน`}>
            {chartRows.length === 0 ? <NoData /> : (
              <EChart theme={theme} height={Math.max(220, chartRows.length * 30 + 50)} option={{
                ...base, legend: undefined,
                grid: { left: 8, right: 40, top: 8, bottom: 8, containLabel: true },
                xAxis: { type: 'value', minInterval: 1, ...axis },
                yAxis: { type: 'category', data: chartRows.map(r => r.name), inverse: true, axisLabel: { fontSize: 11 }, axisTick: { show: false } },
                series: [{
                  type: 'bar', barMaxWidth: 16, itemStyle: { color: '#0891b2', borderRadius: [0, 4, 4, 0] },
                  label: { show: true, position: 'right', fontSize: 11, formatter: (p: any) => p.value || '' },
                  markLine: { symbol: 'none', silent: true, lineStyle: { type: 'dashed', color: '#64748b' }, label: { show: false }, data: [{ xAxis: avg }] },
                  data: chartRows.map(r => r.active_contracts),
                }],
              }} />
            )}
          </ChartCard>
        </Col>
        <Col xs={24} lg={12}>
          <ChartCard title="งานพัสดุที่เปิดอยู่รายคน แยกความเร่งด่วน" sub="งานของเจ้าหน้าที่พัสดุในสัญญาที่รับผิดชอบ">
            {chartRows.length === 0 ? <NoData /> : (
              <EChart theme={theme} height={Math.max(220, chartRows.length * 30 + 70)} option={{
                ...base,
                tooltip: { ...base.tooltip, formatter: (p: any[]) => `${escHtml(chartRows[p[0].dataIndex].name)}<br/>${p.map(x => `${x.marker}${escHtml(x.seriesName)} <b>${x.value}</b>`).join('<br/>')}` },
                grid: { left: 8, right: 24, top: 8, bottom: 36, containLabel: true },
                xAxis: { type: 'value', minInterval: 1, ...axis },
                yAxis: { type: 'category', data: chartRows.map(r => r.name), inverse: true, axisLabel: { fontSize: 11 }, axisTick: { show: false } },
                series: ([['overdue', 'เกินกำหนด'], ['near', 'ครบใน 30 วัน'], ['normal', 'หลัง 30 วัน']] as const).map(([k, name]) => ({
                  name, type: 'bar', stack: 'w', barMaxWidth: 16, itemStyle: { color: STATUS_HEX[k], borderColor: 'transparent', borderWidth: 1 },
                  label: { show: true, fontSize: 10, color: '#fff', formatter: (p: any) => p.value || '' },
                  data: chartRows.map(r => k === 'overdue' ? r.overdue_tasks : k === 'near' ? r.due_30 : Math.max(0, r.open_tasks - r.overdue_tasks - r.due_30)),
                })),
              }} />
            )}
          </ChartCard>
        </Col>
      </Row>
      <Card style={cardStyle} title="ตารางภาระงานและผลงานรายคน" extra={<Button size="small" icon={<DownloadOutlined />} onClick={exportCsv} disabled={!rows.length}>ส่งออก CSV</Button>} styles={{ body: { padding: 12 } }}>
        <Table size="small" rowKey="user_id" columns={columns} dataSource={rows} pagination={{ pageSize: 30, hideOnSinglePage: true }} scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ไม่มีข้อมูลเจ้าหน้าที่" /> }} />
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
          <InfoCircleOutlined /> วัดจากข้อมูลจริงในระบบ: <b>งานในมือ</b> นับจากสัญญาที่ระบุเจ้าหน้าที่เป็นผู้รับผิดชอบ · <b>ผลงาน</b> นับจากสิ่งที่ผู้นั้นลงมือทำเอง ได้แก่ ปิดงานตามกำหนด (เทียบวันปิดกับวันกำหนด) ทำบันทึกเสนอคืน ลงทะเบียนสัญญา และจำนวนรายการที่บันทึกในประวัติระบบ
        </Text>
      </Card>
    </>
  )
}

// ─── แท็บ: แนวโน้ม ───────────────────────────────────────────────────────────
function TrendTab({ d }: { d: any }) {
  const { theme, P, axis, base } = useChartBase()
  const t: any[] = d.trend
  const cats = t.map(x => monthLabel(x.month))
  const empty = t.every(x => !x.accepted && !x.proposed && !x.paid && !x.tasks_done && !x.defects_found && !x.defects_fixed)
  if (empty) return <Card style={cardStyle}><NoData /></Card>
  const xAxis = { type: 'category', data: cats, axisLabel: { fontSize: 10, color: P.muted, interval: 0, rotate: 45 }, axisTick: { show: false } }
  const grid = { left: 8, right: 16, top: 16, bottom: 40, containLabel: true }
  const [c1, c2, c3] = P.types
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} lg={12}>
        <ChartCard title="ปริมาณงานรายเดือน" sub="ตรวจรับเข้าระยะประกัน · เสนอคืน · จ่ายคืนหลักประกัน (ฉบับ)">
          <EChart theme={theme} height={280} option={{
            ...base, tooltip: { ...base.tooltip, axisPointer: { type: 'line' } }, grid, xAxis, yAxis: { type: 'value', minInterval: 1, ...axis },
            series: [['accepted', 'ตรวจรับ', c1], ['proposed', 'เสนอคืน', c2], ['paid', 'จ่ายคืน', c3]].map(([k, name, color]) => ({
              name, type: 'line', smooth: false, symbolSize: 7, lineStyle: { width: 2, color }, itemStyle: { color }, data: t.map(x => x[k]),
            })),
          }} />
        </ChartCard>
      </Col>
      <Col xs={24} lg={12}>
        <ChartCard title="งานที่ปิดรายเดือน ทันกำหนด/ช้า">
          <EChart theme={theme} height={280} option={{
            ...base, grid, xAxis, yAxis: { type: 'value', minInterval: 1, ...axis },
            series: [
              { name: 'ทันกำหนด', type: 'bar', stack: 'd', barMaxWidth: 22, itemStyle: { color: STATUS_HEX.normal, borderColor: 'transparent', borderWidth: 1 }, data: t.map(x => x.tasks_done - x.tasks_late) },
              { name: 'ช้ากว่ากำหนด', type: 'bar', stack: 'd', barMaxWidth: 22, itemStyle: { color: STATUS_HEX.overdue, borderColor: 'transparent', borderWidth: 1, borderRadius: [4, 4, 0, 0] }, data: t.map(x => x.tasks_late) },
            ],
          }} />
        </ChartCard>
      </Col>
      <Col xs={24} lg={12}>
        <ChartCard title="ความชำรุด พบ/ซ่อมเสร็จ รายเดือน">
          <EChart theme={theme} height={280} option={{
            ...base, grid, xAxis, yAxis: { type: 'value', minInterval: 1, ...axis },
            series: [
              { name: 'พบชำรุด', type: 'bar', barMaxWidth: 16, itemStyle: { color: c2, borderRadius: [4, 4, 0, 0] }, data: t.map(x => x.defects_found) },
              { name: 'ซ่อมเสร็จ', type: 'bar', barMaxWidth: 16, itemStyle: { color: c3, borderRadius: [4, 4, 0, 0] }, data: t.map(x => x.defects_fixed) },
            ],
          }} />
        </ChartCard>
      </Col>
      <Col xs={24} lg={12}>
        <ChartCard title="ยอดคืนหลักประกันรายเดือน (บาท)" sub="ยอดสุทธิหลังหัก">
          <EChart theme={theme} height={280} option={{
            ...base, legend: undefined, tooltip: { ...base.tooltip, formatter: (p: any[]) => `${escHtml(p[0].name)}<br/><b>${fmtMoney(p[0].value)}</b> บาท` },
            grid, xAxis, yAxis: { type: 'value', ...axis, axisLabel: { ...axis.axisLabel, formatter: short } },
            series: [{ type: 'bar', barMaxWidth: 22, itemStyle: { color: c1, borderRadius: [4, 4, 0, 0] }, data: t.map(x => x.paid_amount) }],
          }} />
        </ChartCard>
      </Col>
    </Row>
  )
}

// ─── แท็บ: ผู้รับจ้าง ─────────────────────────────────────────────────────────
function VendorsTab({ d }: { d: any }) {
  const { theme, axis, base } = useChartBase()
  const rows: any[] = d.vendors
  const top = rows.filter(v => v.defects > 0).slice(0, 12)
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} xl={9}>
        <ChartCard title="ผู้รับจ้างที่พบชำรุดมากที่สุด" sub="ชำรุดทั้งหมด แยกที่ซ่อมแล้วกับที่ยังค้าง">
          {top.length === 0 ? <NoData /> : (
            <EChart theme={theme} height={Math.max(220, top.length * 30 + 70)} option={{
              ...base,
              grid: { left: 8, right: 24, top: 8, bottom: 36, containLabel: true },
              xAxis: { type: 'value', minInterval: 1, ...axis },
              yAxis: { type: 'category', data: top.map(v => v.name.length > 22 ? `${v.name.slice(0, 21)}…` : v.name), inverse: true, axisLabel: { fontSize: 11 }, axisTick: { show: false } },
              series: [
                { name: 'ซ่อมแล้ว', type: 'bar', stack: 'v', barMaxWidth: 16, itemStyle: { color: STATUS_HEX.normal, borderColor: 'transparent', borderWidth: 1 }, data: top.map(v => v.defects - v.open_defects) },
                { name: 'ยังค้าง', type: 'bar', stack: 'v', barMaxWidth: 16, itemStyle: { color: STATUS_HEX.overdue, borderColor: 'transparent', borderWidth: 1 }, data: top.map(v => v.open_defects) },
              ],
            }} />
          )}
        </ChartCard>
      </Col>
      <Col xs={24} xl={15}>
        <Card style={{ ...cardStyle, height: '100%' }} size="small" title="ผลงานผู้รับจ้าง" extra={<Button size="small" icon={<DownloadOutlined />} disabled={!rows.length} onClick={() => downloadCsv(`ผลงานผู้รับจ้าง-${stamp()}.csv`,
          ['ผู้รับจ้าง', 'สัญญา', 'ดำเนินการ', 'วงเงินรวม', 'ชำรุด', 'ชำรุดค้าง', 'ชำรุดต่อสัญญา', 'ตรวจไม่ผ่าน %', 'ซ่อมเฉลี่ย(วัน)', 'หลักประกันถือไว้'],
          rows.map(v => [v.name, v.contracts, v.active, v.value, v.defects, v.open_defects, (v.defects / v.contracts).toFixed(2), pct(v.failed_inspections, v.inspections), v.avg_fix_days?.toFixed(1), v.held_amount]))}>ส่งออก CSV</Button>}>
          <Table size="small" rowKey="id" dataSource={rows} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 'max-content' }}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีข้อมูล" /> }}
            columns={[
              { title: 'ผู้รับจ้าง', dataIndex: 'name' },
              { title: 'สัญญา', dataIndex: 'contracts', align: 'right', sorter: (a, b) => a.contracts - b.contracts, render: (v: number, r: any) => <>{v}<Text type="secondary" style={{ fontSize: 12 }}> (ดำเนินการ {r.active})</Text></> },
              { title: 'วงเงินรวม', dataIndex: 'value', align: 'right', sorter: (a, b) => a.value - b.value, render: short },
              { title: 'ชำรุด/สัญญา', align: 'right', sorter: (a, b) => a.defects / a.contracts - b.defects / b.contracts, render: (_: unknown, r: any) => { const x = r.defects / r.contracts; return x ? <Tag color={x >= 1 ? 'error' : x >= 0.5 ? 'warning' : 'default'}>{x.toFixed(2)}</Tag> : '0' } },
              { title: 'ชำรุดค้าง', dataIndex: 'open_defects', align: 'right', render: (v: number, r: any) => v ? <Tooltip title={`เก่าสุด ${r.oldest_open_days} วัน`}><Tag color="error">{v}</Tag></Tooltip> : 0 },
              { title: 'ตรวจไม่ผ่าน', align: 'right', render: (_: unknown, r: any) => r.inspections ? `${pct(r.failed_inspections, r.inspections)}% (${r.failed_inspections}/${r.inspections})` : '—' },
              { title: 'ซ่อมเฉลี่ย', dataIndex: 'avg_fix_days', align: 'right', sorter: (a, b) => (a.avg_fix_days ?? -1) - (b.avg_fix_days ?? -1), render: (v: number | null) => days(v) },
              { title: 'หลักประกันถือไว้', dataIndex: 'held_amount', align: 'right', render: fmtMoney },
            ]} />
        </Card>
      </Col>
    </Row>
  )
}

// ─── แท็บ: หน่วยงานและประเภทงาน ──────────────────────────────────────────────
function UnitsTab({ d, goMajor }: { d: any; goMajor: (m: string) => void }) {
  const cols = (label: string, render?: (v: string) => React.ReactNode, onClick?: (v: string) => void): ColumnsType<any> => [
    { title: label, dataIndex: 'key', render: (v: string) => onClick ? <Button type="link" size="small" style={{ padding: 0 }} onClick={() => onClick(v)}>{render ? render(v) : v}</Button> : render ? render(v) : v },
    { title: 'สัญญาดำเนินการ', dataIndex: 'active', align: 'right', sorter: (a, b) => a.active - b.active },
    { title: 'วงเงิน', dataIndex: 'value', align: 'right', render: short, sorter: (a, b) => a.value - b.value },
    { title: 'หลักประกันถือไว้', dataIndex: 'held', align: 'right', render: fmtMoney },
    { title: 'งานเกินกำหนด', dataIndex: 'overdue_tasks', align: 'right', render: (v: number) => v ? <Tag color="error">{v}</Tag> : 0, sorter: (a, b) => a.overdue_tasks - b.overdue_tasks },
    { title: 'ชำรุดค้าง', dataIndex: 'open_defects', align: 'right', render: (v: number) => v ? <Tag color="error">{v}</Tag> : 0 },
    { title: 'เสี่ยงสูง', dataIndex: 'high_risk', align: 'right', render: (v: number) => v ? <Tag color="error">{v}</Tag> : 0, sorter: (a, b) => a.high_risk - b.high_risk },
  ]
  return (
    <Row gutter={[12, 12]}>
      <Col xs={24} xl={14}>
        <Card size="small" style={cardStyle} title="แยกตามหน่วยงานเจ้าของโครงการ">
          <Table size="small" rowKey="key" dataSource={d.by_major} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 'max-content' }} columns={cols('หน่วยงาน', undefined, goMajor)}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีข้อมูล" /> }} />
        </Card>
      </Col>
      <Col xs={24} xl={10}>
        <Card size="small" style={cardStyle} title="แยกตามประเภทงาน">
          <Table size="small" rowKey="key" dataSource={d.by_work_type} pagination={false} scroll={{ x: 'max-content' }} columns={cols('ประเภท', v => WORK_TYPES[v] ?? v)}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีข้อมูล" /> }} />
        </Card>
      </Col>
    </Row>
  )
}

// ─── หน้า ─────────────────────────────────────────────────────────────────────
const AnalyticsContent = () => {
  const { message } = App.useApp()
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('health')
  const [riskFilter, setRiskFilter] = useState<any>({ level: 'all' })
  const [openId, setOpenId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try { setD(await api('analytics')) } catch (e) { message.error((e as Error).message) } finally { setLoading(false) }
  }, [message])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- โหลดข้อมูลจาก API
  useEffect(() => { load() }, [load])

  const goRisk = useCallback((f: any) => { setRiskFilter({ level: 'all', ...f }); setTab('risk') }, [])
  const items = useMemo(() => d ? [
    { key: 'health', label: 'สุขภาพระบบ', children: <HealthTab d={d} goRisk={goRisk} /> },
    { key: 'risk', label: `ทะเบียนความเสี่ยง (${d.contracts.filter((r: any) => r.level === 'high').length})`, children: <RiskTab d={d} filter={riskFilter} setFilter={setRiskFilter} open={setOpenId} /> },
    { key: 'tasks', label: `ติดตามงาน (${d.open_tasks.filter((t: any) => t.due_state === 'overdue' && !t.waiting).length})`, children: <TasksTab d={d} open={setOpenId} /> },
    { key: 'workload', label: 'ภาระงานเจ้าหน้าที่พัสดุ', children: <WorkloadTab d={d} goOfficer={id => goRisk({ officer: id })} /> },
    { key: 'cash', label: 'เงินจ่ายออกรายเดือน', children: <CashflowPanel /> },
    { key: 'trend', label: 'แนวโน้ม 12 เดือน', children: <TrendTab d={d} /> },
    { key: 'vendors', label: 'ผู้รับจ้าง', children: <VendorsTab d={d} /> },
    { key: 'units', label: 'หน่วยงาน/ประเภทงาน', children: <UnitsTab d={d} goMajor={m => goRisk({ major: m })} /> },
  ] : [], [d, riskFilter, goRisk])

  return (
    <>
      <div className="flex justify-between items-center flex-wrap gap-2 mb-2">
        <Text type="secondary">{d ? `ข้อมูล ณ ${fmtDate(d.today)} · ตัวเลขทุกแท็บมาจากชุดข้อมูลเดียวกัน` : ''}</Text>
        <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>รีเฟรช</Button>
      </div>
      {!d && loading && <Card style={cardStyle} loading />}
      {d && <Tabs activeKey={tab} onChange={setTab} items={items} destroyOnHidden />}
      <ContractDrawer id={openId} onClose={() => setOpenId(null)} />
    </>
  )
}

export default function ContractAnalyticsPage() {
  return (
    <ContractPage screen="analytics" title="วิเคราะห์เชิงลึก" icon={<FaChartLine />} subtitle="ความเสี่ยงรายสัญญา ติดตามงานทุกขั้น ภาระงานเจ้าหน้าที่ แนวโน้ม และผลงานผู้รับจ้าง">
      {() => <AnalyticsContent />}
    </ContractPage>
  )
}
