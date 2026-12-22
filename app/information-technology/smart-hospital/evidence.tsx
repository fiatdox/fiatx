'use client'
// Smart Hospital — ไฟล์หลักฐานรายข้อประเมิน (เก็บที่ backend: /api/v1/it/smart-hospital)
// แนบ/ลบแล้วบันทึกทันที ไม่ขึ้นกับปุ่มบันทึกคะแนน (คะแนนยังเก็บใน localStorage)
import React, { useCallback, useEffect, useState } from 'react'
import { App, Button, Drawer, Popconfirm, Upload } from 'antd'
import type { UploadProps } from 'antd'
import {
  DeleteOutlined, FileExcelOutlined, FileImageOutlined, FileOutlined, FilePdfOutlined, FilePptOutlined,
  FileWordOutlined, UploadOutlined,
} from '@ant-design/icons'
import s from '@/app/components/board/board.module.css'
import type { AssessItem, Dimension } from './data'

export interface EvidenceFile { id: number; original_name: string; mime: string; size_bytes: number; uploaded_at: string; uploaded_by_name: string | null }
export type EvidenceMap = Record<string, EvidenceFile[]>

const API = '/api/v1/it/smart-hospital'
const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx'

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

async function fetchEvidence(): Promise<{ data: EvidenceMap; error: null } | { data: null; error: string }> {
  try {
    const res = await fetch(`${API}/files`, { cache: 'no-store' })
    const j = await res.json().catch(() => ({}))
    if (res.status === 403) return { data: null, error: 'ไฟล์หลักฐานดูได้เฉพาะเจ้าหน้าที่ฝ่าย IT' }
    if (!res.ok || !j.success) return { data: null, error: j.message || 'โหลดไฟล์หลักฐานไม่สำเร็จ' }
    return { data: j.data ?? {}, error: null }
  } catch {
    return { data: null, error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ โหลดไฟล์หลักฐานไม่สำเร็จ' }
  }
}

/** ไฟล์หลักฐานทุกข้อ · error = โหลดไม่ได้ (แสดงข้อความแทนปุ่มแนบ) */
export function useEvidence() {
  const [files, setFiles] = useState<EvidenceMap | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    const r = await fetchEvidence()
    setFiles(r.data)
    setError(r.error)
  }, [])
  useEffect(() => {
    let alive = true
    fetchEvidence().then(r => { if (alive) { setFiles(r.data); setError(r.error) } })
    return () => { alive = false }
  }, [])
  return { files, error, reload }
}

/** ลิ้นชักแนบ/เปิด/ลบไฟล์หลักฐานของข้อประเมิน */
export function EvidenceDrawer({ item, dim, files, onClose, onChanged }: {
  item: AssessItem | null; dim: Dimension | null; files: EvidenceFile[]
  onClose: () => void; onChanged: () => Promise<void>
}) {
  const { message } = App.useApp()
  const [uploading, setUploading] = useState(0)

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
      if (!item) return
      setUploading(n => n + 1)
      try {
        const fd = new FormData()
        fd.append('file', file as File)
        const res = await fetch(`${API}/items/${item.key}/files`, { method: 'POST', body: fd })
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

  const removeFile = async (f: EvidenceFile) => {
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

  return (
    <Drawer
      open={!!item}
      onClose={onClose}
      size={520}
      title={item ? <span><span style={{ color: dim?.color, marginRight: 10 }}>{item.no}</span>{item.name}</span> : null}
    >
      {item && (
        <>
          <p className={s.drawerDesc}>
            ด้าน {dim?.no} {dim?.name.replace(/^แบบประเมิน/, '')} ไฟล์ที่แนบจะบันทึกทันที ไม่ต้องกดบันทึกคะแนน
          </p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span className={s.fieldLabel} style={{ margin: 0 }}>ไฟล์หลักฐาน ({files.length})</span>
            <Upload {...uploadProps}>
              <Button type="primary" icon={<UploadOutlined />} loading={uploading > 0}>
                {uploading > 0 ? `กำลังแนบ ${uploading} ไฟล์` : 'แนบไฟล์หลักฐาน'}
              </Button>
            </Upload>
          </div>
          <div style={{ fontSize: 12, color: 'var(--app-text-3)', marginTop: 6 }}>PDF, รูปภาพ, Word, Excel, PowerPoint ไฟล์ละไม่เกิน 10MB ข้อละไม่เกิน 30 ไฟล์</div>
          {files.length > 0 ? (
            <ul className={s.fileList}>
              {files.map(f => (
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
              ยังไม่มีไฟล์หลักฐาน แนบเอกสาร ภาพถ่าย หรือรายงานที่ใช้อ้างอิงคะแนนข้อนี้ได้จากปุ่มด้านบน
            </div>
          )}
        </>
      )}
    </Drawer>
  )
}
