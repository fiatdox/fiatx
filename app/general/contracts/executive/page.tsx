'use client'
// หน้าจอผู้บริหาร อ่านอย่างเดียว: เงินจ่ายออกรายเดือน (มียอดเงิน — ผู้บริหารต้องใช้วางแผนการเงิน)
// และวันหมดประกันของทุกสัญญา (แท็บนี้ไม่มียอดเงิน)
// กราฟและตัวเลขคำนวณจากรายการชุดเดียวกับตาราง จึงตรงกันเสมอ
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { App, Card, Col, Empty, Row, Segmented, Select, Table, Tabs, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { CheckCircleOutlined, ClockCircleOutlined, ExclamationCircleOutlined } from '@ant-design/icons'
import { FaCalendarCheck } from 'react-icons/fa'
import dayjs from 'dayjs'
import EChart from '@/app/components/EChart'
import { useThemeMode } from '@/app/components/ThemeProvider'
import { escHtml, PALETTES } from '@/app/lib/chartKit'
import { api, cardStyle, ContractPage, fmtDate, RETURN_STATUS, StatCard, WORK_TYPES } from '../contractShared'
import { CashflowPanel } from '../cashflowPanel'

const { Text } = Typography

type View = 'active' | 'near' | 'ended' | 'unset' | 'closed'

/* eslint-disable @typescript-eslint/no-explicit-any */
const stateOf = (r: any): View => {
  if (r.status === 'returned') return 'closed'
  if (!r.warranty_end_date) return 'unset'
  if (r.due_state === 'overdue') return 'ended'
  return r.due_state === 'near' ? 'near' : 'active'
}
// สีสถานะมีคำกำกับใน legend และป้ายเสมอ ไม่ใช้สีอย่างเดียว
const VIEWS: { key: View; label: string; hex: string }[] = [
  { key: 'ended', label: 'หมดประกันแล้ว', hex: '#dc2626' },
  { key: 'near', label: 'ใกล้หมดประกัน', hex: '#f59e0b' },
  { key: 'active', label: 'อยู่ในประกัน', hex: '#0d9488' },
  { key: 'unset', label: 'ยังไม่ตั้งวันหมดประกัน', hex: '#94a3b8' },
]

const StateTag = ({ row }: { row: any }) => {
  switch (stateOf(row)) {
    case 'closed': return <Tag color="default" icon={<CheckCircleOutlined />}>คืนหลักประกันแล้ว</Tag>
    case 'unset': return <Tag>ยังไม่ตั้งวันหมดประกัน</Tag>
    case 'ended': return <Tag color="error" icon={<ExclamationCircleOutlined />}>หมดประกันแล้ว</Tag>
    case 'near': return <Tag color="warning" icon={<ClockCircleOutlined />}>ใกล้หมดประกัน</Tag>
    default: return <Tag color="success" icon={<CheckCircleOutlined />}>อยู่ในประกัน</Tag>
  }
}

const daysLeft = (t: string) => dayjs(t).startOf('day').diff(dayjs().startOf('day'), 'day')
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

function ExecutiveCharts({ rows }: { rows: any[] }) {
  const { mode } = useThemeMode()
  const theme = mode === 'dark' ? 'dark' : 'light'
  const P = PALETTES[theme]
  const axis = { axisLabel: { fontSize: 11, color: P.muted }, splitLine: { lineStyle: { color: P.grid } } }
  const tooltip = { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: P.surface, borderColor: P.grid, textStyle: { color: P.text } }
  const legend = { bottom: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: P.muted } }
  const open = rows.filter(r => r.status === 'active')

  // วันหมดประกัน 12 เดือนข้างหน้า + กองแรก = หมดแล้วแต่ยังไม่คืน
  const now = dayjs()
  const months = [{ key: 'past', label: 'หมดแล้ว' }, ...Array.from({ length: 12 }, (_, i) => {
    const d = now.add(i, 'month')
    return { key: d.format('YYYY-MM'), label: `${TH_MONTHS[d.month()]} ${String(d.year() + 543).slice(2)}` }
  })].map(m => ({ ...m, n: open.filter(r => r.warranty_end_date && (m.key === 'past' ? daysLeft(r.warranty_end_date) < 0 : r.warranty_end_date.slice(0, 7) === m.key && daysLeft(r.warranty_end_date) >= 0)).length }))

  const majors = [...new Set(open.map(r => r.owner_major_name ?? 'ไม่ระบุหน่วยงาน'))]
    .map(m => ({ m, rows: open.filter(r => (r.owner_major_name ?? 'ไม่ระบุหน่วยงาน') === m) }))
    .sort((a, b) => b.rows.length - a.rows.length).slice(0, 12)

  // หมดประกันแล้วแต่ยังไม่คืน ค้างมานานเท่าไร
  const ended = open.filter(r => r.warranty_end_date && daysLeft(r.warranty_end_date) < 0).map(r => -daysLeft(r.warranty_end_date))
  const aging = [
    { label: '1–30 วัน', n: ended.filter(x => x <= 30).length, hex: '#fca5a5' },
    { label: '31–90 วัน', n: ended.filter(x => x > 30 && x <= 90).length, hex: '#f87171' },
    { label: '91–180 วัน', n: ended.filter(x => x > 90 && x <= 180).length, hex: '#dc2626' },
    { label: 'เกิน 180 วัน', n: ended.filter(x => x > 180).length, hex: '#7f1d1d' },
  ]
  const none = <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีข้อมูล" style={{ padding: '40px 0' }} />
  const card = (title: string, sub: string, body: React.ReactNode) => (
    <Card size="small" title={title} style={{ ...cardStyle, height: '100%' }}>
      <Text type="secondary" style={{ fontSize: 12 }}>{sub}</Text>{body}
    </Card>
  )

  return (
    <Row gutter={[12, 12]} className="mb-4">
      <Col xs={24} lg={12}>{card('สัญญาที่จะหมดประกัน รายเดือน', '12 เดือนข้างหน้า และที่หมดแล้วแต่ยังไม่คืนหลักประกัน (ฉบับ)', months.every(m => !m.n) ? none : (
        <EChart theme={theme} height={260} option={{
          backgroundColor: 'transparent', tooltip: { ...tooltip, formatter: (p: any[]) => `${escHtml(months[p[0].dataIndex].label)}<br/><b>${p[0].value}</b> สัญญา` },
          grid: { left: 8, right: 8, top: 20, bottom: 8, containLabel: true },
          xAxis: { type: 'category', data: months.map(m => m.label), axisLabel: { fontSize: 10, interval: 0, rotate: 45, color: P.muted }, axisTick: { show: false } },
          yAxis: { type: 'value', minInterval: 1, ...axis },
          series: [{ type: 'bar', barMaxWidth: 22, label: { show: true, position: 'top', fontSize: 10, formatter: (p: any) => p.value || '' },
            data: months.map(m => ({ value: m.n, itemStyle: { color: m.key === 'past' ? '#dc2626' : '#0891b2', borderRadius: [4, 4, 0, 0] } })) }],
        }} />
      ))}</Col>
      <Col xs={24} lg={12}>{card('หมดประกันแล้วแต่ยังไม่คืน ค้างมานาน', 'นับจากวันหมดประกันถึงวันนี้ · ยิ่งสีเข้มยิ่งค้างนาน', ended.length === 0 ? none : (
        <EChart theme={theme} height={260} option={{
          backgroundColor: 'transparent', tooltip,
          grid: { left: 8, right: 40, top: 8, bottom: 8, containLabel: true },
          xAxis: { type: 'value', minInterval: 1, ...axis },
          yAxis: { type: 'category', data: aging.map(a => a.label), inverse: true, axisLabel: { fontSize: 11 }, axisTick: { show: false } },
          series: [{ type: 'bar', barMaxWidth: 20, label: { show: true, position: 'right', fontSize: 11, formatter: (p: any) => p.value || '' },
            data: aging.map(a => ({ value: a.n, itemStyle: { color: a.hex, borderRadius: [0, 4, 4, 0] } })) }],
        }} />
      ))}</Col>
      <Col xs={24}>{card('สถานะประกันแยกตามหน่วยงานเจ้าของโครงการ', 'สัญญาที่ยังไม่คืนหลักประกัน 12 หน่วยงานแรก', majors.length === 0 ? none : (
        <EChart theme={theme} height={Math.max(220, majors.length * 32 + 70)} option={{
          backgroundColor: 'transparent', tooltip, legend,
          grid: { left: 8, right: 24, top: 8, bottom: 36, containLabel: true },
          xAxis: { type: 'value', minInterval: 1, ...axis },
          yAxis: { type: 'category', data: majors.map(x => x.m), inverse: true, axisLabel: { fontSize: 11 }, axisTick: { show: false } },
          series: VIEWS.map(v => ({
            name: v.label, type: 'bar', stack: 's', barMaxWidth: 18, itemStyle: { color: v.hex, borderColor: 'transparent', borderWidth: 1 },
            label: { show: true, fontSize: 10, color: '#fff', formatter: (p: any) => p.value || '' },
            data: majors.map(x => x.rows.filter(r => stateOf(r) === v.key).length),
          })),
        }} />
      ))}</Col>
    </Row>
  )
}

const ExecutiveContent = () => {
  const { message } = App.useApp()
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<View | 'all'>('all')
  const [major, setMajor] = useState<string | undefined>()

  const load = useCallback(async () => {
    try { setRows(await api('warranty-board')) }
    catch (e) { message.error((e as Error).message) } finally { setLoading(false) }
  }, [message])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- โหลดข้อมูลจาก API
  useEffect(() => { load() }, [load])

  const scoped = useMemo(() => major ? rows.filter(r => (r.owner_major_name ?? 'ไม่ระบุหน่วยงาน') === major) : rows, [rows, major])
  const count = (v: View) => scoped.filter(r => stateOf(r) === v).length
  const shown = useMemo(() => view === 'all' ? scoped : scoped.filter(r => stateOf(r) === view), [scoped, view])
  const majors = useMemo(() => [...new Set(rows.map(r => r.owner_major_name ?? 'ไม่ระบุหน่วยงาน'))].sort(), [rows])
  const pending = scoped.filter(r => r.return_status === 'pending').length
  const in90 = scoped.filter(r => r.status === 'active' && r.warranty_end_date && daysLeft(r.warranty_end_date) >= 0 && daysLeft(r.warranty_end_date) <= 90).length

  const columns: ColumnsType<any> = [
    { title: 'เลขที่สัญญา', dataIndex: 'contract_no', width: 150 },
    { title: 'โครงการ', dataIndex: 'project_name', render: (v: string, r: any) => <><div>{v}</div><Text type="secondary" style={{ fontSize: 12 }}>{r.vendor_name}{r.owner_major_name ? ` · ${r.owner_major_name}` : ''}</Text></> },
    { title: 'ประเภท', dataIndex: 'work_type', width: 90, render: (v: string) => WORK_TYPES[v] },
    { title: 'วันตรวจรับ', dataIndex: 'accepted_date', width: 110, render: fmtDate },
    {
      title: 'วันหมดประกัน', dataIndex: 'warranty_end_date', width: 190,
      sorter: (a, b) => (a.warranty_end_date ?? '9').localeCompare(b.warranty_end_date ?? '9'),
      render: (v: string | null, r: any) => {
        if (!v) return '—'
        const left = daysLeft(v)
        return <><Text strong>{fmtDate(v)}</Text>{r.status === 'active' && <Text type={left < 0 ? 'danger' : 'secondary'} style={{ fontSize: 12 }}> ({left >= 0 ? `อีก ${left.toLocaleString('th-TH')} วัน` : `เลยมา ${(-left).toLocaleString('th-TH')} วัน`})</Text>}</>
      },
    },
    {
      title: 'สถานะ', width: 220,
      render: (_: unknown, r: any) => <><StateTag row={r} />{r.return_status && <Tag color={RETURN_STATUS[r.return_status]?.color}>{RETURN_STATUS[r.return_status]?.label}</Tag>}</>,
    },
  ]

  return (
    <>
      <Row gutter={[12, 12]} className="mb-4">
        <Col xs={12} md={6}><StatCard loading={loading} title="สัญญาที่ยังไม่คืนหลักประกัน" value={(scoped.length - count('closed')).toLocaleString('th-TH')} unit="ฉบับ" note={`คืนแล้ว ${count('closed').toLocaleString('th-TH')} ฉบับ`} /></Col>
        <Col xs={12} md={6}><StatCard loading={loading} title="หมดประกันแล้ว ยังไม่คืน" value={count('ended').toLocaleString('th-TH')} unit="ฉบับ" danger={count('ended') > 0} note={`รออนุมัติคืน ${pending} ฉบับ`} /></Col>
        <Col xs={12} md={6}><StatCard loading={loading} title="จะหมดประกันใน 90 วัน" value={in90.toLocaleString('th-TH')} unit="ฉบับ" note={`ใกล้กำหนดมาก ${count('near')} ฉบับ`} /></Col>
        <Col xs={12} md={6}><StatCard loading={loading} title="ยังไม่ตั้งวันหมดประกัน" value={count('unset').toLocaleString('th-TH')} unit="ฉบับ" danger={count('unset') > 0} note="ระบบยังเตือนไม่ได้" /></Col>
      </Row>
      {!loading && <ExecutiveCharts rows={scoped} />}
      <Card style={cardStyle} styles={{ body: { padding: 12 } }}>
        <div className="mb-3 flex flex-wrap gap-2 items-center">
          <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
            <Segmented value={view} onChange={v => setView(v as View | 'all')} options={[
              { value: 'all', label: `ทั้งหมด (${scoped.length})` },
              { value: 'near', label: `ใกล้หมดประกัน (${count('near')})` },
              { value: 'ended', label: `หมดประกันแล้ว (${count('ended')})` },
              { value: 'active', label: `อยู่ในประกัน (${count('active')})` },
              { value: 'unset', label: `ยังไม่ตั้ง (${count('unset')})` },
              { value: 'closed', label: `คืนแล้ว (${count('closed')})` },
            ]} />
          </div>
          <Select allowClear showSearch={{ optionFilterProp: 'label' }} placeholder="ทุกหน่วยงาน" style={{ minWidth: 220 }} value={major} onChange={setMajor}
            options={majors.map(m => ({ value: m, label: m }))} aria-label="กรองหน่วยงาน" />
        </div>
        <Table size="small" rowKey="id" loading={loading} columns={columns} dataSource={shown} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty description="ไม่มีสัญญา" /> }} />
      </Card>
    </>
  )
}

export default function ExecutiveContractsPage() {
  return (
    <ContractPage screen="executive" title="ผู้บริหาร" icon={<FaCalendarCheck />} subtitle="วันหมดประกันทุกสัญญา และเงินที่จ่ายออกรายเดือนเพื่อวางแผนการเงิน ดูได้อย่างเดียว">
      {() => (
        <Tabs destroyOnHidden items={[
          { key: 'cash', label: 'เงินจ่ายออกรายเดือน', children: <CashflowPanel /> },
          { key: 'warranty', label: 'วันหมดประกัน', children: <ExecutiveContent /> },
        ]} />
      )}
    </ContractPage>
  )
}
