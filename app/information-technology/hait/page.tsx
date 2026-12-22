'use client'
// HAIT — ความพร้อมเอกสารรายหัวข้อ
// หมวด/หัวข้อ ร้อยละ และสรุปรายหมวด/ภาพรวม มาจาก backend (GET /api/v1/it/hait · ตาราง it_hait_*)
// หน้านี้แสดงผลและส่งค่าที่แก้: ร้อยละ 0–100 + คำอธิบายหลักฐาน (PUT) และเอกสารแนบ (POST/DELETE)
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  App, Alert, Button, ConfigProvider, Drawer, Input, InputNumber, Popconfirm,
  Segmented, Skeleton, Slider, Tooltip, Upload, theme,
} from 'antd'
import type { UploadProps } from 'antd'
import {
  AppstoreOutlined, CodeOutlined, DatabaseOutlined, DeleteOutlined, DesktopOutlined,
  FileExcelOutlined, FileImageOutlined, FileOutlined, FilePdfOutlined, FilePptOutlined,
  FileWordOutlined, HomeOutlined, LinkOutlined, MedicineBoxOutlined, PaperClipOutlined,
  PartitionOutlined, ReloadOutlined, SafetyOutlined, SearchOutlined, UploadOutlined, WarningOutlined,
} from '@ant-design/icons'
import Link from 'next/link'
import Navbar from '../../components/Navbar'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import { useThemeMode } from '@/app/components/ThemeProvider'
import s from '@/app/components/board/board.module.css'

// ── ชนิดข้อมูลจาก API ──────────────────────────────────────────────────────
type Status = 'not_started' | 'in_progress' | 'done'
interface Summary {
  topics: number; percent: number; done: number; in_progress: number; not_started: number
  files: number; topics_without_files: number; last_updated_at?: string | null
}
interface HaitFile { id: number; original_name: string; mime: string; size_bytes: number; uploaded_at: string; uploaded_by_name: string | null }
interface Topic {
  key: string; no: string; title: string; description: string | null
  linked_page: string | null; linked_label: string | null
  progress: number; status: Status; status_label: string
  detail: string | null; updated_at: string | null; updated_by_name: string | null
  files: HaitFile[]
}
interface Section {
  code: string; no_label: string; title: string; subtitle: string | null; color: string
  icon: string | null; document_count: string | null; summary: Summary; items: Topic[]
}
interface HaitData { summary: Summary; sections: Section[] }

const API = '/api/v1/it/hait'
const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx'

const STATUS_COLOR: Record<Status, string> = {
  not_started: 'var(--app-text-3)',
  in_progress: '#d97706',
  done: '#16a34a',
}
const ICONS: Record<string, React.ReactNode> = {
  PartitionOutlined: <PartitionOutlined />, WarningOutlined: <WarningOutlined />, SafetyOutlined: <SafetyOutlined />,
  AppstoreOutlined: <AppstoreOutlined />, MedicineBoxOutlined: <MedicineBoxOutlined />, CodeOutlined: <CodeOutlined />,
  DatabaseOutlined: <DatabaseOutlined />,
}

type Filter = 'all' | Status | 'no_files'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'ทั้งหมด' },
  { value: 'not_started', label: 'ยังไม่เริ่ม' },
  { value: 'in_progress', label: 'กำลังดำเนินการ' },
  { value: 'done', label: 'เสร็จสมบูรณ์' },
  { value: 'no_files', label: 'ยังไม่มีเอกสารแนบ' },
]

const fmtPct = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
const fmtDate = (v?: string | null) =>
  v ? new Date(v).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''
const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const fileIcon = (mime: string) => {
  if (mime === 'application/pdf') return <FilePdfOutlined style={{ color: '#dc2626' }} />
  if (mime.startsWith('image/')) return <FileImageOutlined style={{ color: '#0891b2' }} />
  if (mime.includes('word')) return <FileWordOutlined style={{ color: '#2563eb' }} />
  if (mime.includes('sheet') || mime.includes('excel')) return <FileExcelOutlined style={{ color: '#16a34a' }} />
  if (mime.includes('presentation') || mime.includes('powerpoint')) return <FilePptOutlined style={{ color: '#ea580c' }} />
  return <FileOutlined />
}

// ── ชั้นแฟ้ม ────────────────────────────────────────────────────────────────
function Shelf({ sections, active, onToggle }: { sections: Section[]; active: string | null; onToggle: (code: string) => void }) {
  return (
    <div className={s.shelf} role="group" aria-label="ร้อยละรายหมวด (กดเพื่อดูเฉพาะหมวด)">
      {sections.map(sec => (
        <Tooltip key={sec.code} title={`${sec.no_label} ${sec.title}`}>
          <button
            type="button"
            className={s.spine}
            aria-pressed={active === sec.code}
            aria-label={`${sec.no_label} ${sec.title} ร้อยละ ${fmtPct(sec.summary.percent)}`}
            onClick={() => onToggle(sec.code)}
            style={{ ['--spine-color' as string]: sec.color }}
          >
            <span className={s.spinePct}>{fmtPct(sec.summary.percent)}%</span>
            <span className={s.spineBody} style={{ height: 168 }}>
              <span className={s.spineFill} style={{ height: `${sec.summary.percent}%`, background: sec.color }} />
              <span className={s.spineLabel} aria-hidden>{sec.code}</span>
            </span>
          </button>
        </Tooltip>
      ))}
    </div>
  )
}

// ── แถวหัวข้อ ──────────────────────────────────────────────────────────────
function TopicRow({ t, onOpen }: { t: Topic; onOpen: () => void }) {
  const color = STATUS_COLOR[t.status]
  return (
    <button type="button" className={s.row} onClick={onOpen}>
      <span className={s.rowNo}>{t.no}</span>
      <span className={s.rowTitle}>
        {t.title}
        <span className={s.rowSub}>
          {t.status_label}{t.updated_at ? ` แก้ไขล่าสุด ${fmtDate(t.updated_at)}` : ''}
        </span>
      </span>
      <span className={s.bar} aria-hidden>
        <span className={s.barFill} style={{ width: `${t.progress}%`, background: color, display: 'block' }} />
      </span>
      <span className={s.rowPct} style={{ color: t.progress ? color : 'var(--app-text-3)' }}>{t.progress}%</span>
      <span className={`${s.rowFiles} ${t.files.length ? '' : s.rowFilesNone}`} aria-label={`เอกสารแนบ ${t.files.length} ไฟล์`}>
        <PaperClipOutlined /> {t.files.length}
      </span>
    </button>
  )
}

// ── Drawer แก้ไขหัวข้อ ─────────────────────────────────────────────────────
interface Draft { pct: number; detail: string }
function TopicDrawer({ topic, section, draft, setDraft, onClose, onChanged }: {
  topic: Topic | null; section: Section | null
  draft: Draft; setDraft: (d: Draft) => void
  onClose: () => void; onChanged: () => Promise<void>
}) {
  const { message, modal } = App.useApp()
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(0)
  const { pct, detail } = draft
  const setPct = (v: number) => setDraft({ ...draft, pct: v })
  const setDetail = (v: string) => setDraft({ ...draft, detail: v })

  const dirty = !!topic && (pct !== topic.progress || detail.trim() !== (topic.detail ?? '').trim())

  const close = () => {
    if (!dirty) return onClose()
    modal.confirm({
      title: 'ยังไม่ได้บันทึกความคืบหน้า',
      content: 'ปิดตอนนี้ ร้อยละและคำอธิบายที่แก้จะหายไป',
      okText: 'ปิดโดยไม่บันทึก', cancelText: 'กลับไปแก้ต่อ', okButtonProps: { danger: true },
      onOk: onClose,
    })
  }

  const save = async () => {
    if (!topic) return
    setSaving(true)
    try {
      const res = await fetch(`${API}/items/${topic.key}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ progress: pct, detail }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.success) throw new Error(j.message || 'บันทึกไม่สำเร็จ')
      await onChanged()
      message.success(`บันทึกข้อ ${topic.no} แล้ว (${pct}%)`)
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const uploadProps: UploadProps = {
    accept: ACCEPT, multiple: true, showUploadList: false,
    beforeUpload: file => {
      if (file.size > MAX_BYTES) {
        message.error(`${file.name} ใหญ่เกิน 10MB`)
        return Upload.LIST_IGNORE
      }
      return true
    },
    customRequest: async ({ file, onSuccess, onError }) => {
      if (!topic) return
      setUploading(n => n + 1)
      try {
        const fd = new FormData()
        fd.append('file', file as File)
        const res = await fetch(`${API}/items/${topic.key}/files`, { method: 'POST', body: fd })
        const j = await res.json().catch(() => ({}))
        if (!res.ok || !j.success) throw new Error(j.message || 'แนบไฟล์ไม่สำเร็จ')
        await onChanged()
        message.success(`แนบ ${(file as File).name} แล้ว`)
        onSuccess?.(j)
      } catch (e) {
        message.error(`${(file as File).name}: ${(e as Error).message}`)
        onError?.(e as Error)
      } finally {
        setUploading(n => n - 1)
      }
    },
  }

  const removeFile = async (f: HaitFile) => {
    try {
      const res = await fetch(`${API}/files/${f.id}`, { method: 'DELETE' })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.success) throw new Error(j.message || 'ลบไฟล์ไม่สำเร็จ')
      await onChanged()
      message.success(`ลบ ${f.original_name} แล้ว`)
    } catch (e) {
      message.error((e as Error).message)
    }
  }

  const color = pct >= 100 ? STATUS_COLOR.done : pct > 0 ? STATUS_COLOR.in_progress : STATUS_COLOR.not_started

  return (
    <Drawer
      open={!!topic}
      onClose={close}
      size={560}
      title={topic ? <span><span style={{ color: section?.color, marginRight: 10 }}>{topic.no}</span>{topic.title}</span> : null}
      footer={topic && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 12, color: 'var(--app-text-3)' }}>
            {topic.updated_at ? `แก้ไขล่าสุด ${fmtDate(topic.updated_at)}${topic.updated_by_name ? ` โดย ${topic.updated_by_name}` : ''}` : 'ยังไม่เคยบันทึก'}
          </span>
          <span style={{ display: 'flex', gap: 8 }}>
            <Button onClick={close}>ปิด</Button>
            <Button type="primary" onClick={save} loading={saving} disabled={!dirty}>บันทึกความคืบหน้า</Button>
          </span>
        </div>
      )}
    >
      {topic && (
        <>
          {topic.description && <p className={s.drawerDesc}>{topic.description}</p>}

          <label className={s.fieldLabel} htmlFor="hait-pct">ร้อยละความคืบหน้าของเอกสาร</label>
          <div className={s.pctEditor}>
            <span className={s.pctBig} style={{ color }}>{pct}%</span>
            <Slider style={{ flex: 1 }} min={0} max={100} step={5} value={pct} onChange={v => setPct(v)} tooltip={{ formatter: v => `${v}%` }} />
            <InputNumber id="hait-pct" min={0} max={100} precision={0} value={pct} onChange={v => setPct(Math.max(0, Math.min(100, Number(v ?? 0))))} style={{ width: 76 }} suffix="%" />
          </div>
          <div className={s.quick}>
            {[0, 25, 50, 75, 100].map(v => (
              <Button key={v} size="small" type={pct === v ? 'primary' : 'default'} onClick={() => setPct(v)}>{v}%</Button>
            ))}
          </div>

          <label className={s.fieldLabel} htmlFor="hait-detail">คำอธิบายหลักฐาน และสิ่งที่ยังขาด</label>
          <Input.TextArea
            id="hait-detail" value={detail} onChange={e => setDetail(e.target.value)}
            autoSize={{ minRows: 4, maxRows: 10 }} maxLength={5000} showCount
            placeholder="เช่น มีแผนฉบับร่างแล้ว รออนุมัติจากผู้อำนวยการ"
            style={{ marginBottom: 24 }}
          />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span className={s.fieldLabel} style={{ margin: 0 }}>เอกสารแนบ ({topic.files.length})</span>
            <Upload {...uploadProps}>
              <Button icon={<UploadOutlined />} loading={uploading > 0}>{uploading > 0 ? `กำลังแนบ ${uploading} ไฟล์` : 'แนบเอกสาร'}</Button>
            </Upload>
          </div>
          <div style={{ fontSize: 12, color: 'var(--app-text-3)', marginTop: 6 }}>PDF, รูปภาพ, Word, Excel, PowerPoint ไฟล์ละไม่เกิน 10MB</div>
          {topic.files.length > 0 ? (
            <ul className={s.fileList}>
              {topic.files.map(f => (
                <li key={f.id} className={s.fileItem}>
                  <span style={{ fontSize: 18 }}>{fileIcon(f.mime)}</span>
                  <span className={s.fileName}>
                    <a href={`${API}/files/${f.id}`} target="_blank" rel="noopener noreferrer" title={f.original_name}>{f.original_name}</a>
                    <span className={s.fileMeta}>{fmtSize(f.size_bytes)} {fmtDate(f.uploaded_at)}{f.uploaded_by_name ? ` ${f.uploaded_by_name}` : ''}</span>
                  </span>
                  <Popconfirm title={`ลบ ${f.original_name}?`} okText="ลบไฟล์" cancelText="ไม่ลบ" okButtonProps={{ danger: true }} onConfirm={() => removeFile(f)}>
                    <Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label={`ลบ ${f.original_name}`} />
                  </Popconfirm>
                </li>
              ))}
            </ul>
          ) : (
            <div className={s.empty} style={{ border: '1px dashed var(--app-border-strong)', borderRadius: 8, marginTop: 10, padding: 20 }}>
              ยังไม่มีเอกสารแนบ แนบไฟล์หลักฐานของหัวข้อนี้ได้จากปุ่มด้านบน
            </div>
          )}

          {topic.linked_page && (
            <Link href={topic.linked_page}>
              <Button icon={<LinkOutlined />} block style={{ marginTop: 20 }}>{topic.linked_label || 'เปิดหน้าที่เกี่ยวข้อง'}</Button>
            </Link>
          )}
        </>
      )}
    </Drawer>
  )
}

// ── หน้า ───────────────────────────────────────────────────────────────────
async function fetchHait(): Promise<{ data: HaitData; error: null } | { data: null; error: string }> {
  try {
    const res = await fetch(API, { cache: 'no-store' })
    const j = await res.json().catch(() => ({}))
    if (res.status === 403) return { data: null, error: 'หน้านี้สำหรับเจ้าหน้าที่ฝ่าย IT เท่านั้น' }
    if (!res.ok || !j.success) return { data: null, error: j.message || 'โหลดข้อมูลไม่สำเร็จ' }
    return { data: j.data, error: null }
  } catch {
    return { data: null, error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' }
  }
}

function HaitPageContent() {
  const [data, setData] = useState<HaitData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [activeSec, setActiveSec] = useState<string | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>({ pct: 0, detail: '' })
  // เปิดหัวข้อ → ร่างเริ่มจากค่าที่บันทึกไว้
  const openTopic = (t: Topic) => { setDraft({ pct: t.progress, detail: t.detail ?? '' }); setOpenKey(t.key) }

  const load = useCallback(() => fetchHait().then(r => {
    if (r.data) { setData(r.data); setError(null) } else setError(r.error)
    setLoading(false)
  }), [])
  useEffect(() => { fetchHait().then(r => {
    if (r.data) setData(r.data); else setError(r.error)
    setLoading(false)
  }) }, [])

  const sum = data?.summary
  const q = query.trim().toLowerCase()
  const visible = useMemo(() => (data?.sections ?? [])
    .filter(sec => !activeSec || sec.code === activeSec)
    .map(sec => ({
      sec,
      items: sec.items.filter(t =>
        (filter === 'all' || (filter === 'no_files' ? t.files.length === 0 : t.status === filter)) &&
        (!q || t.no.includes(q) || t.title.toLowerCase().includes(q) || (t.detail ?? '').toLowerCase().includes(q))),
    }))
    .filter(g => g.items.length > 0), [data, activeSec, filter, q])

  let open: { topic: Topic; section: Section } | null = null
  for (const sec of data?.sections ?? []) {
    const t = sec.items.find(i => i.key === openKey)
    if (t) { open = { topic: t, section: sec }; break }
  }

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text">
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1200, margin: '0 auto' }}>
        <Breadcrumb
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { href: '/information-technology', title: <><DesktopOutlined /> งานคอมพิวเตอร์ฯ</> },
            { title: 'HAIT' },
          ]}
          className="mb-6"
        />

        {error && (
          <Alert type="error" showIcon title={error} style={{ marginBottom: 20 }}
            action={<Button size="small" icon={<ReloadOutlined />} onClick={() => { setLoading(true); load() }}>ลองใหม่</Button>} />
        )}

        {loading && !data ? (
          <Skeleton active paragraph={{ rows: 10 }} />
        ) : data && sum ? (
          <>
            <section className={s.hero} aria-labelledby="hait-title">
              <div>
                <h1 id="hait-title" className={s.heroTitle}>ความพร้อมเอกสาร HAIT</h1>
                <div className={s.bigPct}>{fmtPct(sum.percent)}<small>%</small></div>
                <p className={s.heroLead}>
                  เฉลี่ยจาก {sum.topics} หัวข้อใน {data.sections.length} หมวดตามเกณฑ์ของสมาคมเวชสารสนเทศไทย
                  {sum.last_updated_at ? ` แก้ไขล่าสุด ${fmtDate(sum.last_updated_at)}` : ' ยังไม่มีการบันทึกความคืบหน้า'}
                </p>
                <div className={s.counts}>
                  <span className={s.count}><span className={s.dot} style={{ background: '#4ade80' }} /><b>{sum.done}</b> เสร็จสมบูรณ์</span>
                  <span className={s.count}><span className={s.dot} style={{ background: '#fbbf24' }} /><b>{sum.in_progress}</b> กำลังดำเนินการ</span>
                  <span className={s.count}><span className={s.dot} style={{ background: 'rgba(255,255,255,.55)' }} /><b>{sum.not_started}</b> ยังไม่เริ่ม</span>
                  <span className={s.count}><PaperClipOutlined /><b>{sum.files}</b> ไฟล์แนบ</span>
                </div>
              </div>
              <Shelf sections={data.sections} active={activeSec} onToggle={c => setActiveSec(p => (p === c ? null : c))} />
            </section>

            <div className={s.toolbar}>
              <div className={s.segWrap}>
              <Segmented<Filter>
                value={filter}
                onChange={setFilter}
                options={FILTERS.map(f => ({
                  value: f.value,
                  label: f.value === 'no_files' ? `${f.label} (${sum.topics_without_files})` : f.label,
                }))}
              />
              </div>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {activeSec && <Button type="link" onClick={() => setActiveSec(null)}>แสดงทุกหมวด</Button>}
                <Input allowClear prefix={<SearchOutlined />} placeholder="ค้นหาเลขข้อหรือชื่อหัวข้อ" value={query} onChange={e => setQuery(e.target.value)} style={{ width: 260 }} />
              </span>
            </div>

            {visible.length === 0 && (
              <div className={`${s.rows} ${s.empty}`}>ไม่มีหัวข้อที่ตรงกับตัวกรองนี้ ลองเลือก “ทั้งหมด” หรือล้างคำค้นหา</div>
            )}

            {visible.map(({ sec, items }) => (
              <section key={sec.code} className={s.group} style={{ ['--sec-color' as string]: sec.color }} aria-labelledby={`hait-sec-${sec.code}`}>
                <div className={s.groupHead}>
                  <span className={s.groupNo}>{sec.icon && ICONS[sec.icon]} {sec.no_label}</span>
                  <h2 id={`hait-sec-${sec.code}`} className={s.groupTitle}>{sec.title}</h2>
                  <span className={s.groupMeta}>
                    เสร็จ {sec.summary.done}/{sec.summary.topics} หัวข้อ <b>{fmtPct(sec.summary.percent)}%</b>
                  </span>
                </div>
                <div className={s.rows}>
                  {items.map(t => <TopicRow key={t.key} t={t} onOpen={() => openTopic(t)} />)}
                </div>
              </section>
            ))}
          </>
        ) : null}

        <TopicDrawer topic={open?.topic ?? null} section={open?.section ?? null} draft={draft} setDraft={setDraft} onClose={() => setOpenKey(null)} onChanged={load} />
      </main>
    </div>
  )
}

export default function HaitPage() {
  const { mode } = useThemeMode()
  return (
    <ConfigProvider theme={{ algorithm: mode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm, token: { colorPrimary: '#006a5a', borderRadius: 8 },
      components: {
        Segmented: {
          itemSelectedBg: '#006a5a', itemSelectedColor: '#ffffff',
          trackBg: mode === 'dark' ? '#0b1324' : '#dfe7ee', itemColor: mode === 'dark' ? '#cbd5e1' : '#334155',
          itemHoverColor: mode === 'dark' ? '#ffffff' : '#0f172a', trackPadding: 3,
        },
      } }}>
      <App>
        <HaitPageContent />
      </App>
    </ConfigProvider>
  )
}
