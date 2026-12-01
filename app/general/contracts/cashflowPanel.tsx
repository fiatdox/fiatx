'use client'
// เงินจ่ายออกรายเดือนสำหรับตัดสินใจ: จ่ายจริงย้อนหลัง 12 เดือน และที่ต้องจ่าย 6 เดือนข้างหน้า แยกตามความแน่นอน
// นับเฉพาะเงินสดที่ออกจริง = ชำระหนี้ผู้รับจ้าง + คืนหลักประกันเงินสด (หนังสือค้ำประกันธนาคารคืนเป็นเอกสาร ไม่นับ)
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, App, Button, Card, Col, Empty, Row, Segmented, Space, Table, Tag, Tooltip, Typography } from 'antd'
import { DownloadOutlined, InfoCircleOutlined, ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import EChart from '@/app/components/EChart'
import { useThemeMode } from '@/app/components/ThemeProvider'
import { escHtml, PALETTES } from '@/app/lib/chartKit'
import { api, cardStyle, downloadCsv, fmtDate, fmtMoney, NO_CATEGORY, StatCard, useExpenseCategories } from './contractShared'

type Dim = 'category' | 'major' | 'kind'
const DIMS: { value: Dim; label: string }[] = [
  { value: 'category', label: 'หมวดค่าใช้จ่าย' },
  { value: 'major', label: 'หน่วยงานเจ้าของโครงการ' },
  { value: 'kind', label: 'ประเภทรายการ' },
]

const { Text } = Typography

/* eslint-disable @typescript-eslint/no-explicit-any */
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const TH_MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const mShort = (ym: string) => { const d = dayjs(`${ym}-01`); return `${TH_MONTHS[d.month()]} ${String(d.year() + 543).slice(2)}` }
const mFull = (ym: string) => { const d = dayjs(`${ym}-01`); return `${TH_MONTHS_FULL[d.month()]} ${d.year() + 543}` }
const short = (v: number) => v >= 1e6 ? `${(v / 1e6).toFixed(2)} ล้าน` : v >= 1e3 ? `${Math.round(v / 1e3).toLocaleString('th-TH')}k` : String(Math.round(v))
const baht = (v: number) => `${fmtMoney(v)} บาท`

export const CERTAINTY: Record<string, { label: string; tip: string; color: string }> = {
  committed: { label: 'แน่นอน', tip: 'มีใบแจ้งหนี้และวันครบกำหนด หรืออนุมัติคืนหลักประกันแล้ว', color: 'blue' },
  expected: { label: 'รออนุมัติ', tip: 'เสนอคืนหลักประกันแล้ว รอผู้มีอำนาจอนุมัติ', color: 'purple' },
  projected: { label: 'ประมาณการ', tip: 'คาดจากกำหนดในสัญญา (วันหมดประกัน + จำนวนวันคืน) ยังไม่มีการเสนอคืน', color: 'default' },
  no_due: { label: 'ไม่ระบุวัน', tip: 'ใบแจ้งหนี้ไม่ได้ระบุวันครบกำหนด หรือสัญญายังไม่ตั้งวันหมดประกัน', color: 'warning' },
}

export function CashflowPanel() {
  const { message } = App.useApp()
  const { mode } = useThemeMode()
  const theme = mode === 'dark' ? 'dark' : 'light'
  const P = PALETTES[theme]
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [sel, setSel] = useState<string | null>(null)
  const [cert, setCert] = useState('all')
  const [dim, setDim] = useState<Dim>('category')
  const [area, setArea] = useState<{ dim: Dim; key: string; label: string } | null>(null)
  const { label: catLabel } = useExpenseCategories()
  const groupLabel = (g: Dim, k: string) => g === 'category' ? catLabel(k || null) : g === 'major' ? k || 'ไม่ผูกสัญญา/ไม่ระบุหน่วยงาน' : k === 'payable' ? 'หนี้ผู้รับจ้าง' : 'คืนหลักประกันเงินสด'

  const load = useCallback(async () => {
    setLoading(true)
    try { setD(await api('cashflow')) } catch (e) { message.error((e as Error).message) } finally { setLoading(false) }
  }, [message])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- โหลดข้อมูลจาก API
  useEffect(() => { load() }, [load])

  const months: any[] = useMemo(() => d?.months ?? [], [d])
  const cur = d?.current_month as string | undefined
  const next = months.find(m => m.phase === 'future')
  const now = months.find(m => m.phase === 'current')
  const selected = sel ?? next?.month ?? null
  const past6 = months.filter(m => m.phase === 'past').slice(-6)
  const paidOf = (m: any) => m.paid_payables + m.paid_guarantees
  const planOf = (m: any) => m.committed + m.expected + m.projected + m.overdue
  const avg6 = past6.length ? past6.reduce((s, m) => s + paidOf(m), 0) / past6.length : 0

  const items: any[] = d?.items ?? []
  const groupKey = (dim: Dim, x: any) => dim === 'category' ? x.category ?? '' : dim === 'major' ? x.major_name ?? '' : x.kind
  const cashItems = items.filter(i => i.cash)
  const monthItems = cashItems.filter(i => i.month === selected && (!area || groupKey(area.dim, i) === area.key))
  const shownItems = cert === 'all' ? monthItems : monthItems.filter(i => (cert === 'overdue' ? i.overdue : i.certainty === cert && !i.overdue))
  const noDue = cashItems.filter(i => i.month == null)
  // ยอดบนปุ่มกรองนับจากรายการที่กรองตามด้านแล้ว ให้ตรงกับตาราง
  const sumBy = (f: (i: any) => boolean) => monthItems.filter(f).reduce((t, i) => t + i.amount, 0)
  const vendorSum = new Map<string, number>()
  for (const i of monthItems) vendorSum.set(i.vendor_name, (vendorSum.get(i.vendor_name) ?? 0) + i.amount)
  const byVendor = [...vendorSum.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount).slice(0, 10)

  if (!d) return loading ? <Card style={cardStyle} loading /> : <Card style={cardStyle}><Empty description="โหลดข้อมูลไม่สำเร็จ" /></Card>

  const selM = months.find(m => m.month === selected)
  const nextPlan = next ? planOf(next) : 0
  const vsAvg = avg6 > 0 && next ? Math.round(((nextPlan - avg6) / avg6) * 100) : null
  const [c1, c2] = P.types
  const SERIES = [
    { key: 'paid_payables', name: 'จ่ายแล้ว: หนี้ผู้รับจ้าง', color: c1 },
    { key: 'paid_guarantees', name: 'จ่ายแล้ว: คืนหลักประกันเงินสด', color: c2 },
    { key: 'overdue', name: 'เลยกำหนด ยังไม่จ่าย', color: '#dc2626' },
    { key: 'committed', name: 'ต้องจ่าย: แน่นอน', color: '#0891b2' },
    { key: 'expected', name: 'ต้องจ่าย: รออนุมัติ', color: '#7c3aed' },
    { key: 'projected', name: 'ต้องจ่าย: ประมาณการ', color: '#94a3b8' },
  ]
  // แยกตามด้านที่จ่าย: จ่ายจริง 12 เดือน (paid_breakdown) + ที่ต้องจ่ายจากรายการ (items) ชุดเดียวกับกราฟ
  const paidRows: any[] = d.paid_breakdown ?? []
  const futureMonths = new Set(months.filter(m => m.phase === 'future').map(m => m.month))
  const groupMap = new Map<string, any>()
  const groupOf = (k: string) => {
    if (!groupMap.has(k)) groupMap.set(k, { key: k, label: groupLabel(dim, k), paid12: 0, thisPaid: 0, thisDue: 0, nextMonth: 0, ahead: 0 })
    return groupMap.get(k)
  }
  for (const x of paidRows) { const g = groupOf(groupKey(dim, x)); g.paid12 += x.amount; if (x.month === cur) g.thisPaid += x.amount }
  for (const i of cashItems) {
    if (i.month == null) continue
    const g = groupOf(groupKey(dim, i))
    if (i.month === cur) g.thisDue += i.amount
    if (i.month === next?.month) g.nextMonth += i.amount
    if (futureMonths.has(i.month)) g.ahead += i.amount
  }
  const paidTotal = [...groupMap.values()].reduce((s, g) => s + g.paid12, 0)
  const groups = [...groupMap.values()]
    .map(g => ({ ...g, thisMonth: g.thisPaid + g.thisDue, avg: g.paid12 / 12, share: paidTotal ? (g.paid12 / paidTotal) * 100 : 0 }))
    .sort((a, b) => (b.paid12 + b.ahead) - (a.paid12 + a.ahead))
  const pickArea = (g: any) => setArea(area?.key === g.key && area?.dim === dim ? null : { dim, key: g.key, label: g.label })

  const accuracy: any[] = d.accuracy ?? []
  const accSched = accuracy.reduce((s, x) => s + x.scheduled, 0)
  const accOnTime = accuracy.reduce((s, x) => s + x.on_time, 0)

  return (
    <>
      <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
        <Text type="secondary">ข้อมูล ณ {fmtDate(d.today)} · นับเฉพาะเงินที่จ่ายออกจริง: ชำระหนี้ผู้รับจ้าง และคืนหลักประกันที่เป็นเงินสด</Text>
        <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>รีเฟรช</Button>
      </div>

      <Row gutter={[12, 12]} className="mb-3">
        <Col xs={12} lg={6}><StatCard title={`จ่ายแล้ว ${cur ? mFull(cur) : ''} (บาท)`} value={fmtMoney(now ? paidOf(now) : 0)} note={`ถึงวันที่ ${fmtDate(d.today)}`} /></Col>
        <Col xs={12} lg={6}><StatCard title="ต้องจ่ายอีกในเดือนนี้ (บาท)" value={fmtMoney(now ? planOf(now) : 0)} danger={(now?.overdue ?? 0) > 0}
          note={now?.overdue ? `รวมเลยกำหนดแล้ว ${fmtMoney(now.overdue)}` : 'ไม่มียอดเลยกำหนด'} /></Col>
        <Col xs={12} lg={6}><StatCard title={`เดือนหน้า ${next ? mFull(next.month) : ''} (บาท)`} value={fmtMoney(nextPlan)}
          note={vsAvg == null ? `แน่นอน ${short(next?.committed ?? 0)}` : `${vsAvg >= 0 ? 'สูงกว่า' : 'ต่ำกว่า'}เฉลี่ย 6 เดือน ${Math.abs(vsAvg)}% · แน่นอน ${short(next?.committed ?? 0)}`} /></Col>
        <Col xs={12} lg={6}><StatCard title="เฉลี่ยจ่ายต่อเดือน (บาท)" value={fmtMoney(avg6)} note="6 เดือนที่ผ่านมา ใช้เทียบกับยอดข้างหน้า" /></Col>
      </Row>
      {noDue.length > 0 && (
        <Alert className="mb-3" type="warning" showIcon title={`มี ${noDue.length} รายการ รวม ${baht(noDue.reduce((s, i) => s + i.amount, 0))} ที่ยังระบุเดือนจ่ายไม่ได้`}
          description="ใบแจ้งหนี้ที่ไม่ได้ระบุวันครบกำหนด หรือสัญญาที่ยังไม่ตั้งวันหมดประกัน — ไม่ได้รวมในกราฟ ให้การเงิน/พัสดุเติมวันที่เพื่อให้ประมาณการครบ" />
      )}

      <Card size="small" style={cardStyle} className="mb-3" title="เงินจ่ายออกรายเดือน" extra={<Text type="secondary" style={{ fontSize: 12 }}>คลิกแท่งเพื่อดูรายการของเดือนนั้น</Text>}>
        <Text type="secondary" style={{ fontSize: 12 }}>ซ้าย: จ่ายจริง 12 เดือนที่ผ่านมา · ขวา: ต้องจ่ายตามกำหนด 6 เดือนข้างหน้า แยกความแน่นอน · ยอดเลยกำหนดนับเข้าเดือนนี้</Text>
        <EChart theme={theme} height={340} onClick={p => setSel(months[p.dataIndex]?.month ?? null)} option={{
          backgroundColor: 'transparent',
          tooltip: {
            trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: P.surface, borderColor: P.grid, textStyle: { color: P.text },
            formatter: (ps: any[]) => {
              const m = months[ps[0].dataIndex]
              const rows = ps.filter(p => p.value > 0).map(p => `${p.marker}${escHtml(p.seriesName)} <b>${fmtMoney(p.value)}</b>`)
              return `<b>${escHtml(mFull(m.month))}</b><br/>${rows.join('<br/>') || 'ไม่มียอด'}<br/>รวม <b>${fmtMoney(paidOf(m) + planOf(m))}</b> บาท`
                + (m.bank_guarantees_returned ? `<br/><span style="opacity:.7">คืนหนังสือค้ำประกันธนาคาร ${m.bank_guarantees_returned} ฉบับ (ไม่ใช่เงินสด)</span>` : '')
            },
          },
          legend: { bottom: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: P.muted } },
          grid: { left: 8, right: 16, top: 28, bottom: 56, containLabel: true },
          xAxis: {
            type: 'category', data: months.map(m => m.month), axisTick: { show: false },
            axisLabel: { fontSize: 10, interval: 0, rotate: 45, color: P.muted, formatter: (v: string) => v === cur ? `${mShort(v)} (นี้)` : mShort(v) },
          },
          yAxis: { type: 'value', axisLabel: { fontSize: 11, color: P.muted, formatter: short }, splitLine: { lineStyle: { color: P.grid } } },
          series: [
            ...SERIES.map((s, i) => ({
              name: s.name, type: 'bar', stack: 'cash', barMaxWidth: 26,
              itemStyle: { color: s.color, borderColor: P.surface, borderWidth: 1, ...(s.key === 'projected' ? { decal: { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [3, 3], rotation: Math.PI / 4, color: 'rgba(255,255,255,0.45)' } } : {}) },
              data: months.map(m => ({ value: m[s.key], itemStyle: m.month === selected ? { borderColor: P.text, borderWidth: 1.5 } : undefined })),
              ...(i === SERIES.length - 1 ? {
                label: { show: true, position: 'top', fontSize: 10, color: P.muted, formatter: (p: any) => { const t = paidOf(months[p.dataIndex]) + planOf(months[p.dataIndex]); return t > 0 ? short(t) : '' } },
                markLine: avg6 > 0 ? { symbol: 'none', silent: true, lineStyle: { type: 'dashed', color: P.muted }, label: { formatter: `เฉลี่ย ${short(avg6)}`, fontSize: 10, color: P.muted, position: 'insideEndTop' }, data: [{ yAxis: avg6 }] } : undefined,
              } : {}),
            })),
          ],
        }} />
      </Card>

      <Card size="small" style={cardStyle} className="mb-3" title="จ่ายเกี่ยวกับด้านไหน"
        extra={<Segmented size="small" value={dim} onChange={v => { setDim(v as Dim); setArea(null) }} options={DIMS} />}>
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
          จ่ายจริง 12 เดือนล่าสุด เทียบกับที่ต้องจ่าย 6 เดือนข้างหน้า (เงินสดเท่านั้น) · คลิกแถวเพื่อกรองรายการที่ต้องจ่ายด้านล่าง
        </Text>
        {groups.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีข้อมูล" /> : (
          <Row gutter={[12, 12]}>
            <Col xs={24} xxl={9}>
              <EChart theme={theme} height={Math.max(220, groups.length * 44 + 60)} onClick={p => pickArea(groups[p.dataIndex])} option={{
                backgroundColor: 'transparent',
                tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: P.surface, borderColor: P.grid, textStyle: { color: P.text },
                  formatter: (ps: any[]) => `<b>${escHtml(groups[ps[0].dataIndex].label)}</b><br/>${ps.map(p => `${p.marker}${escHtml(p.seriesName)} <b>${fmtMoney(p.value)}</b>`).join('<br/>')}` },
                legend: { bottom: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: P.muted } },
                grid: { left: 8, right: 48, top: 8, bottom: 32, containLabel: true },
                xAxis: { type: 'value', axisLabel: { fontSize: 10, color: P.muted, formatter: short }, splitLine: { lineStyle: { color: P.grid } } },
                yAxis: { type: 'category', inverse: true, data: groups.map(g => g.label.length > 22 ? `${g.label.slice(0, 21)}…` : g.label), axisTick: { show: false },
                  axisLabel: { fontSize: 11, color: (_: string, i: number) => groups[i]?.key === '' && dim === 'category' ? '#d97706' : P.text } },
                series: [
                  { name: 'จ่ายจริง 12 เดือน', type: 'bar', barMaxWidth: 14, barGap: '20%', itemStyle: { color: c1, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', fontSize: 10, color: P.muted, formatter: (p: any) => p.value ? short(p.value) : '' }, data: groups.map(g => g.paid12) },
                  { name: 'ต้องจ่าย 6 เดือนข้างหน้า', type: 'bar', barMaxWidth: 14, itemStyle: { color: '#0891b2', borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', fontSize: 10, color: P.muted, formatter: (p: any) => p.value ? short(p.value) : '' }, data: groups.map(g => g.ahead) },
                ],
              }} />
            </Col>
            <Col xs={24} xxl={15}>
              <Table size="small" rowKey="key" dataSource={groups} pagination={false} scroll={{ x: 'max-content' }}
                onRow={g => ({ onClick: () => pickArea(g), style: { cursor: 'pointer', background: area?.key === g.key && area?.dim === dim ? 'var(--ant-color-primary-bg)' : undefined } })}
                columns={[
                  { title: DIMS.find(x => x.value === dim)?.label, dataIndex: 'label', render: (v: string, g: any) => g.key === '' && dim === 'category' ? <Tooltip title="ให้พัสดุ/การเงินเลือกหมวดในสัญญาหรือเจ้าหนี้"><Tag color="warning">{v}</Tag></Tooltip> : v },
                  { title: 'จ่ายจริง 12 เดือน', dataIndex: 'paid12', align: 'right', sorter: (a, b) => a.paid12 - b.paid12, render: (v: number) => short(v) },
                  { title: 'สัดส่วน', dataIndex: 'share', align: 'right', render: (v: number) => `${v.toFixed(1)}%` },
                  { title: 'เฉลี่ย/เดือน', dataIndex: 'paid12', key: 'avg', align: 'right', render: (v: number) => short(v / 12) },
                  { title: 'เดือนนี้', dataIndex: 'thisMonth', align: 'right', render: (v: number, g: any) => <Tooltip title={`จ่ายแล้ว ${fmtMoney(g.thisPaid)} · ต้องจ่ายอีก ${fmtMoney(g.thisDue)}`}>{short(v)}</Tooltip> },
                  { title: 'เดือนหน้า', dataIndex: 'nextMonth', align: 'right', sorter: (a, b) => a.nextMonth - b.nextMonth, render: (v: number, g: any) => <>{short(v)}{g.avg > 0 && v > g.avg * 1.3 ? <Tooltip title="สูงกว่าค่าเฉลี่ยรายเดือนของด้านนี้เกิน 30%"><Tag color="warning" style={{ marginLeft: 4, marginRight: 0 }}>สูง</Tag></Tooltip> : null}</> },
                  { title: '6 เดือนหน้า', dataIndex: 'ahead', align: 'right', sorter: (a, b) => a.ahead - b.ahead, render: (v: number) => short(v) },
                ]}
                summary={() => (
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><Text strong>รวม</Text></Table.Summary.Cell>
                    <Table.Summary.Cell index={1} align="right"><Text strong>{short(groups.reduce((s, g) => s + g.paid12, 0))}</Text></Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">100%</Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">{short(groups.reduce((s, g) => s + g.paid12, 0) / 12)}</Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">{short(groups.reduce((s, g) => s + g.thisMonth, 0))}</Table.Summary.Cell>
                    <Table.Summary.Cell index={5} align="right">{short(groups.reduce((s, g) => s + g.nextMonth, 0))}</Table.Summary.Cell>
                    <Table.Summary.Cell index={6} align="right">{short(groups.reduce((s, g) => s + g.ahead, 0))}</Table.Summary.Cell>
                  </Table.Summary.Row>
                )} />
              <div className="flex justify-end mt-2">
                <Button size="small" icon={<DownloadOutlined />} onClick={() => downloadCsv(`เงินจ่ายออกแยก${DIMS.find(x => x.value === dim)?.label}-${dayjs().format('YYYYMMDD')}.csv`,
                  [DIMS.find(x => x.value === dim)!.label, 'จ่ายจริง 12 เดือน', 'สัดส่วน %', 'เฉลี่ยต่อเดือน', 'เดือนนี้ จ่ายแล้ว', 'เดือนนี้ ต้องจ่ายอีก', 'เดือนหน้า', '6 เดือนข้างหน้า'],
                  groups.map(g => [g.label, g.paid12, g.share.toFixed(1), Math.round(g.avg), g.thisPaid, g.thisDue, g.nextMonth, g.ahead]))}>ส่งออก CSV</Button>
              </div>
            </Col>
          </Row>
        )}
      </Card>

      <Row gutter={[12, 12]} className="mb-3">
        <Col xs={24} xl={16}>
          <Card size="small" style={{ ...cardStyle, height: '100%' }}
            title={<>{selected ? `รายการที่ต้องจ่าย ${mFull(selected)}` : 'รายการที่ต้องจ่าย'}{area && <Tag closable onClose={() => setArea(null)} color="processing" style={{ marginLeft: 8 }}>{area.label}</Tag>}</>}
            extra={<Button size="small" icon={<DownloadOutlined />} disabled={!shownItems.length} onClick={() => downloadCsv(`ต้องจ่าย-${selected}.csv`,
              ['ประเภท', 'หมวดค่าใช้จ่าย', 'หน่วยงาน', 'ผู้รับเงิน', 'รายการ', 'อ้างอิง', 'กำหนดจ่าย', 'จำนวนเงิน', 'ความแน่นอน', 'เลยกำหนด'],
              shownItems.map(i => [i.kind === 'payable' ? 'หนี้ผู้รับจ้าง' : 'คืนหลักประกันเงินสด', catLabel(i.category), i.major_name, i.vendor_name, i.title, i.ref, i.due_date, i.amount, CERTAINTY[i.certainty]?.label, i.overdue ? 'ใช่' : '']))}>ส่งออก CSV</Button>}>
            {selM && selM.phase !== 'past' ? (
              <>
                <div className="mb-2" style={{ overflowX: 'auto' }}>
                  <Segmented size="small" value={cert} onChange={v => setCert(v as string)} options={[
                    { value: 'all', label: `ทั้งหมด ${short(sumBy(() => true))}` },
                    ...(sumBy(i => i.overdue) ? [{ value: 'overdue', label: `เลยกำหนด ${short(sumBy(i => i.overdue))}` }] : []),
                    { value: 'committed', label: `แน่นอน ${short(sumBy(i => !i.overdue && i.certainty === 'committed'))}` },
                    { value: 'expected', label: `รออนุมัติ ${short(sumBy(i => !i.overdue && i.certainty === 'expected'))}` },
                    { value: 'projected', label: `ประมาณการ ${short(sumBy(i => !i.overdue && i.certainty === 'projected'))}` },
                  ]} />
                </div>
                <Table size="small" rowKey={r => `${r.kind}-${r.id}`} dataSource={shownItems} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 'max-content' }}
                  locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ไม่มีรายการ" /> }}
                  columns={[
                    { title: 'ผู้รับเงิน / รายการ', dataIndex: 'vendor_name', render: (v: string, r: any) => <><div>{v}</div><Text type="secondary" style={{ fontSize: 12 }}>{r.title}{r.ref ? ` · ${r.ref}` : ''}</Text></> },
                    { title: 'จำนวนเงิน', dataIndex: 'amount', width: 130, align: 'right', sorter: (a, b) => a.amount - b.amount, render: fmtMoney },
                    { title: 'กำหนดจ่าย', dataIndex: 'due_date', width: 150, render: (v: string, r: any) => r.overdue ? <Tag color="error">เลยกำหนด {fmtDate(v)}</Tag> : fmtDate(v) },
                    { title: 'หมวด', dataIndex: 'category', width: 170, render: (v: string | null) => v ? catLabel(v) : <Tag color="warning">{NO_CATEGORY}</Tag> },
                    { title: 'ความแน่นอน', dataIndex: 'certainty', width: 110, render: (v: string) => <Tooltip title={CERTAINTY[v]?.tip}><Tag color={CERTAINTY[v]?.color}>{CERTAINTY[v]?.label}</Tag></Tooltip> },
                    { title: 'ประเภท', dataIndex: 'kind', width: 140, render: (v: string) => v === 'payable' ? 'หนี้ผู้รับจ้าง' : 'คืนหลักประกันเงินสด' },
                  ]}
                  summary={rows => rows.length ? (
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0}><Text strong>รวม {rows.length} รายการ</Text></Table.Summary.Cell>
                      <Table.Summary.Cell index={1} align="right"><Text strong>{fmtMoney(rows.reduce((s, r: any) => s + r.amount, 0))}</Text></Table.Summary.Cell>
                      <Table.Summary.Cell index={2} colSpan={4} />
                    </Table.Summary.Row>
                  ) : null} />
              </>
            ) : selM ? (
              <Space orientation="vertical">
                <Text>จ่ายจริงเดือนนี้ <Text strong>{baht(paidOf(selM))}</Text></Text>
                <Text type="secondary">หนี้ผู้รับจ้าง {baht(selM.paid_payables)} · คืนหลักประกันเงินสด {baht(selM.paid_guarantees)}{selM.bank_guarantees_returned ? ` · คืนหนังสือค้ำประกันธนาคาร ${selM.bank_guarantees_returned} ฉบับ (ไม่ใช่เงินสด)` : ''}</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>รายละเอียดใบสำคัญจ่ายดูได้ที่หน้าผู้รับจ้างและเจ้าหนี้</Text>
              </Space>
            ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />}
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <Card size="small" style={{ ...cardStyle, height: '100%' }} title={selected ? `ผู้รับเงินรายใหญ่ ${mShort(selected)}` : 'ผู้รับเงินรายใหญ่'}>
            {byVendor.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ไม่มียอดที่ต้องจ่าย" style={{ padding: '32px 0' }} /> : (
              <EChart theme={theme} height={Math.max(200, byVendor.length * 30 + 30)} option={{
                backgroundColor: 'transparent',
                tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: P.surface, borderColor: P.grid, textStyle: { color: P.text }, formatter: (p: any[]) => `${escHtml(byVendor[p[0].dataIndex].name)}<br/><b>${fmtMoney(p[0].value)}</b> บาท` },
                grid: { left: 8, right: 56, top: 8, bottom: 8, containLabel: true },
                xAxis: { type: 'value', axisLabel: { fontSize: 10, color: P.muted, formatter: short }, splitLine: { lineStyle: { color: P.grid } } },
                yAxis: { type: 'category', inverse: true, data: byVendor.map(v => v.name.length > 20 ? `${v.name.slice(0, 19)}…` : v.name), axisLabel: { fontSize: 11 }, axisTick: { show: false } },
                series: [{ type: 'bar', barMaxWidth: 16, itemStyle: { color: c1, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', fontSize: 10, formatter: (p: any) => short(p.value) }, data: byVendor.map(v => v.amount) }],
              }} />
            )}
          </Card>
        </Col>
      </Row>

      <Card size="small" style={cardStyle} title="ความแม่นยำ: จ่ายตรงตามกำหนดหรือไม่ (6 เดือนที่ผ่านมา)">
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
          เทียบยอดหนี้ที่ครบกำหนดในแต่ละเดือนกับที่จ่ายจริง — ยิ่งตรงกำหนดมาก ประมาณการ “แน่นอน” ในกราฟยิ่งเชื่อถือได้
          {accSched > 0 && <> · รวม 6 เดือน จ่ายทันกำหนด <Text strong>{Math.round((accOnTime / accSched) * 100)}%</Text> ของยอด</>}
        </Text>
        <Table size="small" rowKey="month" dataSource={accuracy} pagination={false} scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีหนี้ที่ครบกำหนดใน 6 เดือนที่ผ่านมา" /> }}
          columns={[
            { title: 'เดือนครบกำหนด', dataIndex: 'month', render: mFull },
            { title: 'จำนวนใบ', dataIndex: 'n', align: 'right' },
            { title: 'ยอดตามกำหนด', dataIndex: 'scheduled', align: 'right', render: fmtMoney },
            { title: 'จ่ายทันวันครบกำหนด', dataIndex: 'on_time', align: 'right', render: (v: number, r: any) => { const p = Math.round((v / r.scheduled) * 100); return <>{fmtMoney(v)} <Tag color={p >= 90 ? 'success' : p >= 70 ? 'warning' : 'error'}>{p}%</Tag></> } },
            { title: 'จ่ายภายในสิ้นเดือน', dataIndex: 'by_month_end', align: 'right', render: (v: number, r: any) => `${fmtMoney(v)} (${Math.round((v / r.scheduled) * 100)}%)` },
            { title: 'ยังค้าง/จ่ายเดือนถัดไป', align: 'right', render: (_: unknown, r: any) => { const x = r.scheduled - r.by_month_end; return x > 0 ? <Text type="danger">{fmtMoney(x)}</Text> : '—' } },
          ]} />
        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
          <InfoCircleOutlined /> ความแน่นอน: {Object.values(CERTAINTY).map(c => `${c.label} = ${c.tip}`).join(' · ')}
          {d.non_cash_held > 0 && ` · หนังสือค้ำประกันธนาคารที่ถือไว้ ${d.non_cash_held} ฉบับไม่นับเป็นเงินจ่ายออก`}
        </Text>
      </Card>
    </>
  )
}
