'use client'
// ระบบขอพัฒนาระบบ — ส่วนที่หน้าผู้ขอ (/information-technology/dev-request) และหลังบ้าน (/manage) ใช้ร่วมกัน
import React, { useState } from 'react'
import { Alert, App, Button, Descriptions, Empty, Popconfirm, Progress, Tag, Timeline, Upload, theme } from 'antd'
import type { ThemeConfig, UploadProps } from 'antd'
import {
  DeleteOutlined, FileExcelOutlined, FileOutlined, FileImageOutlined, FilePdfOutlined, FilePptOutlined, FileWordOutlined, UploadOutlined,
} from '@ant-design/icons'
import { PlanView, type DevTask } from './gantt'
import s from '@/app/components/board/board.module.css'

export const API = '/api/v1/it/dev-requests'

/** ชุดสีของหน้าขอพัฒนาระบบทุกหน้า — โหมดมืดใช้เขียวสว่างกับเส้น/ลิงก์ และเขียวเข้มพอสำหรับตัวหนังสือขาวบนปุ่ม (เขียว #006a5a จมไปกับพื้นมืด) */
export const devTheme = (dark: boolean): ThemeConfig => {
  const solid = dark ? '#0f766e' : '#006a5a'
  const filled = { colorPrimary: solid, colorPrimaryHover: dark ? '#0b7f75' : '#00574a', colorPrimaryActive: dark ? '#115e59' : '#00463c' }
  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      borderRadius: 8, colorPrimary: dark ? '#2dd4bf' : '#006a5a',
      colorText: dark ? '#f1f5f9' : '#0f172a', colorTextDescription: dark ? '#cbd5e1' : '#475569', colorTextPlaceholder: dark ? '#a9b8cc' : '#5b6b80',
      colorBorder: dark ? '#7b8ca3' : '#64748b',
      ...(dark ? { colorBgContainer: '#111c30', colorBgElevated: '#1e293b', colorLink: '#5eead4', colorLinkHover: '#99f6e4', colorError: '#f87171' } : {}),
    },
    components: {
      Button: { ...filled, ...(dark ? { colorError: '#f87171' } : {}) },
      DatePicker: filled,
      Segmented: { itemSelectedBg: solid, itemSelectedColor: '#ffffff', trackBg: dark ? '#0b1324' : '#dfe7ee', itemColor: dark ? '#cbd5e1' : '#334155', itemHoverColor: dark ? '#ffffff' : '#0f172a', trackPadding: 3 },
    },
  }
}
export const ACCEPT = '.doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf'
export const ACCEPT_EXT = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf']
export const MAX_BYTES = 10 * 1024 * 1024
export const MAX_FILES = 10

export type Status = 'pending' | 'reviewing' | 'approved' | 'in_progress' | 'testing' | 'done' | 'rejected' | 'cancelled'
export type ReqType = 'new' | 'improve' | 'report' | 'other'
export type Priority = 'low' | 'normal' | 'high' | 'urgent'

export const STATUS: Record<Status, { label: string; color: string }> = {
  pending: { label: 'รอพิจารณา', color: '#64748b' },
  reviewing: { label: 'กำลังพิจารณา', color: '#0891b2' },
  approved: { label: 'อนุมัติ รอคิวพัฒนา', color: '#6366f1' },
  in_progress: { label: 'กำลังพัฒนา', color: '#d97706' },
  testing: { label: 'ทดสอบ/ตรวจรับ', color: '#7c3aed' },
  done: { label: 'ส่งมอบแล้ว', color: '#16a34a' },
  rejected: { label: 'ไม่อนุมัติ', color: '#dc2626' },
  cancelled: { label: 'ผู้ขอยกเลิก', color: '#94a3b8' },
}
export const STATUS_ORDER: Status[] = ['pending', 'reviewing', 'approved', 'in_progress', 'testing', 'done', 'rejected', 'cancelled']
/** ขั้นตอนหลัก (ใช้แสดงแถบขั้นตอน) */
export const FLOW: Status[] = ['pending', 'reviewing', 'approved', 'in_progress', 'testing', 'done']

/** ประเภทที่ยื่นใหม่ได้ — รายงาน/ข้อมูลมีระบบขอข้อมูลแยกต่างหาก · ป้าย report/other คงไว้แสดงคำขอเก่า */
export const NEW_TYPES: ReqType[] = ['new', 'improve']
export const TYPE: Record<ReqType, { label: string; hint: string }> = {
  new: { label: 'ระบบใหม่', hint: 'ยังไม่มีระบบนี้ ต้องการให้สร้างขึ้นใหม่' },
  improve: { label: 'ปรับปรุง/แก้ไขระบบเดิม', hint: 'เพิ่มหรือแก้ไขความสามารถของระบบที่ใช้อยู่' },
  report: { label: 'รายงาน/ข้อมูล', hint: 'ต้องการรายงาน หน้าสรุป หรือดึงข้อมูล' },
  other: { label: 'อื่น ๆ', hint: 'ความต้องการด้านระบบอื่น ๆ' },
}
export const PRIORITY: Record<Priority, { label: string; color: string }> = {
  low: { label: 'ต่ำ', color: 'default' },
  normal: { label: 'ปกติ', color: 'blue' },
  high: { label: 'สูง', color: 'orange' },
  urgent: { label: 'เร่งด่วน', color: 'red' },
}

export type TechKind = 'dict' | 'dfd' | 'erd'
export const TECH_EXT = [...ACCEPT_EXT, 'png', 'jpg', 'jpeg', 'drawio', 'sql']
const isTech = (k: string) => k === 'dict' || k === 'dfd' || k === 'erd'
export interface DevFile { id: number; kind: 'request' | 'staff' | TechKind; original_name: string; mime: string; size_bytes: number; uploaded_at: string; uploaded_by: number | null; uploaded_by_name: string | null }
export interface DevHistory { id: number; action: string; note: string | null; created_at: string; actor_name: string | null; to_status: Status | null }
export interface DevListItem {
  id: number; request_no: string; title: string; request_type: ReqType; status: Status; priority: Priority; progress: number
  expected_date: string | null; planned_finish: string | null; created_at: string; updated_at: string; finished_at: string | null
  requester_name: string; requester_department: string | null; assigned_name: string | null; file_count: number
}
export interface DevDetail extends DevListItem {
  requester_id: number; system_name: string | null; detail: string; benefit: string | null; users_scope: string | null
  contact_phone: string | null; assigned_to: number | null; planned_start: string | null
  note_to_requester: string | null; internal_note?: string | null
  repo_name?: string | null; repo_url?: string | null; db_name?: string | null; db_type?: string | null; tech_note?: string | null // เฉพาะ IT
  files: DevFile[]; history: DevHistory[]; tasks: DevTask[]
  can: { manage: boolean; cancel: boolean; upload: boolean; plan?: boolean; assign?: boolean }
}

export const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '–')
export const fmtDateTime = (v?: string | null) =>
  v ? new Date(v).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''
const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const fileIcon = (mime: string) => {
  if (mime.startsWith('image/')) return <FileImageOutlined style={{ color: '#0891b2' }} />
  if (mime === 'application/pdf') return <FilePdfOutlined style={{ color: '#dc2626' }} />
  if (mime.includes('word')) return <FileWordOutlined style={{ color: '#2563eb' }} />
  if (mime.includes('sheet') || mime.includes('excel')) return <FileExcelOutlined style={{ color: '#16a34a' }} />
  if (mime.includes('presentation') || mime.includes('powerpoint')) return <FilePptOutlined style={{ color: '#ea580c' }} />
  return <FileOutlined />
}
/** ตรวจไฟล์ก่อนส่ง · คืนข้อความผิดพลาด หรือ null */
export const checkFile = (f: File, tech = false) => {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? ''
  if (tech && !TECH_EXT.includes(ext)) return `${f.name}: รองรับรูปภาพ (PNG/JPG), PDF, Word, Excel, PowerPoint, draw.io และ SQL`
  if (!tech && !ACCEPT_EXT.includes(ext)) return `${f.name}: รองรับเฉพาะ Word, Excel, PowerPoint และ PDF`
  if (f.size > MAX_BYTES) return `${f.name}: ไฟล์ใหญ่เกิน 10MB`
  return null
}

export const StatusTag = ({ status }: { status: Status }) => (
  <Tag style={{ margin: 0, borderRadius: 999, border: 0, fontWeight: 600, color: '#fff', background: STATUS[status]?.color ?? '#64748b' }}>
    {STATUS[status]?.label ?? status}
  </Tag>
)

export async function readJson<T>(res: Response): Promise<T> {
  const j = await res.json().catch(() => ({}))
  if (!res.ok || !j.success) throw new Error(j.message || 'ทำรายการไม่สำเร็จ')
  return j.data as T
}
export const fetchDetail = (id: number) => fetch(`${API}/${id}`, { cache: 'no-store' }).then(r => readJson<DevDetail>(r))

/** แถบขั้นตอน: ยื่น → พิจารณา → อนุมัติ → พัฒนา → ทดสอบ → ส่งมอบ */
export function FlowBar({ status }: { status: Status }) {
  const at = FLOW.indexOf(status)
  if (at < 0) {
    return <Alert type={status === 'rejected' ? 'error' : 'info'} showIcon title={status === 'rejected' ? 'คำขอนี้ไม่ได้รับอนุมัติ' : 'ผู้ขอยกเลิกคำขอนี้แล้ว'} />
  }
  return (
    <ol style={{ display: 'grid', gridTemplateColumns: `repeat(${FLOW.length}, 1fr)`, gap: 4, listStyle: 'none', padding: 0, margin: 0 }} aria-label="ขั้นตอนคำขอ">
      {FLOW.map((st, i) => (
        <li key={st} aria-current={i === at ? 'step' : undefined} style={{ textAlign: 'center', fontSize: 11.5, lineHeight: 1.3, color: i <= at ? 'var(--app-text)' : 'var(--app-text-3)', fontWeight: i === at ? 700 : 400 }}>
          <span style={{ display: 'block', height: 6, borderRadius: 999, marginBottom: 6, background: i <= at ? STATUS[status].color : 'var(--app-border-strong)' }} />
          {STATUS[st].label}
        </li>
      ))}
    </ol>
  )
}

/** รายการไฟล์ + ปุ่มแนบ/ลบ */
export function FileSection({ title, files, detail, kind, onChanged, viewerId }: {
  title: string; files: DevFile[]; detail: DevDetail; kind: DevFile['kind']
  onChanged: () => Promise<void>; viewerId: number | null
}) {
  const { message } = App.useApp()
  const [uploading, setUploading] = useState(0)
  const staffSide = kind === 'staff'
  const tech = isTech(kind)
  const canUpload = tech ? !!detail.can.plan : staffSide ? detail.can.manage : detail.can.upload && (!detail.can.manage || detail.requester_id === viewerId)
  const canDelete = (f: DevFile) =>
    tech ? !!detail.can.plan : detail.can.manage || (f.kind === 'request' && detail.can.upload && f.uploaded_by === viewerId && files.length > 1)

  const uploadProps: UploadProps = {
    accept: tech ? TECH_EXT.map(x => `.${x}`).join(',') : ACCEPT, multiple: true, showUploadList: false,
    beforeUpload: file => {
      const e = checkFile(file, tech)
      if (e) { message.error(e); return Upload.LIST_IGNORE }
      return true
    },
    customRequest: async ({ file, onSuccess, onError }) => {
      setUploading(n => n + 1)
      try {
        const fd = new FormData()
        fd.append('file', file as File)
        fd.append('kind', kind)
        await readJson(await fetch(`${API}/${detail.id}/files`, { method: 'POST', body: fd }))
        await onChanged()
        message.success(`แนบ ${(file as File).name} แล้ว`)
        onSuccess?.({})
      } catch (e) {
        message.error(`${(file as File).name}: ${(e as Error).message}`)
        onError?.(e as Error)
      } finally {
        setUploading(n => n - 1)
      }
    },
  }
  const remove = async (f: DevFile) => {
    try {
      await readJson(await fetch(`${API}/${detail.id}/files/${f.id}`, { method: 'DELETE' }))
      await onChanged()
      message.success(`ลบ ${f.original_name} แล้ว`)
    } catch (e) {
      message.error((e as Error).message)
    }
  }

  if (!files.length && !canUpload && !tech) return null
  return (
    <div style={{ marginTop: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span className={s.fieldLabel} style={{ margin: 0 }}>{title} ({files.length})</span>
        {canUpload && (
          <Upload {...uploadProps}>
            <Button size="small" icon={<UploadOutlined />} loading={uploading > 0}>{uploading > 0 ? `กำลังแนบ ${uploading} ไฟล์` : 'แนบเอกสาร'}</Button>
          </Upload>
        )}
      </div>
      {files.length > 0 ? (
        <ul className={s.fileList}>
          {files.map(f => (
            <li key={f.id} className={s.fileItem}>
              <span style={{ fontSize: 18 }}>{fileIcon(f.mime)}</span>
              <span className={s.fileName}>
                <a href={`${API}/${detail.id}/files/${f.id}`} target="_blank" rel="noopener noreferrer" title={f.original_name}>{f.original_name}</a>
                <span className={s.fileMeta}>{fmtSize(f.size_bytes)} {fmtDateTime(f.uploaded_at)}{f.uploaded_by_name ? ` ${f.uploaded_by_name}` : ''}</span>
              </span>
              {canDelete(f) && (
                <Popconfirm title={`ลบ ${f.original_name}?`} okText="ลบไฟล์" cancelText="ไม่ลบ" okButtonProps={{ danger: true }} onConfirm={() => remove(f)}>
                  <Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label={`ลบ ${f.original_name}`} />
                </Popconfirm>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div style={{ fontSize: 13, color: 'var(--app-text-3)', marginTop: 8 }}>ยังไม่มีเอกสาร</div>
      )}
    </div>
  )
}

/** เนื้อหารายละเอียดคำขอ (ใช้ใน Drawer ทั้งสองหน้า) */
export function DetailBody({ d, onChanged, viewerId }: { d: DevDetail; onChanged: () => Promise<void>; viewerId: number | null }) {
  const reqFiles = d.files.filter(f => f.kind === 'request')
  const staffFiles = d.files.filter(f => f.kind === 'staff')
  return (
    <>
      <FlowBar status={d.status} />
      {d.note_to_requester && (
        <Alert style={{ marginTop: 16 }} type={d.status === 'rejected' ? 'error' : 'info'} showIcon title="ข้อความจากงานคอมพิวเตอร์" description={<span style={{ whiteSpace: 'pre-wrap' }}>{d.note_to_requester}</span>} />
      )}
      {['approved', 'in_progress', 'testing', 'done'].includes(d.status) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}>
          <span style={{ fontSize: 13, color: 'var(--app-text-2)', whiteSpace: 'nowrap' }}>ความคืบหน้า</span>
          <Progress percent={d.progress} strokeColor={STATUS[d.status].color} style={{ margin: 0, flex: 1 }} />
        </div>
      )}
      {d.tasks?.length > 0 && (
        <section style={{ marginTop: 20 }} aria-label="แผนการพัฒนา">
          <div className={s.fieldLabel}>แผนการพัฒนา (อัปเดตโดยผู้พัฒนา)</div>
          <PlanView tasks={d.tasks} />
        </section>
      )}
      <Descriptions column={1} size="small" bordered style={{ marginTop: 16 }} styles={{ label: { width: 150 } }}>
        <Descriptions.Item label="เลขที่คำขอ">{d.request_no}</Descriptions.Item>
        <Descriptions.Item label="ประเภท">{TYPE[d.request_type]?.label ?? d.request_type}</Descriptions.Item>
        {d.system_name && <Descriptions.Item label="ระบบเดิม">{d.system_name}</Descriptions.Item>}
        <Descriptions.Item label="ผู้ขอ">{d.requester_name}{d.requester_department ? ` (${d.requester_department})` : ''}</Descriptions.Item>
        {d.contact_phone && <Descriptions.Item label="เบอร์ติดต่อ">{d.contact_phone}</Descriptions.Item>}
        <Descriptions.Item label="ยื่นเมื่อ">{fmtDateTime(d.created_at)}</Descriptions.Item>
        <Descriptions.Item label="ต้องการใช้งาน">{fmtDate(d.expected_date)}</Descriptions.Item>
        <Descriptions.Item label="ความเร่งด่วน"><Tag color={PRIORITY[d.priority]?.color}>{PRIORITY[d.priority]?.label}</Tag></Descriptions.Item>
        <Descriptions.Item label="ผู้รับผิดชอบ">{d.assigned_name ?? '–'}</Descriptions.Item>
        {(d.planned_start || d.planned_finish) && (
          <Descriptions.Item label="กำหนดการ">{fmtDate(d.planned_start)} ถึง {fmtDate(d.planned_finish)}</Descriptions.Item>
        )}
        {d.finished_at && <Descriptions.Item label="ส่งมอบเมื่อ">{fmtDateTime(d.finished_at)}</Descriptions.Item>}
      </Descriptions>

      <div className={s.fieldLabel} style={{ marginTop: 20 }}>รายละเอียดความต้องการ</div>
      <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.7 }}>{d.detail}</div>
      {d.benefit && (<>
        <div className={s.fieldLabel} style={{ marginTop: 16 }}>เหตุผลและประโยชน์ที่คาดว่าจะได้รับ</div>
        <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.7 }}>{d.benefit}</div>
      </>)}
      {d.users_scope && (<>
        <div className={s.fieldLabel} style={{ marginTop: 16 }}>ผู้ใช้งาน/หน่วยงานที่ใช้ระบบ</div>
        <div style={{ fontSize: 14 }}>{d.users_scope}</div>
      </>)}

      <FileSection title="เอกสารประกอบคำขอ" files={reqFiles} detail={d} kind="request" onChanged={onChanged} viewerId={viewerId} />
      <FileSection title="เอกสารจากงานคอมพิวเตอร์" files={staffFiles} detail={d} kind="staff" onChanged={onChanged} viewerId={viewerId} />

      <div className={s.fieldLabel} style={{ marginTop: 24 }}>ประวัติการดำเนินการ</div>
      {d.history.length ? (
        <Timeline
          style={{ marginTop: 12 }}
          items={[...d.history].reverse().map(h => ({
            color: h.to_status ? STATUS[h.to_status]?.color : 'gray',
            content: (
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{h.action}</div>
                {h.note && <div style={{ fontSize: 13, color: 'var(--app-text-2)', whiteSpace: 'pre-wrap' }}>{h.note}</div>}
                <div style={{ fontSize: 12, color: 'var(--app-text-3)' }}>{fmtDateTime(h.created_at)}{h.actor_name ? ` · ${h.actor_name}` : ''}</div>
              </div>
            ),
          }))}
        />
      ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ยังไม่มีประวัติ" />}
    </>
  )
}
