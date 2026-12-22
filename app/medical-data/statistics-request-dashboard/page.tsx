'use client'
// แดชบอร์ดคำขอข้อมูล: หน่วยงานไหนขอ ขอไปทำอะไร บ่อยแค่ไหน และภาระงานของผู้จัดทำ
// ส่วนที่มีชื่อบุคคลมาเฉพาะเมื่อ backend ส่ง detail (หัวหน้ากลุ่มงาน / เจ้าพนักงานเวชสถิติ)
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, App, Button, Select, Skeleton, Table } from 'antd'
import { FileExcelOutlined, PieChartOutlined, ReloadOutlined } from '@ant-design/icons'
import EChart from '@/app/components/EChart'
import type { ToneName } from '@/app/components/repairTone'
import { useThemeMode } from '@/app/components/ThemeProvider'
import s from '../med.module.css'
import { Bars, MedShell, MedTheme, StatusPill, Tile } from '../statUI'
import { STATUS, api, fmtDate, type StatStatus } from '../statShared'

interface NV { name: string; value: number }
interface Staff { id: number; name: string; open: number; oldest_days: number | null; delivered: number; avg_days: number | null }
interface Need { id: number; request_no: string; created_at: string; department: string; purpose: string; purpose_detail: string | null; data_detail: string | null; status: StatStatus }
interface Dash {
  fiscal_year: number; current_fiscal_year: number; years: number[]
  options: { departments: string[]; purposes: string[] }
  totals: Record<StatStatus | 'total' | 'previous' | 'departments' | 'requesters', number>
  turnaround: { review_days: number | null; work_days: number | null; total_days: number | null }
  monthly: { ym: string; received: number | null; delivered: number | null }[]
  purposes: NV[]; urgencies: NV[]; formats: NV[]
  departments: (NV & { by_purpose: number[] })[]
  detail: { staff: Staff[]; requesters: (NV & { department: string })[]; needs: Need[] } | null
}
const URGENCY: Record<string, ToneName> = { 'ปกติ': 'slate', 'ปานกลาง': 'blue', 'เร่งด่วน': 'orange', 'ด่วนที่สุด': 'red' }
const MONTHS = ['ต.ค.', 'พ.ย.', 'ธ.ค.', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.']
const dayText = (v: number | null) => (v == null ? '-' : `${v.toLocaleString('th-TH')} วัน`)

async function exportExcel(d: Dash, note: string) {
  const X = await import('xlsx')
  const wb = X.utils.book_new()
  const add = (name: string, rows: (string | number | null)[][]) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), name)
  add('สรุป', [
    [`สรุปคำขอข้อมูลทางการแพทย์ ปีงบประมาณ ${d.fiscal_year}`], [note], [],
    ['คำขอทั้งหมด', d.totals.total], ...(Object.keys(STATUS) as StatStatus[]).map(k => [STATUS[k].label, d.totals[k]]), ['ช่วงเดียวกันปีก่อน', d.totals.previous], [],
    ['วันเฉลี่ยรอพิจารณา', d.turnaround.review_days], ['วันเฉลี่ยจัดทำ', d.turnaround.work_days], ['วันเฉลี่ยตั้งแต่ยื่นถึงส่งมอบ', d.turnaround.total_days],
  ])
  add('รายเดือน', [['เดือน', 'รับคำขอ', 'ส่งมอบ'], ...d.monthly.map((m, i) => [MONTHS[i], m.received, m.delivered])])
  add('หน่วยงาน x จุดประสงค์', [['หน่วยงาน', 'รวม', ...d.purposes.map(p => p.name)], ...d.departments.map(x => [x.name, x.value, ...x.by_purpose])])
  if (d.detail) {
    add('ภาระงานผู้จัดทำ', [['ผู้จัดทำ', 'งานค้าง', 'ค้างนานสุด (วัน)', 'ส่งมอบแล้ว', 'วันเฉลี่ยต่องาน'], ...d.detail.staff.map(x => [x.name, x.open, x.oldest_days, x.delivered, x.avg_days])])
    add('ขอไปทำอะไร', [['เลขที่', 'วันที่ยื่น', 'หน่วยงาน', 'จุดประสงค์', 'รายละเอียดจุดประสงค์', 'ข้อมูลที่ขอ', 'สถานะ'], ...d.detail.needs.map(x => [x.request_no, fmtDate(x.created_at), x.department, x.purpose, x.purpose_detail, x.data_detail, STATUS[x.status].label])])
  }
  X.writeFile(wb, `คำขอข้อมูลทางการแพทย์-${d.fiscal_year}.xlsx`)
}

function Page() {
  const { message } = App.useApp()
  const dark = useThemeMode().mode === 'dark'
  const [fy, setFy] = useState<number | null>(null)
  const [department, setDepartment] = useState('')
  const [purpose, setPurpose] = useState('')
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<{ key: string; data: Dash } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const key = `${fy ?? ''}|${department}|${purpose}|${tick}`
  useEffect(() => {
    let alive = true
    const q = new URLSearchParams()
    const [y, dep, pur] = key.split('|')
    if (y) q.set('fy', y)
    if (dep) q.set('department', dep)
    if (pur) q.set('purpose', pur)
    api<Dash>(`/dashboard${q.size ? `?${q}` : ''}`).then(x => { if (alive) { setState({ key, data: x }); setError(null) } }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [key])
  const d = state?.data   // ระหว่างโหลดตัวกรองใหม่ยังแสดงชุดเดิม
  const loading = !error && state?.key !== key
  const toggle = (now: string, name: string, setter: (v: string) => void) => setter(now === name ? '' : name)

  const trend = useMemo(() => {
    if (!d) return null
    const ink = dark ? '#f1f5f9' : '#0f172a', grid = dark ? '#475569' : '#cbd5e1'
    const label = { color: ink, fontSize: 14 }
    return {
      backgroundColor: 'transparent', textStyle: { fontFamily: "'Leelawadee UI', Tahoma, sans-serif" },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: unknown) => (v == null ? '-' : `${v} คำขอ`), backgroundColor: dark ? '#0f172a' : '#ffffff', borderColor: grid, textStyle: label },
      legend: { top: 0, left: 0, textStyle: label }, grid: { left: 4, right: 8, top: 42, bottom: 4, containLabel: true },
      xAxis: { type: 'category', data: MONTHS, axisLabel: label, axisLine: { lineStyle: { color: ink } }, axisTick: { show: false } },
      yAxis: { type: 'value', minInterval: 1, axisLabel: label, splitLine: { lineStyle: { color: grid } } },
      series: [
        { name: 'รับคำขอ', type: 'bar', barMaxWidth: 24, itemStyle: { color: dark ? '#2dd4bf' : '#00695c', borderRadius: [4, 4, 0, 0] }, data: d.monthly.map(m => m.received) },
        { name: 'ส่งมอบ', type: 'bar', barMaxWidth: 24, itemStyle: { color: dark ? '#fdba74' : '#c2410c', borderRadius: [4, 4, 0, 0] }, data: d.monthly.map(m => m.delivered) },
      ],
    }
  }, [d, dark])

  const t = d?.totals
  const diff = t ? t.total - t.previous : 0
  const maxCell = Math.max(1, ...(d?.departments ?? []).flatMap(x => x.by_purpose))
  const filtered = [department, purpose].filter(Boolean).join(' · ')

  return (
    <MedShell
      title="แดชบอร์ดคำขอข้อมูล" icon={<PieChartOutlined />} lead="หน่วยงานไหนขอข้อมูล ขอไปทำอะไร บ่อยแค่ไหน และภาระงานของผู้จัดทำ"
      side={<Button size="large" className={s.cta} icon={<FileExcelOutlined />} disabled={!t?.total || loading} onClick={() => { if (d) exportExcel(d, filtered ? `กรอง: ${filtered}` : 'ทุกหน่วยงาน ทุกจุดประสงค์').catch(() => message.error('ส่งออกไม่สำเร็จ กรุณาลองใหม่')) }}>ส่งออก Excel</Button>}
    >
      <div className={s.toolbar}>
        <Select size="large" style={{ minWidth: 180 }} aria-label="ปีงบประมาณ" placeholder="ปีงบประมาณ" value={fy ?? d?.fiscal_year} onChange={v => { setFy(v); setDepartment(''); setPurpose('') }} options={(d?.years ?? []).map(y => ({ value: y, label: `ปีงบประมาณ ${y}` }))} />
        <Select size="large" style={{ minWidth: 240, flex: '0 1 320px' }} aria-label="หน่วยงาน" allowClear showSearch placeholder="ทุกหน่วยงาน" value={department || undefined} onChange={v => setDepartment(v ?? '')} options={(d?.options.departments ?? []).map(value => ({ value, label: value }))} />
        <Select size="large" style={{ minWidth: 220 }} aria-label="จุดประสงค์" allowClear placeholder="ทุกจุดประสงค์" value={purpose || undefined} onChange={v => setPurpose(v ?? '')} options={(d?.options.purposes ?? []).map(value => ({ value, label: value }))} />
        <Button size="large" icon={<ReloadOutlined />} loading={loading} onClick={() => { setError(null); setTick(x => x + 1) }}>โหลดใหม่</Button>
      </div>
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 14 }} />}
      {!d || !t ? !error && <Skeleton active paragraph={{ rows: 12 }} /> : (
        <div aria-busy={loading}>
          <div className={s.tiles}>
            <Tile tone="teal" value={t.total} label="คำขอทั้งหมด" sub={t.previous ? `${diff >= 0 ? 'เพิ่มขึ้น' : 'ลดลง'} ${Math.abs(diff)} จากช่วงเดียวกันปีก่อน` : 'ปีก่อนยังไม่มีข้อมูล'} />
            <Tile tone="cyan" value={t.departments} label="หน่วยงานที่ขอ" sub={`ผู้ขอ ${t.requesters} คน`} />
            <Tile tone="amber" value={t.pending} label="รอตรวจสอบ" sub={`ใช้เวลาพิจารณาเฉลี่ย ${dayText(d.turnaround.review_days)}`} />
            <Tile tone="blue" value={t.processing} label="กำลังจัดทำ" sub={`ใช้เวลาจัดทำเฉลี่ย ${dayText(d.turnaround.work_days)}`} />
            <Tile tone="green" value={t.delivered} label="ส่งมอบแล้ว" sub={`ยื่นถึงส่งมอบเฉลี่ย ${dayText(d.turnaround.total_days)}`} />
            <Tile tone="red" value={t.rejected} label="ไม่อนุมัติ" sub={t.cancelled ? `ผู้ขอยกเลิกอีก ${t.cancelled} (ไม่นับรวม)` : undefined} />
          </div>

          {t.total === 0 ? <div className={s.panel}><p className={s.empty} style={{ textAlign: 'center', margin: 0 }}>ไม่มีคำขอ{filtered ? `ของ ${filtered} ` : ''}ในปีงบประมาณ {d.fiscal_year}</p></div> : (
            <>
              <div className={s.grid2}>
                <section className={s.panel}>
                  <div className={s.panelHead}><h2>ขอข้อมูลไปทำอะไร</h2><span className={s.sub}>กดเพื่อกรอง</span></div>
                  <Bars items={d.purposes} total={t.total} picked={purpose} onPick={n => toggle(purpose, n, setPurpose)} />
                </section>
                <section className={s.panel}>
                  <div className={s.panelHead}><h2>หน่วยงานที่ขอบ่อยที่สุด</h2><span className={s.sub}>กดเพื่อกรอง</span></div>
                  <Bars items={d.departments.slice(0, 10)} total={t.total} picked={department} onPick={n => toggle(department, n, setDepartment)} />
                </section>
              </div>

              <section className={s.panel}>
                <div className={s.panelHead}><h2>ความถี่ของคำขอรายเดือน</h2></div>
                {trend && <EChart option={trend} height={300} theme={dark ? 'dark' : 'light'} />}
              </section>

              <section className={s.panel}>
                <div className={s.panelHead}><h2>หน่วยงานไหนขอไปทำอะไร</h2><span className={s.sub}>ช่องยิ่งสีเด่น ยิ่งขอบ่อย</span></div>
                <div className={s.matrixWrap}>
                  <table className={s.matrix}>
                    <thead><tr><th scope="col">หน่วยงาน</th>{d.purposes.map(p => <th key={p.name} scope="col">{p.name}</th>)}<th scope="col">รวม</th></tr></thead>
                    <tbody>
                      {d.departments.slice(0, 20).map(x => (
                        <tr key={x.name}>
                          <th scope="row">{x.name}</th>
                          {x.by_purpose.map((v, i) => { const lv = v ? Math.ceil((v / maxCell) * 4) : 0; return <td key={d.purposes[i].name} data-lv={lv}>{v || '-'}</td> })}
                          <td><b>{x.value}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {d.departments.length > 20 && <p className={s.note} style={{ margin: '10px 0 0' }}>แสดง 20 หน่วยงานแรกจาก {d.departments.length} ดูครบได้ในไฟล์ Excel</p>}
              </section>

              <div className={s.grid2}>
                <section className={s.panel}><div className={s.panelHead}><h2>ความเร่งด่วน</h2></div><Bars items={d.urgencies.map(x => ({ ...x, tone: URGENCY[x.name] ?? 'slate' }))} total={t.total} /></section>
                <section className={s.panel}><div className={s.panelHead}><h2>รูปแบบไฟล์ที่ต้องการ</h2></div><Bars items={d.formats} total={t.total} /></section>
              </div>
            </>
          )}

          {d.detail && (
            <>
              <section className={s.panel}>
                <div className={s.panelHead}><h2>ภาระงานผู้จัดทำ</h2><span className={s.sub}>งานค้างนับถึงตอนนี้ทุกปี ส่งมอบนับในปีงบประมาณ {d.fiscal_year}</span></div>
                <Table<Staff>
                  className={s.table} rowKey="id" pagination={false} scroll={{ x: 700 }} dataSource={d.detail.staff}
                  locale={{ emptyText: <p className={s.empty}>ยังไม่มีเจ้าพนักงานเวชสถิติในระบบ</p> }}
                  columns={[
                    { title: 'ผู้จัดทำ', dataIndex: 'name', render: v => <span className={s.strong}>{v}</span> },
                    { title: 'งานค้าง', dataIndex: 'open', width: 110, align: 'right', render: v => <b>{v}</b> },
                    { title: 'ค้างนานสุด', dataIndex: 'oldest_days', width: 140, align: 'right', render: dayText },
                    { title: 'ส่งมอบแล้ว', dataIndex: 'delivered', width: 130, align: 'right' },
                    { title: 'เฉลี่ยต่องาน', dataIndex: 'avg_days', width: 140, align: 'right', render: dayText },
                  ]}
                />
              </section>
              {t.total > 0 && (
                <>
                  <section className={s.panel}><div className={s.panelHead}><h2>ผู้ที่ขอข้อมูลบ่อย</h2></div><Bars items={d.detail.requesters.map(x => ({ name: `${x.name} (${x.department})`, value: x.value }))} unit=" ครั้ง" /></section>
                  <section className={s.panel}>
                    <div className={s.panelHead}><h2>รายละเอียดว่าขอไปทำอะไร</h2><span className={s.sub}>{d.detail.needs.length >= 100 ? '100 คำขอล่าสุด' : `${d.detail.needs.length} คำขอ`}</span></div>
                    <Table<Need>
                      className={s.table} rowKey="id" scroll={{ x: 960 }} dataSource={d.detail.needs} pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
                      columns={[
                        { title: 'เลขที่ / วันที่ยื่น', dataIndex: 'request_no', width: 175, render: (v, r) => <><div className={s.no}>{v}</div><div className={s.sub}>{fmtDate(r.created_at)}</div></> },
                        { title: 'หน่วยงาน', dataIndex: 'department', width: 200 },
                        { title: 'นำไปใช้', key: 'use', render: (_, r) => <><div className={s.strong}>{r.purpose}</div><div className={s.sub}>{r.purpose_detail}</div></> },
                        { title: 'ข้อมูลที่ขอ', dataIndex: 'data_detail', render: v => <div className={s.clamp}>{v}</div> },
                        { title: 'สถานะ', dataIndex: 'status', width: 140, render: v => <StatusPill status={v} /> },
                      ]}
                    />
                  </section>
                </>
              )}
            </>
          )}
        </div>
      )}
    </MedShell>
  )
}

export default function StatisticsRequestDashboardPage() {
  return <MedTheme><Page /></MedTheme>
}
