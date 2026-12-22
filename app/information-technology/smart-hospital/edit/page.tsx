'use client'
// Smart Hospital — แก้ไขคะแนนประเมิน 4 ด้าน (แนวเดียวกับหน้า HAIT Star · สไตล์กลาง app/components/board)
// คะแนนเก็บในเบราว์เซอร์ (localStorage) ผ่าน ../data · บันทึกแล้วหน้า Dashboard เห็นทันที
// ไฟล์หลักฐานรายข้อเก็บที่ backend ผ่าน ../evidence (แนบแล้วบันทึกทันที)
import React, { useEffect, useState } from 'react'
import { App, Button, ConfigProvider, InputNumber, Popconfirm, Segmented, Skeleton, theme } from 'antd'
import { DashboardOutlined, DesktopOutlined, HomeOutlined, PaperClipOutlined, RollbackOutlined, SaveOutlined, UndoOutlined } from '@ant-design/icons'
import Link from 'next/link'
import Navbar from '../../../components/Navbar'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import { useThemeMode } from '@/app/components/ThemeProvider'
import s from '@/app/components/board/board.module.css'
import { defaultDimensions, dimensionTotals, saveDimensions, type AssessItem, type Dimension } from '../data'
import { LEVEL, ScoreShelf, TARGET, boardTheme, itemPct, levelOf, num, useSavedDimensions } from '../shared'
import { EvidenceDrawer, useEvidence } from '../evidence'

const FIELDS: { key: keyof Pick<AssessItem, 'maxScore' | 'earnedScore' | 'requiredMax' | 'requiredEarned'>; label: string; step: number }[] = [
  { key: 'maxScore', label: 'คะแนนเต็ม', step: 1 },
  { key: 'earnedScore', label: 'คะแนนที่ได้', step: 0.5 },
  { key: 'requiredMax', label: 'คะแนนจำเป็น', step: 1 },
  { key: 'requiredEarned', label: 'จำเป็นที่ได้', step: 0.5 },
]
const sameItem = (a?: AssessItem, b?: AssessItem) => !!a && !!b && FIELDS.every(f => a[f.key] === b[f.key])

const outline = { background: 'transparent', borderColor: 'rgba(255,255,255,.75)', color: '#fff' }

function PageContent() {
  const { message } = App.useApp()
  const [version, setVersion] = useState(0)
  const saved = useSavedDimensions(version)
  const [edits, setEdits] = useState<Dimension[] | null>(null)   // null = ยังไม่ได้แก้ (ใช้ค่าที่บันทึกไว้)
  const [activeDim, setActiveDim] = useState<string>(defaultDimensions[0].key)
  const dims = edits ?? saved
  const evidence = useEvidence()
  const [evidenceKey, setEvidenceKey] = useState<string | null>(null)   // ข้อที่เปิดลิ้นชักไฟล์หลักฐาน

  // จำนวนข้อที่แก้แล้วยังไม่บันทึก
  const savedItems = new Map((saved ?? []).flatMap(d => d.items.map(i => [`${d.key}/${i.key}`, i] as const)))
  const changedKeys = new Set(
    (edits ?? []).flatMap(d => d.items.filter(i => !sameItem(i, savedItems.get(`${d.key}/${i.key}`))).map(i => `${d.key}/${i.key}`)))
  const dirty = changedKeys.size > 0

  // เตือนก่อนปิด/ออกจากหน้าเมื่อยังไม่บันทึก
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  if (!dims) {
    return (
      <div className="min-h-screen w-full bg-app-bg text-app-text">
        <Navbar />
        <main className="p-6 md:p-8" style={{ maxWidth: 1200, margin: '0 auto' }}><Skeleton active paragraph={{ rows: 10 }} /></main>
      </div>
    )
  }

  const update = (dimKey: string, itemKey: string, patch: Partial<AssessItem>) =>
    setEdits(dims.map(d => d.key !== dimKey ? d : { ...d, items: d.items.map(it => it.key !== itemKey ? it : { ...it, ...patch }) }))

  // ข้อที่กรอกเกินคะแนนเต็ม — ไม่ให้บันทึก
  const invalid = dims.flatMap(d => d.items.filter(i => i.earnedScore > i.maxScore || i.requiredMax > i.maxScore || i.requiredEarned > i.requiredMax).map(i => i.no))

  const save = () => {
    if (invalid.length) { message.error(`คะแนนเกินคะแนนเต็มในข้อ ${invalid.join(', ')}`); return }
    saveDimensions(dims)
    setEdits(null)
    setVersion(v => v + 1)
    message.success(`บันทึกคะแนนแล้ว ${changedKeys.size} ข้อ หน้า Dashboard แสดงผลใหม่ทันที`)
  }
  const discard = () => { setEdits(null); message.info('ยกเลิกการแก้ไขแล้ว กลับไปใช้คะแนนที่บันทึกไว้') }
  const reset = () => {
    saveDimensions(defaultDimensions)
    setEdits(null)
    setVersion(v => v + 1)
    message.success('คืนค่าคะแนนเริ่มต้นแล้ว')
  }

  const totals = dims.map(dimensionTotals)
  const max = totals.reduce((a, t) => a + t.max, 0)
  const earned = totals.reduce((a, t) => a + t.earned, 0)
  const reqMax = totals.reduce((a, t) => a + t.reqMax, 0)
  const reqEarned = totals.reduce((a, t) => a + t.reqEarned, 0)
  const pct = max > 0 ? Math.round((earned / max) * 100) : 0
  const reqPct = reqMax > 0 ? Math.round((reqEarned / reqMax) * 100) : 100
  const di = Math.max(0, dims.findIndex(d => d.key === activeDim))
  const d = dims[di]
  const t = totals[di]
  const evDim = dims.find(x => x.items.some(i => i.key === evidenceKey)) ?? null
  const evItem = evDim?.items.find(i => i.key === evidenceKey) ?? null
  const evCount = (k: string) => evidence.files?.[k]?.length ?? 0
  const dimEvidence = d.items.filter(i => evCount(i.key) > 0).length

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text">
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1200, margin: '0 auto' }}>
        <Breadcrumb
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { href: '/information-technology', title: <><DesktopOutlined /> งานคอมพิวเตอร์ฯ</> },
            { href: '/information-technology/smart-hospital/dashboard', title: 'Smart Hospital' },
            { title: 'แก้ไขคะแนน' },
          ]}
          className="mb-6"
        />

        <section className={s.hero} aria-labelledby="she-title">
          <div>
            <h1 id="she-title" className={s.heroTitle}>แก้ไขคะแนน Smart Hospital</h1>
            <div className={s.bigPct}>{pct}<small>%</small></div>
            <p className={s.heroLead}>
              ได้ {num(earned)} จาก {num(max)} คะแนน คะแนนจำเป็น {reqPct}% ({num(reqEarned)}/{num(reqMax)})
              {dirty ? ` คิดรวมคะแนนที่แก้ ${changedKeys.size} ข้อซึ่งยังไม่ได้บันทึก` : ' ตรงกับคะแนนที่บันทึกไว้'}
            </p>
            <div className={s.heroActions}>
              {dirty && (
                <>
                  <Button icon={<SaveOutlined />} onClick={save} style={{ background: '#fff', borderColor: '#fff', color: '#006a5a', fontWeight: 600 }}>บันทึกคะแนน</Button>
                  <Button icon={<UndoOutlined />} onClick={discard} style={outline}>ยกเลิกการแก้ไข</Button>
                </>
              )}
              <Link href="/information-technology/smart-hospital/dashboard">
                <Button icon={<DashboardOutlined />} style={outline}>ดูหน้า Dashboard</Button>
              </Link>
              <Popconfirm
                title="คืนค่าคะแนนเริ่มต้น?"
                description="คะแนนทุกด้านจะกลับเป็นค่าเริ่มต้น และบันทึกทับทันที"
                okText="คืนค่าเริ่มต้น" cancelText="ไม่คืนค่า" okButtonProps={{ danger: true }}
                onConfirm={reset}
              >
                <Button type="text" icon={<RollbackOutlined />} style={{ color: 'rgba(255,255,255,.8)' }}>คืนค่าเริ่มต้น</Button>
              </Popconfirm>
            </div>
          </div>
          <ScoreShelf dims={dims} active={activeDim} onToggle={setActiveDim} />
        </section>

        <div className={s.toolbar}>
          <div className={s.segWrap}>
            <Segmented
              value={activeDim}
              onChange={v => setActiveDim(String(v))}
              options={dims.map((x, i) => ({ value: x.key, label: `ด้าน ${x.no} ${x.short} ${totals[i].pct}%` }))}
            />
          </div>
        </div>

        <section className={s.group} style={{ ['--sec-color' as string]: d.color }} aria-labelledby="she-dim">
          <div className={s.groupHead}>
            <span className={s.groupNo}>ด้าน {d.no}</span>
            <h2 id="she-dim" className={s.groupTitle}>{d.name.replace(/^แบบประเมิน/, '')}</h2>
            <span className={s.groupMeta}>{num(t.earned)}/{num(t.max)} คะแนน จำเป็น {num(t.reqEarned)}/{num(t.reqMax)} <b>{t.pct}%</b>{evidence.files && <> มีหลักฐาน {dimEvidence}/{d.items.length} ข้อ</>}</span>
          </div>
          <div className={s.rows}>
            <div className={`${s.editGrid} ${s.editHead}`}>
              <span>ข้อ</span><span>หัวข้อประเมิน</span>
              {FIELDS.map(f => <span key={f.key}>{f.label}</span>)}
              <span>ร้อยละ</span>
              <span>หลักฐาน</span>
            </div>
            {d.items.map(it => {
              const p = itemPct(it)
              const lv = LEVEL[levelOf(p)]
              const changed = changedKeys.has(`${d.key}/${it.key}`)
              return (
                <div key={it.key} className={`${s.editGrid} ${s.editRow} ${changed ? s.editRowChanged : ''}`}>
                  <span className={s.rowNo}>{it.no}</span>
                  <span className={`${s.rowTitle} ${s.editTitle}`}>
                    {it.name}
                    {changed && <span className={s.rowSub} style={{ color: '#b45309' }}>แก้แล้ว ยังไม่บันทึก</span>}
                    <span className={s.bar} aria-hidden style={{ display: 'block' }}>
                      <span className={s.barFill} style={{ width: `${p}%`, background: lv.color, display: 'block' }} />
                    </span>
                  </span>
                  {FIELDS.map(f => {
                    const v = it[f.key]
                    const limit = f.key === 'earnedScore' || f.key === 'requiredMax' ? it.maxScore : f.key === 'requiredEarned' ? it.requiredMax : 9999
                    return (
                      <label key={f.key}>
                        <span className={s.cellLabel}>{f.label}</span>
                        <InputNumber
                          aria-label={`${f.label} ข้อ ${it.no}`}
                          min={0} max={9999} step={f.step} value={v}
                          status={v > limit ? 'error' : undefined}
                          onChange={val => update(d.key, it.key, { [f.key]: Number(val) || 0 })}
                          formatter={v => (v === undefined || v === null ? '' : String(v).replace(/\.0+$/, ''))}
                          style={{ width: '100%' }}
                        />
                      </label>
                    )
                  })}
                  <span className={s.rowPct} style={{ color: lv.color }}>{p}%</span>
                  <span className={s.editFiles}>
                    <Button
                      size="small" icon={<PaperClipOutlined />}
                      type={evCount(it.key) > 0 ? 'primary' : 'default'}
                      disabled={!evidence.files}
                      aria-label={`ไฟล์หลักฐานข้อ ${it.no} ${evCount(it.key)} ไฟล์`}
                      title={evidence.error ?? undefined}
                      onClick={() => setEvidenceKey(it.key)}
                    >
                      {evidence.files ? evCount(it.key) : '–'}
                    </Button>
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        {dirty && (
          <div className={s.saveBar} role="status">
            <span>
              แก้แล้ว {changedKeys.size} ข้อ ยังไม่ได้บันทึก
              {invalid.length > 0 && <b style={{ color: '#fca5a5', marginLeft: 8 }}>คะแนนเกินคะแนนเต็มในข้อ {invalid.join(', ')}</b>}
            </span>
            <span style={{ display: 'flex', gap: 8 }}>
              <Button onClick={discard} style={outline}>ยกเลิกการแก้ไข</Button>
              <Button icon={<SaveOutlined />} onClick={save} disabled={invalid.length > 0}
                style={{ background: '#fff', borderColor: '#fff', color: '#006a5a', fontWeight: 600 }}>
                บันทึกคะแนน
              </Button>
            </span>
          </div>
        )}
        {evidence.error && (
          <p role="alert" style={{ marginTop: 16, fontSize: 13, color: '#dc2626' }}>{evidence.error}</p>
        )}
        <EvidenceDrawer
          item={evItem} dim={evDim} files={evidenceKey ? evidence.files?.[evidenceKey] ?? [] : []}
          onClose={() => setEvidenceKey(null)} onChanged={evidence.reload}
        />
        <p style={{ marginTop: 16, fontSize: 13, color: 'var(--app-text-3)' }}>
          ระดับผล: ต่ำกว่า 40% ต้องปรับปรุง, 40–59% พอใช้, 60–79% ดี, ตั้งแต่ {TARGET}% ดีเยี่ยม (เป้าหมาย)
        </p>
      </main>
    </div>
  )
}

export default function SmartHospitalEditPage() {
  const { mode } = useThemeMode()
  return (
    <ConfigProvider theme={{ algorithm: mode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm, ...boardTheme(mode === 'dark') }}>
      <App>
        <PageContent />
      </App>
    </ConfigProvider>
  )
}
