'use client'
// Smart Hospital — ภาพรวมแบบประเมิน 4 ด้าน (แนวเดียวกับหน้า HAIT Star · สไตล์กลาง app/components/board)
// คะแนนเก็บในเบราว์เซอร์ (localStorage) ผ่าน ../data · แก้ไขคะแนนที่ /information-technology/smart-hospital/edit
import React, { useMemo, useReducer, useState } from 'react'
import { App, Button, ConfigProvider, Input, Segmented, Skeleton, theme } from 'antd'
import { DesktopOutlined, EditOutlined, HomeOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import Link from 'next/link'
import Navbar from '../../../components/Navbar'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import { useThemeMode } from '@/app/components/ThemeProvider'
import s from '@/app/components/board/board.module.css'
import { dimensionTotals, type AssessItem } from '../data'
import { LEVEL, ScoreShelf, TARGET, boardTheme, itemPct, levelOf, num, reqGap, useSavedDimensions, type Level } from '../shared'

type Filter = 'all' | Level | 'req_gap'

// ── แถวหัวข้อ ──────────────────────────────────────────────────────────────
function ItemRow({ it, sub }: { it: AssessItem; sub?: React.ReactNode }) {
  const pct = itemPct(it)
  const lv = LEVEL[levelOf(pct)]
  const gap = reqGap(it)
  return (
    <div className={`${s.row} ${s.rowStatic} ${s.rowScore}`}>
      <span className={s.rowNo}>{it.no}</span>
      <span className={s.rowTitle}>
        {it.name}
        <span className={s.rowSub}>{lv.label} ได้ {num(it.earnedScore)} จาก {num(it.maxScore)} คะแนน{sub}</span>
      </span>
      <span className={s.bar} aria-hidden>
        <span className={s.barFill} style={{ width: `${pct}%`, background: lv.color, display: 'block' }} />
      </span>
      <span className={s.rowReq}>
        {it.requiredMax > 0 ? (
          <>
            คะแนนจำเป็น <b>{num(it.requiredEarned)}/{num(it.requiredMax)}</b>
            <br />
            {gap > 0 ? <span style={{ color: LEVEL.poor.color, fontWeight: 600 }}>ขาด {num(gap)}</span> : <span style={{ color: LEVEL.excellent.color }}>ครบ</span>}
          </>
        ) : <span style={{ color: 'var(--app-text-3)' }}>ไม่มีคะแนนจำเป็น</span>}
      </span>
      <span className={s.rowPct} style={{ color: lv.color }}>{pct}%</span>
    </div>
  )
}

function PageContent() {
  const [version, reload] = useReducer((n: number) => n + 1, 0)
  const dims = useSavedDimensions(version)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [activeDim, setActiveDim] = useState<string | null>(null)

  const totals = useMemo(() => (dims ?? []).map(dimensionTotals), [dims])
  const all = useMemo(() => (dims ?? []).flatMap(d => d.items.map(it => ({ d, it }))), [dims])

  if (!dims) {
    return (
      <div className="min-h-screen w-full bg-app-bg text-app-text">
        <Navbar />
        <main className="p-6 md:p-8" style={{ maxWidth: 1200, margin: '0 auto' }}><Skeleton active paragraph={{ rows: 10 }} /></main>
      </div>
    )
  }

  const max = totals.reduce((a, t) => a + t.max, 0)
  const earned = totals.reduce((a, t) => a + t.earned, 0)
  const reqMax = totals.reduce((a, t) => a + t.reqMax, 0)
  const reqEarned = totals.reduce((a, t) => a + t.reqEarned, 0)
  const pct = max > 0 ? Math.round((earned / max) * 100) : 0
  const reqPct = reqMax > 0 ? Math.round((reqEarned / reqMax) * 100) : 100
  const count = (lv: Level) => all.filter(x => levelOf(itemPct(x.it)) === lv).length
  const gapCount = all.filter(x => reqGap(x.it) > 0).length
  const priority = all.filter(x => reqGap(x.it) > 0).sort((a, b) => reqGap(b.it) - reqGap(a.it)).slice(0, 10)

  const q = query.trim().toLowerCase()
  const groups = dims
    .map((d, i) => ({
      d, t: totals[i],
      items: d.items.filter(it =>
        (filter === 'all' || (filter === 'req_gap' ? reqGap(it) > 0 : levelOf(itemPct(it)) === filter)) &&
        (!q || it.no.includes(q) || it.name.toLowerCase().includes(q))),
    }))
    .filter(g => (!activeDim || g.d.key === activeDim) && g.items.length > 0)

  const FILTERS: { value: Filter; label: string }[] = [
    { value: 'all', label: 'ทั้งหมด' },
    { value: 'poor', label: `ต้องปรับปรุง (${count('poor')})` },
    { value: 'fair', label: `พอใช้ (${count('fair')})` },
    { value: 'good', label: `ดี (${count('good')})` },
    { value: 'excellent', label: `ดีเยี่ยม (${count('excellent')})` },
    { value: 'req_gap', label: `ขาดคะแนนจำเป็น (${gapCount})` },
  ]

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text">
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1200, margin: '0 auto' }}>
        <Breadcrumb
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { href: '/information-technology', title: <><DesktopOutlined /> งานคอมพิวเตอร์ฯ</> },
            { title: 'Smart Hospital' },
          ]}
          className="mb-6"
        />

        <section className={s.hero} aria-labelledby="sh-title">
          <div>
            <h1 id="sh-title" className={s.heroTitle}>ผลประเมิน Smart Hospital</h1>
            <div className={s.bigPct}>{pct}<small>%</small></div>
            <p className={s.heroLead}>
              ได้ {num(earned)} จาก {num(max)} คะแนน ใน {all.length} หัวข้อ 4 ด้าน
              ตามมาตรฐานการพัฒนาโรงพยาบาลอัจฉริยะ เป้าหมายแต่ละด้าน {TARGET}%
            </p>
            <div className={s.counts}>
              <span className={s.count}><b>{reqPct}%</b> คะแนนจำเป็น ({num(reqEarned)}/{num(reqMax)})</span>
              <span className={s.count}><span className={s.dot} style={{ background: '#4ade80' }} /><b>{count('excellent')}</b> ดีเยี่ยม</span>
              <span className={s.count}><span className={s.dot} style={{ background: '#fca5a5' }} /><b>{count('poor')}</b> ต้องปรับปรุง</span>
            </div>
            <div className={s.heroActions}>
              <Link href="/information-technology/smart-hospital/edit">
                <Button icon={<EditOutlined />} style={{ background: '#fff', borderColor: '#fff', color: '#006a5a', fontWeight: 600 }}>แก้ไขคะแนนประเมิน</Button>
              </Link>
              <Button icon={<ReloadOutlined />} onClick={reload} style={{ background: 'transparent', borderColor: 'rgba(255,255,255,.75)', color: '#fff' }}>โหลดใหม่</Button>
            </div>
          </div>
          <ScoreShelf dims={dims} active={activeDim} onToggle={k => setActiveDim(p => (p === k ? null : k))} />
        </section>

        {priority.length > 0 && !activeDim && filter === 'all' && !q && (
          <section className={s.group} style={{ ['--sec-color' as string]: LEVEL.poor.color }} aria-labelledby="sh-priority">
            <div className={s.groupHead}>
              <span className={s.groupNo}>เร่งพัฒนาก่อน</span>
              <h2 id="sh-priority" className={s.groupTitle}>หัวข้อที่ขาดคะแนนจำเป็นมากที่สุด</h2>
              <span className={s.groupMeta}>ขาดรวม <b>{num(reqMax - reqEarned)}</b> คะแนน</span>
            </div>
            <div className={s.rows}>
              {priority.map(({ d, it }) => <ItemRow key={it.key} it={it} sub={<> ด้าน {d.no} {d.short}</>} />)}
            </div>
          </section>
        )}

        <div className={s.toolbar}>
          <div className={s.segWrap}>
            <Segmented<Filter> value={filter} onChange={setFilter} options={FILTERS} />
          </div>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {activeDim && <Button type="link" onClick={() => setActiveDim(null)}>แสดงทุกด้าน</Button>}
            <Input allowClear prefix={<SearchOutlined />} placeholder="ค้นหาเลขข้อหรือชื่อหัวข้อ" value={query} onChange={e => setQuery(e.target.value)} style={{ width: 260 }} />
          </span>
        </div>

        {groups.length === 0 && (
          <div className={`${s.rows} ${s.empty}`}>ไม่มีหัวข้อที่ตรงกับตัวกรองนี้ ลองเลือก “ทั้งหมด” หรือล้างคำค้นหา</div>
        )}

        {groups.map(({ d, t, items }) => (
          <section key={d.key} className={s.group} style={{ ['--sec-color' as string]: d.color }} aria-labelledby={`sh-dim-${d.key}`}>
            <div className={s.groupHead}>
              <span className={s.groupNo}>ด้าน {d.no}</span>
              <h2 id={`sh-dim-${d.key}`} className={s.groupTitle}>{d.name.replace(/^แบบประเมิน/, '')}</h2>
              <span className={s.groupMeta}>
                {num(t.earned)}/{num(t.max)} คะแนน จำเป็น {t.reqPct}% <b>{t.pct}%</b>
              </span>
            </div>
            <div className={s.rows}>
              {items.map(it => <ItemRow key={it.key} it={it} />)}
            </div>
          </section>
        ))}
      </main>
    </div>
  )
}

export default function SmartHospitalDashboardPage() {
  const { mode } = useThemeMode()
  return (
    <ConfigProvider theme={{ algorithm: mode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm, ...boardTheme(mode === 'dark') }}>
      <App>
        <PageContent />
      </App>
    </ConfigProvider>
  )
}
