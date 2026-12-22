'use client'
// สรุปภาพรวมคำขอข้อมูลสถิติ (จำนวนรวม ไม่มีรายละเอียดรายคำขอ)
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Skeleton } from 'antd'
import { PieChartOutlined, ReloadOutlined } from '@ant-design/icons'
import type { ToneName } from '@/app/components/repairTone'
import s from '../med.module.css'
import { Bars, MedShell, MedTheme, Tile } from '../statUI'
import { STATUS, api, type StatStatus } from '../statShared'

interface NV { name: string; value: number }
interface Dash {
  totals: { total: number } & Record<StatStatus, number>
  by_purpose: NV[]; by_urgency: NV[]; by_department: NV[]; by_month: { ym: string; value: number }[]
}
const URGENCY: Record<string, ToneName> = { 'ปกติ': 'slate', 'ปานกลาง': 'blue', 'เร่งด่วน': 'orange', 'ด่วนที่สุด': 'red' }
const last12 = () => Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); return { ym: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' }) } })

function Page() {
  const [data, setData] = useState<Dash | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(() => api<Dash>('/dashboard').then(x => { setData(x); setError(null) }, e => setError((e as Error).message)).finally(() => setLoading(false)), [])
  useEffect(() => { void load() }, [load])

  const t = data?.totals
  const months = last12().map(m => ({ name: m.label, value: data?.by_month.find(x => x.ym === m.ym)?.value ?? 0 }))
  return (
    <MedShell
      title="สรุปคำขอข้อมูล" icon={<PieChartOutlined />} lead="จำนวนคำขอทั้งหมด แยกตามสถานะ จุดประสงค์ ความเร่งด่วน และหน่วยงาน"
      side={<Button size="large" className={s.cta} icon={<ReloadOutlined />} loading={loading} onClick={() => { setLoading(true); void load() }}>โหลดใหม่</Button>}
    >
      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 14 }} />}
      {!t ? !error && <Skeleton active paragraph={{ rows: 12 }} /> : (
        <>
          <div className={s.tiles}>
            <Tile tone="teal" value={t.total} label="คำขอทั้งหมด" />
            {(Object.keys(STATUS) as StatStatus[]).map(k => <Tile key={k} tone={STATUS[k].tone} value={t[k] ?? 0} label={STATUS[k].label} />)}
          </div>
          <div className={s.grid2}>
            <section className={s.panel}><div className={s.panelHead}><h2>นำข้อมูลไปใช้ทำอะไร</h2></div><Bars items={data.by_purpose} total={t.total} /></section>
            <section className={s.panel}><div className={s.panelHead}><h2>คำขอรายเดือน 12 เดือนล่าสุด</h2></div><Bars items={months} /></section>
            <section className={s.panel}><div className={s.panelHead}><h2>หน่วยงานที่ขอมากที่สุด</h2></div><Bars items={data.by_department} total={t.total} /></section>
            <section className={s.panel}><div className={s.panelHead}><h2>ความเร่งด่วน</h2></div><Bars items={data.by_urgency.map(x => ({ ...x, tone: URGENCY[x.name] ?? 'slate' }))} total={t.total} /></section>
          </div>
        </>
      )}
    </MedShell>
  )
}

export default function StatisticsRequestDashboardPage() {
  return <MedTheme><Page /></MedTheme>
}
