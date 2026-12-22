'use client'
// ส่วนที่ใช้ร่วมกันทุกหน้าของระบบข้อมูลทางการแพทย์: โครงหน้า แท็บ ป้ายสถานะ รายละเอียดคำขอ กราฟแท่ง
import React, { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Alert, ConfigProvider } from 'antd'
import { AuditOutlined, BarChartOutlined, CarryOutOutlined, DownloadOutlined, FormOutlined, HomeOutlined, PieChartOutlined } from '@ant-design/icons'
import Navbar from '@/app/components/Navbar'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import { AppThemeProvider, useThemeMode } from '@/app/components/ThemeProvider'
import { Pill, useTone, type ToneName } from '@/app/components/repairTone'
import { withBase } from '@/app/lib/basePath'
import b from '@/app/components/board/board.module.css'
import s from './med.module.css'
import { HEAD_ROLES, STATUS, STEPS, fmtDate, fmtDateTime, hasRole, type StatRequest, type StatStatus } from './statShared'

const noSubscribe = () => () => {}
/** หัวหน้ากลุ่มงาน/ADMIN — อ่านจาก cookie ฝั่งเบราว์เซอร์ (backend ตรวจซ้ำทุกคำสั่ง) */
export const useIsHead = () => useSyncExternalStore(noSubscribe, () => hasRole(HEAD_ROLES), () => false)

const NAV = [
  { href: '/medical-data/statistics', label: 'เวชสถิติ', icon: <BarChartOutlined /> },
  { href: '/medical-data/statistics-request', label: 'ขอข้อมูล', icon: <FormOutlined /> },
  { href: '/medical-data/statistics-review', label: 'ตรวจสอบ/อนุมัติ', icon: <AuditOutlined />, head: true },
  { href: '/medical-data/statistics-tasks', label: 'งานที่ได้รับมอบหมาย', icon: <CarryOutOutlined /> },
  { href: '/medical-data/statistics-request-dashboard', label: 'แดชบอร์ดคำขอ', icon: <PieChartOutlined /> },
]

function ShellBody({ title, icon, lead, side, children }: { title: string; icon: React.ReactNode; lead: string; side?: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname()
  const isHead = useIsHead()
  return (
    <div className={`min-h-screen bg-app-bg text-app-text ${s.page}`}>
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1500, margin: '0 auto' }}>
        <Breadcrumb className="mb-6" items={[{ href: '/home', title: <><HomeOutlined /> หน้าหลัก</> }, { title: 'งานข้อมูลทางการแพทย์' }, { title }]} />
        <section className={b.hero} aria-labelledby="med-title">
          <div>
            <h1 id="med-title" className={s.title}>{icon}{title}</h1>
            <p className={b.heroLead} style={{ marginBottom: 0, maxWidth: '62ch' }}>{lead}</p>
          </div>
          {side && <div className={s.heroSide}>{side}</div>}
        </section>
        <nav className={s.nav} aria-label="ระบบข้อมูลทางการแพทย์">
          {NAV.filter(n => !n.head || isHead).map(n => <Link key={n.href} href={n.href} aria-current={path?.endsWith(n.href) ? 'page' : undefined}>{n.icon}{n.label}</Link>)}
        </nav>
        {children}
      </main>
    </div>
  )
}

/** ธีมคมชัดของระบบนี้ — ต้องครอบทั้งหน้า (รวม Drawer/Modal) */
export function MedTheme({ children }: { children: React.ReactNode }) {
  const dark = useThemeMode().mode === 'dark'
  const ink2 = dark ? '#cbd5e1' : '#334155'
  return (
    <AppThemeProvider colorPrimary={dark ? '#0b5e57' : '#00564a'}>
      <ConfigProvider theme={{
        token: {
          colorText: dark ? '#f1f5f9' : '#0f172a', colorBorder: dark ? '#94a3b8' : '#475569', lineWidth: 1.5,
          colorTextPlaceholder: dark ? '#cbd5e1' : '#475569', colorTextDescription: ink2, colorError: dark ? '#b91c1c' : '#991b1b', colorErrorText: dark ? '#fca5a5' : '#b91c1c',
          ...(dark ? { colorLink: '#5eead4', colorLinkHover: '#99f6e4' } : {}),
        },
        components: {
          Breadcrumb: { itemColor: ink2, linkColor: ink2, separatorColor: ink2 },
          Table: { headerBg: dark ? '#0f5c53' : '#00564a', headerColor: '#ffffff', headerSplitColor: 'transparent' },
          Pagination: dark ? { itemActiveColor: '#5eead4', itemActiveColorHover: '#99f6e4' } : { itemActiveColor: '#00493e' },
        },
      }}>
        {children}
      </ConfigProvider>
    </AppThemeProvider>
  )
}
export const MedShell = ShellBody

export const StatusPill = ({ status }: { status: StatStatus }) => <Pill tone={STATUS[status]?.tone ?? 'slate'}>{STATUS[status]?.label ?? status}</Pill>
const URGENCY_TONE: Record<string, ToneName> = { 'ปานกลาง': 'blue', 'เร่งด่วน': 'orange', 'ด่วนที่สุด': 'red' }
export const UrgencyPill = ({ name }: { name?: string | null }) => (name ? <Pill tone={URGENCY_TONE[name] ?? 'slate'}>{name}</Pill> : <>-</>)
export const PdpaPill = ({ type }: { type?: 'full' | 'partial' | null }) => (type === 'partial' ? <Pill tone="red">ตัดบางฟิลด์</Pill> : type === 'full' ? <Pill tone="green">ส่งได้ทั้งหมด</Pill> : <>-</>)

export function Tile({ tone, value, label, sub, on, onClick }: { tone: ToneName; value: React.ReactNode; label: string; sub?: React.ReactNode; on?: boolean; onClick?: () => void }) {
  const style = { ['--t' as string]: useTone()(tone).bd }
  const body = <><b>{value}</b><span>{label}</span>{sub != null && <small>{sub}</small>}</>
  return onClick
    ? <button type="button" className={`${s.tile} ${on ? s.tileOn : ''}`} style={style} aria-pressed={!!on} onClick={onClick}>{body}</button>
    : <div className={s.tile} style={style}>{body}</div>
}

/** แท่งแนวนอนพร้อมตัวเลข — อ่านค่าได้โดยไม่ต้องชี้ */
export function Bars({ items, unit = '', color, total, picked, onPick }: { items: { name: string; value: number; tone?: ToneName }[]; unit?: string; color?: string; total?: number; picked?: string; onPick?: (name: string) => void }) {
  const tone = useTone()
  const max = Math.max(1, ...items.map(i => i.value))
  if (!items.length) return <p className={s.empty}>ยังไม่มีข้อมูล</p>
  return (
    <ul className={s.bars}>
      {items.map(i => (
        <li key={i.name}>
          {onPick
            ? <button type="button" className={`${s.barName} ${s.barPick}`} title={i.name} aria-pressed={picked === i.name} onClick={() => onPick(i.name)}>{i.name}</button>
            : <span className={s.barName} title={i.name}>{i.name}</span>}
          <b>{i.value.toLocaleString('th-TH')}{unit}{total ? <em> ({((i.value / total) * 100).toLocaleString('th-TH', { maximumFractionDigits: 1 })}%)</em> : null}</b>
          <div className={s.track}><div className={s.fill} style={{ width: `${(i.value / max) * 100}%`, ['--b' as string]: i.tone ? tone(i.tone).bd : color }} /></div>
        </li>
      ))}
    </ul>
  )
}

// ── รายละเอียดคำขอ (ใช้ทั้งผู้ขอ หัวหน้า และผู้จัดทำ) ──
export function StepBar({ status }: { status: StatStatus }) {
  const at = STATUS[status].step
  if (at < 0) return <ol className={s.steps}><li className={s.done}>ยื่นคำขอ</li><li className={s.bad} style={{ gridColumn: 'span 3' }}>{STATUS[status].label}</li></ol>
  return <ol className={s.steps}>{STEPS.map((x, i) => <li key={x} className={i < at ? s.done : ''} aria-current={i === at - 1 ? 'step' : undefined}>{x}</li>)}</ol>
}

const Item = ({ label, full, children }: { label: string; full?: boolean; children: React.ReactNode }) => <div className={full ? s.full : ''}><dt>{label}</dt><dd>{children}</dd></div>

export function RequestInfo({ r }: { r: StatRequest }) {
  return (
    <div className={s.who}>
      <b>{r.requester_name}</b>
      <div className={s.sub}>{r.requester_department || '-'}</div>
      <dl className={s.dl}>
        <Item label="ข้อมูลที่ขอ" full>{r.data_detail || '-'}</Item>
        <Item label="จุดประสงค์" full>{[r.purpose_category_name, r.purpose_detail].filter(Boolean).join(': ')}</Item>
        <Item label="ช่วงข้อมูล">{fmtDate(r.period_from)} ถึง {fmtDate(r.period_to)}</Item>
        <Item label="รูปแบบไฟล์">{r.format || '-'}</Item>
        <Item label="ความเร่งด่วน"><UrgencyPill name={r.urgency_name} /></Item>
        <Item label="อีเมลรับข้อมูล">{r.email ? <a href={`mailto:${r.email}`} style={{ color: 'var(--accent)', textDecoration: 'underline' }}>{r.email}</a> : '-'}</Item>
        {r.assigned_to_name?.trim() && <Item label="ผู้จัดทำ">{r.assigned_to_name}</Item>}
        <Item label="ยื่นเมื่อ">{fmtDateTime(r.created_at)}</Item>
      </dl>
    </div>
  )
}

export function FileList({ r, kind, title }: { r: StatRequest; kind: 'sample' | 'result'; title: string }) {
  const list = (r.files ?? []).filter(f => f.kind === kind)
  if (!list.length) return null
  return (
    <>
      <h3>{title}</h3>
      <ul className={s.files}>{list.map(f => <li key={f.id}><a href={withBase(`/api/v1/medical-stat/${r.id}/files/${f.id}`)}><DownloadOutlined />{f.original_name}</a></li>)}</ul>
    </>
  )
}

/** ผลพิจารณา PDPA: ฟิลด์ที่ห้ามส่ง + หมายเหตุ */
export function PdpaNotice({ r }: { r: StatRequest }) {
  const fields = r.restricted_fields ?? []
  return (
    <>
      {r.status === 'rejected' && <Alert type="error" showIcon style={{ marginTop: 16 }} title="ไม่อนุมัติคำขอนี้" description={r.review_note || undefined} />}
      {r.review_type === 'partial' && fields.length > 0 && (
        <Alert type="warning" showIcon style={{ marginTop: 16 }} title="ฟิลด์ที่ห้ามส่งตาม PDPA"
          description={<ul style={{ margin: 0, paddingLeft: 18 }}>{fields.map(f => <li key={f.id}><b>{f.field_name}</b>{f.note ? ` (${f.note})` : ''}</li>)}</ul>} />
      )}
      {r.review_type === 'full' && <Alert type="success" showIcon style={{ marginTop: 16 }} title="อนุมัติให้ส่งได้ทุกฟิลด์" />}
      {r.review_note && r.status !== 'rejected' && <Alert type="info" showIcon style={{ marginTop: 12 }} title="หมายเหตุจากหัวหน้ากลุ่มงาน" description={r.review_note} />}
      {r.status === 'delivered' && r.delivered_note && <Alert type="success" showIcon style={{ marginTop: 12 }} title={`ส่งมอบแล้ว ${fmtDateTime(r.delivered_at)}`} description={r.delivered_note} />}
    </>
  )
}

export function History({ r }: { r: StatRequest }) {
  if (!r.history?.length) return null
  return (
    <>
      <h3>ประวัติการดำเนินการ</h3>
      <ol className={s.hist}>
        {r.history.map(h => (
          <li key={h.id}><b>{h.action}</b><span className={s.sub}>{h.actor_name?.trim() || '-'} · {fmtDateTime(h.created_at)}</span>{h.note && <div>{h.note}</div>}</li>
        ))}
      </ol>
    </>
  )
}
