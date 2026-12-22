'use client'
// เวชสถิติโรงพยาบาลจาก HIS ตามปีงบประมาณ (ยอดรวม ไม่มีข้อมูลรายบุคคล) — นิยามอยู่ที่ medicalHospitalStatController
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Select, Skeleton, Switch, Table } from 'antd'
import { BarChartOutlined, ReloadOutlined } from '@ant-design/icons'
import EChart from '@/app/components/EChart'
import { useThemeMode } from '@/app/components/ThemeProvider'
import s from '../med.module.css'
import { Bars, MedShell, MedTheme, Tile } from '../statUI'
import { api, fmtDateTime } from '../statShared'

type Metric = 'opd' | 'ipd' | 'surgery' | 'refer_out' | 'refer_in'
interface Dx { code: string; name: string; count: number }
interface Hospital {
  fiscal_year: number; current_fiscal_year: number; complete: boolean; as_of: string
  totals: Record<Metric, number> & { beds: number; bed_days: number; occupancy: number | null }
  monthly: Record<Metric, { current: (number | null)[]; previous: number[] }>
  yearly: ({ year: number } & Record<Metric, number>)[]
  specialties: { name: string; value: number }[]
  payers: { name: string; value: number }[]
  diseases: Record<'opd' | 'opd_all' | 'ipd' | 'ipd_all', Dx[]>
}
const METRIC: Record<Metric, { label: string; unit: string }> = {
  opd: { label: 'ผู้ป่วยนอก', unit: 'ครั้ง' }, ipd: { label: 'ผู้ป่วยใน', unit: 'ราย' }, surgery: { label: 'ผ่าตัด', unit: 'ครั้ง' },
  refer_out: { label: 'ส่งต่อออก', unit: 'ราย' }, refer_in: { label: 'รับส่งต่อ', unit: 'ราย' },
}
const KEYS = Object.keys(METRIC) as Metric[]
const MONTHS = ['ต.ค.', 'พ.ย.', 'ธ.ค.', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.']
const n = (v: number | null | undefined) => (v == null ? '-' : v.toLocaleString('th-TH'))
const TABS = [{ v: 'opd', l: 'ผู้ป่วยนอก' }, { v: 'ipd', l: 'ผู้ป่วยใน' }] as const

const Toggle = <T extends string>({ value, options, onChange, label }: { value: T; options: readonly { v: T; l: string }[]; onChange: (v: T) => void; label: string }) => (
  <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
    {options.map(o => <button key={o.v} type="button" className={`${s.tab} ${value === o.v ? s.tabOn : ''}`} style={{ minHeight: 38, padding: '0 14px' }} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.l}</button>)}
  </div>
)

function Page() {
  const dark = useThemeMode().mode === 'dark'
  const [fy, setFy] = useState<number | null>(null)
  const [data, setData] = useState<Hospital | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const [metric, setMetric] = useState<Metric>('opd')
  const [dept, setDept] = useState<'opd' | 'ipd'>('opd')
  const [withZ, setWithZ] = useState(false)

  useEffect(() => {
    let alive = true
    api<Hospital>(`/hospital${fy ? `?fy=${fy}` : ''}`).then(x => { if (alive) { setData(x); setError(null) } }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [fy, tries])

  const loading = !error && (!data || (fy !== null && data.fiscal_year !== fy))
  const d = loading ? null : data
  const cur = data?.current_fiscal_year

  const trend = useMemo(() => {
    if (!d) return null
    const ink = dark ? '#f1f5f9' : '#0f172a', grid = dark ? '#475569' : '#cbd5e1'
    const now = dark ? '#2dd4bf' : '#00695c', prev = dark ? '#fdba74' : '#c2410c'
    const axis = { axisLabel: { color: ink, fontSize: 13 }, axisLine: { lineStyle: { color: ink } }, axisTick: { show: false } }
    return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: "'Leelawadee UI', Tahoma, sans-serif" },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: unknown) => (v == null ? '-' : `${Number(v).toLocaleString('th-TH')} ${METRIC[metric].unit}`), backgroundColor: dark ? '#0f172a' : '#ffffff', borderColor: grid, textStyle: { color: ink, fontSize: 14 } },
      legend: { top: 0, left: 0, textStyle: { color: ink, fontSize: 14 }, itemWidth: 22 },
      grid: { left: 4, right: 12, top: 44, bottom: 4, containLabel: true },
      xAxis: { type: 'category', data: MONTHS, ...axis },
      yAxis: { type: 'value', ...axis, axisLine: { show: false }, axisLabel: { color: ink, fontSize: 13, formatter: (v: number) => v.toLocaleString('th-TH') }, splitLine: { lineStyle: { color: grid } } },
      series: [
        { name: `ปีงบ ${d.fiscal_year}`, type: 'bar', barMaxWidth: 34, itemStyle: { color: now, borderRadius: [4, 4, 0, 0] }, data: d.monthly[metric].current },
        { name: `ปีงบ ${d.fiscal_year - 1}`, type: 'line', symbol: 'circle', symbolSize: 9, lineStyle: { width: 3, color: prev }, itemStyle: { color: prev }, data: d.monthly[metric].previous },
      ],
    }
  }, [d, dark, metric])

  const dx = d ? d.diseases[withZ ? (`${dept}_all` as const) : dept] : []
  return (
    <MedShell
      title="เวชสถิติโรงพยาบาล" icon={<BarChartOutlined />} lead={data ? `ข้อมูลจากระบบ HIS ณ ${fmtDateTime(data.as_of)}` : 'ข้อมูลจากระบบ HIS ตามปีงบประมาณ'}
      side={<Select size="large" style={{ minWidth: 190 }} aria-label="เลือกปีงบประมาณ" value={fy ?? data?.fiscal_year} disabled={!cur} onChange={v => { setError(null); setFy(v) }} options={cur ? Array.from({ length: 5 }, (_, i) => ({ value: cur - i, label: `ปีงบประมาณ ${cur - i}` })) : []} placeholder="ปีงบประมาณ" />}
    >
      {error && <Alert type="error" showIcon title={error} action={<Button icon={<ReloadOutlined />} onClick={() => { setError(null); setTries(x => x + 1) }}>ลองใหม่</Button>} style={{ marginBottom: 14 }} />}
      {loading && <><Alert type="info" showIcon title="กำลังรวมข้อมูลจาก HIS ครั้งแรกของปีนั้นอาจใช้เวลาประมาณ 15 วินาที" style={{ marginBottom: 16 }} /><Skeleton active paragraph={{ rows: 12 }} /></>}
      {d && !error && (
        <>
          <div className={s.tiles}>
            {KEYS.map((k, i) => <Tile key={k} tone={(['teal', 'blue', 'violet', 'orange', 'cyan'] as const)[i]} value={n(d.totals[k])} label={`${METRIC[k].label} (${METRIC[k].unit})`} on={metric === k} onClick={() => setMetric(k)} />)}
            <Tile tone={(d.totals.occupancy ?? 0) >= 85 ? 'red' : 'green'} value={d.totals.occupancy == null ? '-' : `${d.totals.occupancy}%`} label="อัตราครองเตียง" sub={`${n(d.totals.bed_days)} วันนอน / ${n(d.totals.beds)} เตียง`} />
          </div>
          {!d.complete && <p className={s.note} style={{ margin: '0 0 14px' }}>ปีงบประมาณ {d.fiscal_year} ยังไม่ครบปี ยอดนับถึงวันนี้</p>}

          <section className={s.panel}>
            <div className={s.panelHead}><h2>{METRIC[metric].label}รายเดือน เทียบปีก่อน</h2><Toggle label="ตัวชี้วัด" value={metric} onChange={setMetric} options={KEYS.map(k => ({ v: k, l: METRIC[k].label }))} /></div>
            {trend && <EChart option={trend} height={330} theme={dark ? 'dark' : 'light'} />}
          </section>

          <div className={s.grid2}>
            <section className={s.panel}><div className={s.panelHead}><h2>แผนกที่มีผู้ป่วยนอกมากที่สุด</h2></div><Bars items={d.specialties} total={d.totals.opd} /></section>
            <section className={s.panel}><div className={s.panelHead}><h2>สิทธิการรักษาผู้ป่วยนอก</h2></div><Bars items={d.payers} total={d.totals.opd} /></section>
          </div>

          <section className={s.panel}>
            <div className={s.panelHead}>
              <h2>10 อันดับการวินิจฉัยหลัก</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
                <label className={s.sub} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}><Switch checked={withZ} onChange={setWithZ} />รวมรหัส Z (มารับบริการ ไม่ใช่โรค)</label>
                <Toggle label="ประเภทผู้ป่วย" value={dept} onChange={setDept} options={TABS} />
              </div>
            </div>
            <Bars items={dx.map(x => ({ name: `${x.code} ${x.name}`, value: x.count }))} unit={dept === 'opd' ? ' ครั้ง' : ' ราย'} />
          </section>

          <section className={s.panel}>
            <div className={s.panelHead}><h2>เปรียบเทียบ 5 ปีงบประมาณ</h2></div>
            <Table
              className={s.table} rowKey="year" pagination={false} scroll={{ x: 720 }} dataSource={[...d.yearly].sort((a, b) => b.year - a.year)}
              columns={[
                { title: 'ปีงบประมาณ', dataIndex: 'year', render: (v: number) => <span className={s.strong}>{v}{v === d.current_fiscal_year ? ' (ถึงวันนี้)' : ''}</span> },
                ...KEYS.map(k => ({ title: `${METRIC[k].label} (${METRIC[k].unit})`, dataIndex: k, align: 'right' as const, render: (v: number) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{n(v)}</span> })),
              ]}
            />
          </section>

          <details className={s.panel}>
            <summary style={{ cursor: 'pointer', fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>ตัวเลขนับอย่างไร</summary>
            <ul className={s.note} style={{ margin: '10px 0 0', paddingLeft: 20 }}>
              <li>ผู้ป่วยนอกนับทุกครั้งที่มารับบริการ (visit) ผู้ป่วยในนับตามวันที่รับเข้า</li>
              <li>ผ่าตัดนับเฉพาะที่เสร็จแล้ว ไม่รวมที่ยกเลิก รอ หรือกำลังผ่าตัด</li>
              <li>อัตราครองเตียง = วันนอนรวม ÷ (เตียงของหอที่เปิดใช้ปัจจุบัน × จำนวนวัน) ปีก่อน ๆ จึงใช้จำนวนเตียงปัจจุบันคำนวณด้วย</li>
              <li>สิทธิบัตรทองรวมทุกกลุ่มย่อย เช่น เด็ก ผู้สูงอายุ ผู้พิการ และ อสม.</li>
              <li>การวินิจฉัยใช้รหัส ICD-10 สามหลักของวินิจฉัยหลัก ผู้ป่วยในนับตามวันที่จำหน่าย รายการที่ยังไม่ลงรหัสไม่ถูกนับ</li>
            </ul>
          </details>
        </>
      )}
    </MedShell>
  )
}

export default function StatisticsPage() {
  return <MedTheme><Page /></MedTheme>
}
