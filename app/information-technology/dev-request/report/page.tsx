'use client'
// ระบบขอพัฒนาระบบ — รายงานภาระงานผู้พัฒนา (คนที่ได้รับมอบหมายมีงานกี่โปรแกรม) และความคืบหน้าของโปรแกรมที่กำลังพัฒนา
// เฉพาะเจ้าหน้าที่ IT (proxy.ts กั้น URL · backend requireRoles)
import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { Alert, App, Button, ConfigProvider, Drawer, Progress, Segmented, Select, Skeleton, Table, Tag, Tooltip, theme } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { BarChartOutlined, DesktopOutlined, HomeOutlined, ReloadOutlined, SettingOutlined } from '@ant-design/icons'
import Navbar from '@/app/components/Navbar'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import { useThemeMode } from '@/app/components/ThemeProvider'
import s from '@/app/components/board/board.module.css'
import r from './report.module.css'
import {
  API, DetailBody, PRIORITY, STATUS, StatusTag, TYPE, fetchDetail, fmtDate, readJson,
  type DevDetail, type Priority, type ReqType, type Status,
} from '../shared'

type Active = 'approved' | 'in_progress' | 'testing'
const ACTIVE: Active[] = ['approved', 'in_progress', 'testing']
const SEG_LABEL: Record<Active, string> = { approved: 'รอคิว', in_progress: 'กำลังพัฒนา', testing: 'ทดสอบ/ตรวจรับ' }

interface Load {
  id: number; name: string; approved: number; in_progress: number; testing: number; active: number
  done_fy: number; overdue: number; late_done: number; avg_progress: number | null; remaining: number
}
interface Project {
  id: number; request_no: string; title: string; request_type: ReqType; system_name: string | null; status: Status; priority: Priority
  progress: number; planned_start: string | null; planned_finish: string | null; expected_date: string | null; finished_at: string | null
  created_at: string; assigned_to: number | null; assigned_name: string | null; requester_department: string | null
  last_activity: string | null; overdue: boolean; late_done: boolean
}
interface Report {
  fiscal_year: number; current_fiscal_year: number; staff: Load[]; projects: Project[]
  summary: {
    active: number; approved: number; in_progress: number; testing: number; overdue: number; unassigned: number
    avg_progress: number | null; done_fy: number; late_done_fy: number; waiting_review: number; rejected_fy: number
  }
}

const fetchReport = (fy: number | null) =>
  fetch(`${API}/manage/report${fy ? `?fy=${fy}` : ''}`, { cache: 'no-store' }).then(async res => {
    if (res.status === 403) throw new Error('หน้านี้สำหรับเจ้าหน้าที่งานคอมพิวเตอร์เท่านั้น')
    return readJson<Report>(res)
  })

const DAY = 86_400_000
const daysLate = (d: string) => Math.max(1, Math.floor((Date.now() - new Date(d).getTime()) / DAY))

// ── แถวภาระงานรายคน ──
function LoadRow({ l, max, on, onPick }: { l: Load; max: number; on: boolean; onPick: () => void }) {
  return (
    <button type="button" className={`${r.loadRow} ${on ? r.loadRowOn : ''}`} onClick={onPick} aria-pressed={on}>
      <div className={r.who} title={l.name}>
        {l.name}
        <div className={r.whoSub}>{l.active ? `งานคงเหลือ ≈ ${l.remaining.toLocaleString('th-TH', { maximumFractionDigits: 1 })} โปรแกรม` : 'ไม่มีงานค้าง'}</div>
      </div>
      <div>
        {l.active ? (
          <div className={r.stack} style={{ width: `${Math.max(12, (l.active / max) * 100)}%` }}>
            {ACTIVE.filter(k => l[k] > 0).map(k => (
              <Tooltip key={k} title={`${SEG_LABEL[k]} ${l[k]} โปรแกรม`}>
                <div className={r.seg} style={{ flex: l[k], background: STATUS[k].color }}>{l[k]}</div>
              </Tooltip>
            ))}
          </div>
        ) : <span className={r.stackNone}>—</span>}
      </div>
      <div data-label="งานค้าง"><span className={r.num}>{l.active}<small>งาน</small></span></div>
      <div data-label="คืบหน้าเฉลี่ย"><span className={`${r.num} ${l.avg_progress == null ? r.numMuted : ''}`}>{l.avg_progress == null ? '–' : `${l.avg_progress}%`}</span></div>
      <div data-label="เกินกำหนด"><span className={`${r.num} ${l.overdue ? r.numWarn : r.numMuted}`}>{l.overdue}</span></div>
      <div data-label="ส่งมอบในปีงบ">
        <span className={r.num}>{l.done_fy}</span>
        {l.late_done > 0 && <div className={r.sub}>ล่าช้า {l.late_done}</div>}
      </div>
    </button>
  )
}

// ── ลิ้นชักรายละเอียด (อ่านอย่างเดียว · จัดการที่หน้าจัดการคำขอ) ──
function DetailDrawer({ id, onClose }: { id: number | null; onClose: () => void }) {
  const [d, setD] = useState<DevDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    fetchDetail(id).then(x => { if (alive) { setD(x); setError(null) } }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [id])
  const shown = d && d.id === id ? d : null
  return (
    <Drawer
      open={!!id} onClose={() => { setD(null); setError(null); onClose() }} size={720}
      title={shown ? <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}><StatusTag status={shown.status} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{shown.request_no} {shown.title}</span></span> : 'คำขอพัฒนาระบบ'}
      extra={<Link href="/information-technology/dev-request/manage"><Button icon={<SettingOutlined />}>ไปหน้าจัดการ</Button></Link>}
    >
      {error ? <Alert type="error" showIcon title={error} /> : !shown ? <Skeleton active paragraph={{ rows: 12 }} /> : (
        <DetailBody d={shown} viewerId={null} onChanged={async () => { if (id) setD(await fetchDetail(id)) }} />
      )}
    </Drawer>
  )
}

// ── หน้า ──
function PageContent() {
  const [fy, setFy] = useState<number | null>(null)
  const [data, setData] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [who, setWho] = useState<number | 'none' | null>(null)
  const [view, setView] = useState<'active' | 'done' | 'all'>('active')
  const [openId, setOpenId] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    fetchReport(fy).then(x => { if (alive) { setData(x); setError(null) } }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [fy])
  const reload = () => {
    setLoading(true)
    fetchReport(fy).then(x => { setData(x); setError(null) }, e => setError((e as Error).message)).finally(() => setLoading(false))
  }

  const sum = data?.summary
  const fyShown = data?.fiscal_year ?? fy
  const curFy = data?.current_fiscal_year
  const staff = data?.staff ?? []
  const maxActive = Math.max(1, ...staff.map(l => l.active))

  const projects = (data?.projects ?? []).filter(p =>
    (view === 'all' || (view === 'active' ? ACTIVE.includes(p.status as Active) : p.status === 'done')) &&
    (who == null || (who === 'none' ? !p.assigned_to : p.assigned_to === who)))
  const whoName = who === 'none' ? 'ยังไม่มอบหมาย' : staff.find(l => l.id === who)?.name

  const columns: ColumnsType<Project> = [
    {
      title: 'โปรแกรม/คำขอ', dataIndex: 'title',
      render: (v, p) => (
        <>
          <div style={{ fontWeight: 600 }}>{v}</div>
          <div className={r.sub}>{p.request_no} · {TYPE[p.request_type]?.label}{p.system_name ? ` · ${p.system_name}` : ''}{p.requester_department ? ` · ${p.requester_department}` : ''}</div>
        </>
      ),
    },
    { title: 'ผู้พัฒนา', dataIndex: 'assigned_name', width: 190, render: v => v ?? <span className={r.overdueTag}>ยังไม่มอบหมาย</span> },
    {
      title: 'สถานะ', dataIndex: 'status', width: 160,
      render: (v: Status, p) => <><StatusTag status={v} />{p.priority !== 'normal' && <Tag color={PRIORITY[p.priority]?.color} style={{ marginLeft: 6 }}>{PRIORITY[p.priority]?.label}</Tag>}</>,
    },
    {
      title: 'ความคืบหน้า', dataIndex: 'progress', width: 190, sorter: (a, b) => a.progress - b.progress,
      render: (v, p) => <Progress percent={v} size="small" strokeColor={STATUS[p.status].color} style={{ margin: 0 }} />,
    },
    {
      title: 'กำหนดการ', dataIndex: 'planned_finish', width: 170,
      sorter: (a, b) => (a.planned_finish ?? '9999').localeCompare(b.planned_finish ?? '9999'),
      render: (v, p) => p.status === 'done' ? (
        <>
          <div>ส่งมอบ {fmtDate(p.finished_at)}</div>
          <div className={p.late_done ? r.overdueTag : r.sub}>{v ? `กำหนด ${fmtDate(v)}${p.late_done ? ' (ล่าช้า)' : ''}` : 'ไม่ได้กำหนด'}</div>
        </>
      ) : v ? (
        <>
          <div>เสร็จ {fmtDate(v)}</div>
          {p.overdue ? <div className={r.overdueTag}>เกินกำหนด {daysLate(v)} วัน</div> : <div className={r.sub}>{p.planned_start ? `เริ่ม ${fmtDate(p.planned_start)}` : ''}</div>}
        </>
      ) : <span className={r.sub}>ยังไม่กำหนด</span>,
    },
    { title: 'เคลื่อนไหวล่าสุด', dataIndex: 'last_activity', width: 120, render: v => <span className={r.sub}>{fmtDate(v)}</span> },
  ]

  const fyOptions = curFy ? [curFy, curFy - 1, curFy - 2].map(y => ({ value: y, label: `ปีงบประมาณ ${y}` })) : []

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text">
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1320, margin: '0 auto' }}>
        <Breadcrumb
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { href: '/information-technology', title: <><DesktopOutlined /> งานคอมพิวเตอร์ฯ</> },
            { href: '/information-technology/dev-request/manage', title: 'จัดการคำขอพัฒนาระบบ' },
            { title: 'รายงาน' },
          ]}
          className="mb-6"
        />

        <section className={s.hero} aria-labelledby="devr-title">
          <div>
            <h1 id="devr-title" className={s.heroTitle}><BarChartOutlined /> รายงานภาระงานและความคืบหน้าการพัฒนาระบบ</h1>
            <div className={s.bigPct}>{sum ? sum.active : '–'}<small> โปรแกรม</small></div>
            <p className={s.heroLead}>
              {sum ? <>กำลังดำเนินการ · ความคืบหน้าเฉลี่ย {sum.avg_progress ?? 0}% · รอคิว {sum.approved} · กำลังพัฒนา {sum.in_progress} · ทดสอบ {sum.testing}
                {sum.unassigned ? ` · ยังไม่มอบหมาย ${sum.unassigned}` : ''} · รอพิจารณา {sum.waiting_review} คำขอ</> : 'กำลังโหลด…'}
            </p>
            <div className={s.heroActions}>
              <Select
                value={fyShown ?? undefined} onChange={v => setFy(v)} options={fyOptions} style={{ minWidth: 170 }}
                placeholder="ปีงบประมาณ" aria-label="เลือกปีงบประมาณ"
              />
              <Button icon={<ReloadOutlined />} onClick={reload} loading={loading}>โหลดใหม่</Button>
              <Link href="/information-technology/dev-request/manage"><Button icon={<SettingOutlined />}>จัดการคำขอ</Button></Link>
            </div>
          </div>
          <div className={r.tiles}>
            <div className={r.tile}><b>{sum ? sum.in_progress : '–'}</b><span>กำลังพัฒนา</span></div>
            <div className={r.tile}><b>{sum ? sum.testing : '–'}</b><span>ทดสอบ/ตรวจรับ</span></div>
            <div className={`${r.tile} ${sum?.overdue ? r.tileWarn : ''}`}><b>{sum ? sum.overdue : '–'}</b><span>เกินกำหนดเสร็จ</span></div>
            <div className={r.tile}><b>{sum ? sum.done_fy : '–'}</b><span>ส่งมอบในปีงบ {fyShown ?? ''}</span></div>
          </div>
        </section>

        {error ? <Alert type="error" showIcon title={error} /> : !data ? <Skeleton active paragraph={{ rows: 10 }} /> : (
          <>
            <section className={r.section} aria-labelledby="devr-load">
              <div className={r.sectionHead}>
                <h2 id="devr-load" className={r.sectionTitle}>ภาระงานผู้พัฒนา</h2>
                <span className={r.sectionHint}>กดชื่อเพื่อดูโปรแกรมของคนนั้น</span>
                <div className={r.legend} aria-hidden>
                  {ACTIVE.map(k => <span key={k}><i style={{ background: STATUS[k].color }} />{SEG_LABEL[k]}</span>)}
                </div>
              </div>
              {staff.length === 0 ? <div className={s.empty}>ยังไม่มีเจ้าหน้าที่ผู้พัฒนา</div> : (
                <div className={r.load} role="group" aria-label="ภาระงานผู้พัฒนา">
                  <div className={r.loadHead} aria-hidden>
                    <span>ผู้พัฒนา</span><span>งานที่ถืออยู่ (แยกตามขั้นตอน)</span><span>งานค้าง</span><span>คืบหน้าเฉลี่ย</span><span>เกินกำหนด</span><span>ส่งมอบปีงบ</span>
                  </div>
                  {staff.map(l => <LoadRow key={l.id} l={l} max={maxActive} on={who === l.id} onPick={() => { setWho(who === l.id ? null : l.id); setView('all') }} />)}
                  {sum!.unassigned > 0 && (
                    <button type="button" className={`${r.loadRow} ${who === 'none' ? r.loadRowOn : ''}`} onClick={() => { setWho(who === 'none' ? null : 'none'); setView('active') }} aria-pressed={who === 'none'}>
                      <div className={r.who}><span className={r.overdueTag}>ยังไม่มอบหมาย</span><div className={r.whoSub}>อนุมัติแล้วแต่ยังไม่มีผู้รับผิดชอบ</div></div>
                      <div><span className={r.stackNone}>มอบหมายได้ที่หน้าจัดการคำขอ</span></div>
                      <div data-label="งานค้าง"><span className={`${r.num} ${r.numWarn}`}>{sum!.unassigned}<small>งาน</small></span></div>
                      <div /><div /><div />
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className={r.section} aria-labelledby="devr-prog">
              <div className={r.sectionHead}>
                <h2 id="devr-prog" className={r.sectionTitle}>ความคืบหน้าโปรแกรม{whoName ? ` — ${whoName}` : ''}</h2>
                {who != null && <Button size="small" onClick={() => setWho(null)}>ดูทุกคน</Button>}
                <div className={s.segWrap} style={{ marginLeft: 'auto' }}>
                  <Segmented
                    value={view} onChange={v => setView(v as typeof view)}
                    options={[
                      { value: 'active', label: 'กำลังดำเนินการ' },
                      { value: 'done', label: `ส่งมอบในปีงบ ${fyShown}` },
                      { value: 'all', label: 'ทั้งหมด' },
                    ]}
                  />
                </div>
              </div>
              <Table
                rowKey="id" size="middle" columns={columns} dataSource={projects} scroll={{ x: 980 }}
                pagination={{ pageSize: 20, hideOnSinglePage: true, showTotal: n => `ทั้งหมด ${n} โปรแกรม` }}
                onRow={p => ({ onClick: () => setOpenId(p.id), style: { cursor: 'pointer' } })}
                locale={{ emptyText: view === 'done' ? 'ยังไม่มีงานส่งมอบในปีงบประมาณนี้' : 'ไม่มีโปรแกรมที่กำลังดำเนินการ' }}
                style={{ border: '1px solid var(--app-border)', borderRadius: 12, overflow: 'hidden' }}
              />
            </section>
          </>
        )}
      </main>
      <DetailDrawer id={openId} onClose={() => setOpenId(null)} />
    </div>
  )
}

export default function DevRequestReportPage() {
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
