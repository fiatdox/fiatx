'use client'
// ขอรหัสผู้ใช้งานระบบ — แท็บสรุปภาพรวม (GET /api/v1/it/user-requests/dashboard)
import React, { useMemo } from 'react'
import EChart from '@/app/components/EChart'
import { DashboardSkeleton } from '@/app/components/Skeleton'
import { useThemeMode } from '@/app/components/ThemeProvider'
import { useTone } from '@/app/components/repairTone'
import m from '@/app/components/clean.module.css'
import { Stat } from '@/app/components/CleanTheme'
import { STATUS, type DashboardData, type ReqStatus } from './shared'

// ชุดสีแยกระบบ — ลำดับคงที่ แท่งที่ติดกันแยกออกได้แม้ตาบอดสี ทั้งโหมดสว่างและมืด
const SERIES_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
const MAX_DEPT = 8

/** แท่งแนวนอนพร้อมตัวเลข — อ่านค่าได้โดยไม่ต้องชี้ */
const Bars = ({ items, total }: { items: { name: string; value: number; color?: string }[]; total?: number }) => {
  const max = Math.max(1, ...items.map(i => i.value))
  if (!items.length) return <p className={m.empty}>ยังไม่มีข้อมูล</p>
  return (
    <ul className={m.bars}>
      {items.map(i => (
        <li key={i.name}>
          <span title={i.name}>{i.name}</span>
          <b>{i.value.toLocaleString('th-TH')}{total ? <em> ({((i.value / total) * 100).toLocaleString('th-TH', { maximumFractionDigits: 1 })}%)</em> : null}</b>
          <div className={m.track}><div className={m.fill} style={{ width: `${(i.value / max) * 100}%`, ['--b' as string]: i.color }} /></div>
        </li>
      ))}
    </ul>
  )
}

export function Dashboard({ data, failed }: { data: DashboardData | null; failed: boolean }) {
  const dark = useThemeMode().mode === 'dark'
  const tone = useTone()
  const fiscal = data?.fiscal_by_system

  const option = useMemo(() => {
    const ink = dark ? '#f1f5f9' : '#0f172a', ink2 = dark ? '#cbd5e1' : '#334155', line = dark ? '#2f3e54' : '#e2e8f0'
    const colors = dark ? SERIES_DARK : SERIES_LIGHT
    const years = fiscal?.fiscal_years ?? []
    const all = fiscal?.systems ?? []
    // เกิน ๘ ระบบ รวมที่เหลือเป็น "อื่น ๆ" (ไม่วนสีซ้ำ)
    const head = all.length > 8 ? all.slice(0, 7) : all
    const rest = all.slice(head.length)
    const sys = rest.length
      ? [...head, { system_code: 'rest', system_name: 'อื่น ๆ', data: years.map((_, i) => rest.reduce((n, x) => n + (x.data[i] ?? 0), 0)) }]
      : head
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0, type: 'scroll', data: sys.map(x => x.system_name), textStyle: { color: ink, fontSize: 13 }, pageTextStyle: { color: ink }, itemWidth: 14, itemHeight: 14 },
      grid: { left: 8, right: 12, top: 60, bottom: 42, containLabel: true },
      xAxis: { type: 'category', data: years.map(y => `ปีงบ ${y}`), axisLine: { lineStyle: { color: ink2 } }, axisTick: { show: false }, axisLabel: { color: ink, fontSize: 13 } },
      yAxis: { type: 'value', minInterval: 1, axisLabel: { color: ink2, fontSize: 13 }, splitLine: { lineStyle: { color: line } } },
      series: [
        ...sys.map((x, i) => ({
          name: x.system_name, type: 'bar', stack: 'system', barMaxWidth: 48, data: x.data,
          itemStyle: { color: colors[i], borderColor: dark ? '#1e293b' : '#ffffff', borderWidth: 1 },
        })),
        // ยอดรวมเหนือแท่ง (เส้นโปร่งใส ใช้แกนเดียวกัน)
        {
          name: 'รวม', type: 'line', data: fiscal?.total_line ?? [], symbol: 'circle', symbolSize: 1, lineStyle: { opacity: 0 }, itemStyle: { color: ink },
          label: { show: true, position: 'top', color: ink, fontSize: 14, fontWeight: 700 },
        },
      ],
    }
  }, [fiscal, dark])

  if (failed) return <div className={m.card}><p className={m.empty} style={{ textAlign: 'center' }}>โหลดข้อมูลสรุปไม่สำเร็จ กดโหลดใหม่ที่แท็บรายการคำร้อง</p></div>
  if (!data) return <DashboardSkeleton />
  const { kpi } = data
  const n = (v: number) => v.toLocaleString('th-TH')
  const statuses = (Object.keys(STATUS) as ReqStatus[]).map(k => ({ name: STATUS[k].label, color: tone(STATUS[k].tone).bd, value: data.by_status.find(x => x.status === k)?.count ?? 0 }))
  const desc = <T extends { count: number }>(rows: T[]) => [...rows].sort((a, b) => b.count - a.count)
  return (
    <>
      <div className={`${m.card} ${m.stats}`}>
        <Stat tone="teal" value={n(kpi.total)} label="คำร้องทั้งหมด" />
        <Stat tone="amber" value={n(kpi.pending)} label="รอออกรหัส" />
        <Stat tone="green" value={n(kpi.issued)} label="ออกรหัสแล้ว" sub={`${Math.round(kpi.issued_rate)}% ของคำร้องทั้งหมด`} />
        <Stat tone="red" value={n(kpi.rejected)} label="ปฏิเสธ" />
      </div>
      <section className={`${m.card} ${m.pad}`} aria-labelledby="ur-fy">
        <h2 id="ur-fy" style={{ marginBottom: 4 }}>คำร้องแยกตามระบบ ย้อนหลัง 5 ปีงบประมาณ</h2>
        <EChart option={option} height={340} theme={dark ? 'dark' : 'light'} showToolbar />
      </section>
      <div className={m.grid2}>
        <section className={`${m.card} ${m.pad}`} aria-labelledby="ur-sys">
          <h2 id="ur-sys">ระบบที่ขอใช้งาน</h2>
          <Bars items={desc(data.by_system).map(x => ({ name: x.system_name, value: x.count }))} total={kpi.total} />
        </section>
        <section className={`${m.card} ${m.pad}`} aria-labelledby="ur-dept">
          <h2 id="ur-dept">หน่วยงานที่ขอมากที่สุด {MAX_DEPT} อันดับ</h2>
          <Bars items={desc(data.by_department).slice(0, MAX_DEPT).map(x => ({ name: x.department, value: x.count }))} />
        </section>
      </div>
      <section className={`${m.card} ${m.pad}`} aria-labelledby="ur-status">
        <h2 id="ur-status">สถานะคำร้อง</h2>
        <Bars items={statuses} total={kpi.total} />
      </section>
    </>
  )
}
