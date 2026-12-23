'use client'
// ระบบขอพัฒนาระบบ — หน้าผู้ขอ: ยื่นคำขอ + แนบเอกสาร (Word/Excel/PowerPoint/PDF) และติดตามคำขอของฉัน
// ข้อมูลทั้งหมดอยู่ที่ backend /api/v1/it/dev-requests (backend ตรวจสิทธิ์และไฟล์)
import React, { useEffect, useState } from 'react'
import Cookies from 'js-cookie'
import {
  Alert, App, Button, ConfigProvider, DatePicker, Drawer, Form, Input, Popconfirm, Progress, Radio, Skeleton, Upload,
} from 'antd'
import type { UploadFile } from 'antd'
import { CodeOutlined, DesktopOutlined, HomeOutlined, InboxOutlined, PlusOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons'
import type { Dayjs } from 'dayjs'
import Navbar from '@/app/components/Navbar'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import { useThemeMode } from '@/app/components/ThemeProvider'
import s from '@/app/components/board/board.module.css'
import {
  ACCEPT, API, DetailBody, MAX_FILES, NEW_TYPES, STATUS, StatusTag, TYPE, checkFile, devTheme, fetchDetail, fmtDate, readJson,
  type DevDetail, type DevListItem, type ReqType,
} from './shared'

const ACTIVE = new Set(['pending', 'reviewing', 'approved', 'in_progress', 'testing'])
const viewerId = () => {
  try { return Number(JSON.parse(Cookies.get('user_data') ?? '{}').id) || null } catch { return null }
}
const fetchMine = () => fetch(`${API}/mine`, { cache: 'no-store' }).then(r => readJson<DevListItem[]>(r))

interface FormValues {
  title: string; request_type: ReqType; system_name?: string; detail: string; benefit?: string
  users_scope?: string; expected_date?: Dayjs; contact_phone?: string
}

// ── ลิ้นชักยื่นคำขอใหม่ ──
function CreateDrawer({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: number) => void }) {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<FormValues>()
  const [files, setFiles] = useState<UploadFile[]>([])
  const [sending, setSending] = useState<string | null>(null)
  const type = Form.useWatch('request_type', form) ?? 'new'
  const dark = useThemeMode().mode === 'dark'

  const close = () => {
    if (!form.isFieldsTouched() && !files.length) return onClose()
    modal.confirm({
      title: 'ยังไม่ได้ส่งคำขอ', content: 'ปิดตอนนี้ ข้อมูลและไฟล์ที่เลือกไว้จะหายไป',
      okText: 'ปิดโดยไม่ส่ง', cancelText: 'กลับไปกรอกต่อ', okButtonProps: { danger: true },
      onOk: () => { form.resetFields(); setFiles([]); onClose() },
    })
  }

  const submit = async () => {
    const v = await form.validateFields().catch(() => null)
    if (!v) return
    if (!files.length) { message.error('กรุณาแนบเอกสารประกอบอย่างน้อย 1 ไฟล์'); return }
    const raw = files.map(f => f.originFileObj as File)
    // ส่งไฟล์แรกพร้อมคำขอ แล้วแนบไฟล์ที่เหลือทีละไฟล์ (เพดาน body ต่อครั้ง 10MB)
    const fd = new FormData()
    fd.append('title', v.title.trim())
    fd.append('request_type', v.request_type)
    fd.append('detail', v.detail.trim())
    if (v.request_type === 'improve' && v.system_name?.trim()) fd.append('system_name', v.system_name.trim())
    if (v.benefit?.trim()) fd.append('benefit', v.benefit.trim())
    if (v.users_scope?.trim()) fd.append('users_scope', v.users_scope.trim())
    if (v.expected_date) fd.append('expected_date', v.expected_date.format('YYYY-MM-DD'))
    if (v.contact_phone?.trim()) fd.append('contact_phone', v.contact_phone.trim())
    fd.append('files', raw[0])
    setSending(`กำลังส่งคำขอ (ไฟล์ 1/${raw.length})`)
    try {
      const created = await readJson<{ id: number; request_no: string }>(await fetch(API, { method: 'POST', body: fd }))
      const failed: string[] = []
      for (let i = 1; i < raw.length; i++) {
        setSending(`กำลังแนบไฟล์ ${i + 1}/${raw.length}`)
        const one = new FormData()
        one.append('file', raw[i])
        one.append('kind', 'request')
        try { await readJson(await fetch(`${API}/${created.id}/files`, { method: 'POST', body: one })) } catch { failed.push(raw[i].name) }
      }
      if (failed.length) message.warning(`ส่งคำขอ ${created.request_no} แล้ว แต่แนบไม่สำเร็จ ${failed.length} ไฟล์ (${failed.join(', ')}) แนบเพิ่มได้จากหน้ารายละเอียด`, 8)
      else message.success(`ส่งคำขอ ${created.request_no} แล้ว งานคอมพิวเตอร์จะพิจารณาและแจ้งผลในหน้านี้`)
      form.resetFields()
      setFiles([])
      onCreated(created.id)
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSending(null)
    }
  }

  return (
    <Drawer
      open={open} onClose={close} size={640} title="ยื่นคำขอพัฒนาระบบ" maskClosable={false}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={close} disabled={!!sending}>ยกเลิก</Button>
          <Button type="primary" onClick={submit} loading={!!sending}>{sending ?? 'ส่งคำขอ'}</Button>
        </div>
      }
    >
      <Form
        form={form} layout="vertical" initialValues={{ request_type: 'new' }}
        requiredMark={(label, { required }) => <>{label}{required && <span style={{ color: dark ? '#fca5a5' : '#b91c1c', marginInlineStart: 4 }} aria-hidden>*</span>}</>}
      >
        <Form.Item name="request_type" label="ประเภทคำขอ" rules={[{ required: true }]}>
          <Radio.Group style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {NEW_TYPES.map(k => (
              <Radio.Button key={k} value={k} style={{
                height: 'auto', padding: '10px 14px', lineHeight: 1.45, borderRadius: 10, borderInlineStartWidth: 1,
                // ตัวที่เลือก = พื้นเขียวทึบ ตัวหนังสือขาว เห็นชัดทั้งโหมดสว่างและมืด
                ...(type === k ? { background: dark ? '#0f766e' : '#006a5a', borderColor: dark ? '#5eead4' : '#00463c', color: '#fff' } : {}),
              }}>
                <b style={{ display: 'block', fontSize: 15 }}>{TYPE[k].label}</b>
                <span style={{ fontSize: 13 }}>{TYPE[k].hint}</span>
              </Radio.Button>
            ))}
          </Radio.Group>
        </Form.Item>
        <Form.Item name="title" label="ชื่อเรื่อง/ระบบที่ขอพัฒนา" rules={[{ required: true, whitespace: true, message: 'กรุณาระบุชื่อเรื่อง' }]}>
          <Input maxLength={200} showCount placeholder="เช่น ระบบจองห้องประชุมออนไลน์" />
        </Form.Item>
        {type === 'improve' && (
          <Form.Item name="system_name" label="ระบบเดิมที่ต้องการปรับปรุง">
            <Input maxLength={200} placeholder="เช่น ระบบลา, HOSxP หน้าจอห้องตรวจ" />
          </Form.Item>
        )}
        <Form.Item name="detail" label="รายละเอียดความต้องการ" rules={[{ required: true, whitespace: true, message: 'กรุณาระบุรายละเอียดความต้องการ' }]}>
          <Input.TextArea autoSize={{ minRows: 4, maxRows: 12 }} maxLength={5000} showCount placeholder="ระบบต้องทำอะไรได้บ้าง ใครเป็นผู้ใช้ ขั้นตอนการทำงานปัจจุบันเป็นอย่างไร" />
        </Form.Item>
        <Form.Item name="benefit" label="เหตุผลและประโยชน์ที่คาดว่าจะได้รับ">
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 8 }} maxLength={5000} placeholder="เช่น ลดเวลาการทำงาน ลดการใช้กระดาษ ข้อมูลถูกต้องขึ้น" />
        </Form.Item>
        <Form.Item name="users_scope" label="ผู้ใช้งาน/หน่วยงานที่จะใช้ระบบ">
          <Input maxLength={200} placeholder="เช่น พยาบาลหอผู้ป่วยใน 6 หอ ประมาณ 80 คน" />
        </Form.Item>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0 16px' }}>
          <Form.Item name="expected_date" label="ต้องการใช้งานภายในวันที่">
            <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" placeholder="เลือกวันที่" />
          </Form.Item>
          <Form.Item name="contact_phone" label="เบอร์โทรติดต่อกลับ">
            <Input maxLength={30} placeholder="เบอร์ภายในหรือมือถือ" />
          </Form.Item>
        </div>
        <Form.Item label="เอกสารประกอบ" required extra={`Word, Excel, PowerPoint หรือ PDF ไฟล์ละไม่เกิน 10MB สูงสุด ${MAX_FILES} ไฟล์ เช่น ขอบเขตงาน แบบฟอร์มที่ใช้อยู่ ตัวอย่างรายงาน`}>
          <Upload.Dragger
            accept={ACCEPT} multiple fileList={files}
            beforeUpload={file => {
              const e = checkFile(file)
              if (e) { message.error(e); return Upload.LIST_IGNORE }
              return false   // เก็บไว้ส่งพร้อมคำขอ
            }}
            onChange={({ fileList }) => {
              if (fileList.length > MAX_FILES) message.warning(`แนบได้ไม่เกิน ${MAX_FILES} ไฟล์`)
              setFiles(fileList.slice(0, MAX_FILES))
            }}
          >
            <p className="ant-upload-drag-icon"><InboxOutlined /></p>
            <p className="ant-upload-text">คลิกหรือลากไฟล์มาวางที่นี่</p>
            <p className="ant-upload-hint">.doc .docx .xls .xlsx .ppt .pptx .pdf</p>
          </Upload.Dragger>
        </Form.Item>
      </Form>
    </Drawer>
  )
}

// ── ลิ้นชักรายละเอียด (ผู้ขอ) ──
function DetailDrawer({ id, onClose, onChanged }: { id: number | null; onClose: () => void; onChanged: () => void }) {
  const { message } = App.useApp()
  const [d, setD] = useState<DevDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [me] = useState(viewerId)

  useEffect(() => {
    if (!id) return
    let alive = true
    fetchDetail(id).then(x => { if (alive) { setD(x); setError(null) } }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [id])

  const reload = async () => {
    if (!id) return
    setD(await fetchDetail(id))
    onChanged()
  }
  const cancel = async () => {
    if (!d) return
    try {
      await readJson(await fetch(`${API}/${d.id}/cancel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }))
      message.success(`ยกเลิกคำขอ ${d.request_no} แล้ว`)
      await reload()
    } catch (e) {
      message.error((e as Error).message)
    }
  }
  const shown = d && d.id === id ? d : null

  return (
    <Drawer
      open={!!id} onClose={() => { setD(null); setError(null); onClose() }} size={640}
      title={shown ? <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}><StatusTag status={shown.status} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{shown.title}</span></span> : 'รายละเอียดคำขอ'}
      footer={shown?.can.cancel && (
        <Popconfirm title="ยกเลิกคำขอนี้?" description="ยกเลิกแล้วต้องยื่นคำขอใหม่หากต้องการอีก" okText="ยกเลิกคำขอ" cancelText="ไม่ยกเลิก" okButtonProps={{ danger: true }} onConfirm={cancel}>
          <Button danger icon={<StopOutlined />}>ยกเลิกคำขอ</Button>
        </Popconfirm>
      )}
    >
      {error ? <Alert type="error" showIcon title={error} /> : shown ? <DetailBody d={shown} onChanged={reload} viewerId={me} /> : <Skeleton active paragraph={{ rows: 10 }} />}
    </Drawer>
  )
}

// ── หน้า ──
function PageContent() {
  const [items, setItems] = useState<DevListItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)

  const load = () => fetchMine().then(x => { setItems(x); setError(null) }, e => setError((e as Error).message))
  useEffect(() => {
    let alive = true
    fetchMine().then(x => { if (alive) { setItems(x); setError(null) } }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [])

  const active = items?.filter(i => ACTIVE.has(i.status)).length ?? 0
  const done = items?.filter(i => i.status === 'done').length ?? 0

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text">
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1200, margin: '0 auto' }}>
        <Breadcrumb
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { href: '/information-technology', title: <><DesktopOutlined /> งานคอมพิวเตอร์ฯ</> },
            { title: 'ขอพัฒนาระบบ' },
          ]}
          className="mb-6"
        />

        <section className={s.hero} aria-labelledby="dev-title">
          <div>
            <h1 id="dev-title" className={s.heroTitle}><CodeOutlined /> ขอพัฒนาระบบ</h1>
            <p className={s.heroLead} style={{ fontSize: 16, maxWidth: 560 }}>
              ต้องการระบบใหม่ หรือปรับปรุงแก้ไขระบบเดิม ยื่นคำขอพร้อมแนบเอกสารประกอบ (Word, Excel, PowerPoint, PDF)
              แล้วติดตามผลการพิจารณาและความคืบหน้าได้ที่หน้านี้
            </p>
            <div className={s.heroActions}>
              <Button size="large" icon={<PlusOutlined />} onClick={() => setCreating(true)}
                style={{ background: '#fff', borderColor: '#fff', color: '#006a5a', fontWeight: 700 }}>
                ยื่นคำขอพัฒนาระบบ
              </Button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(90px, 1fr))', gap: 10, alignSelf: 'center' }}>
            {[['คำขอทั้งหมด', items?.length ?? 0], ['กำลังดำเนินการ', active], ['ส่งมอบแล้ว', done]].map(([label, n]) => (
              <div key={label} style={{ background: 'rgba(255,255,255,.12)', border: '1px solid rgba(255,255,255,.2)', borderRadius: 12, padding: '12px 14px' }}>
                <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1 }}>{items ? n : '–'}</div>
                <div style={{ fontSize: 13, opacity: .85 }}>{label}</div>
              </div>
            ))}
          </div>
        </section>

        <div className={s.toolbar} style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>คำขอของฉัน</h2>
          <Button icon={<ReloadOutlined />} onClick={load}>โหลดใหม่</Button>
        </div>

        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
        {!items && !error && <Skeleton active paragraph={{ rows: 6 }} />}
        {items && items.length === 0 && (
          <div className={s.empty} style={{ border: '1px dashed var(--app-border-strong)', borderRadius: 14 }}>
            ยังไม่มีคำขอ กดปุ่ม &quot;ยื่นคำขอพัฒนาระบบ&quot; ด้านบนเพื่อเริ่ม
          </div>
        )}
        {items && items.length > 0 && (
          <div className={s.rows}>
            {items.map(i => (
              <button key={i.id} type="button" className={`${s.row} ${s.rowList}`} onClick={() => setOpenId(i.id)}
                style={{ ['--sec-color' as string]: STATUS[i.status].color }}>
                <span className={s.rowTitle}>
                  {i.title}
                  <span className={s.rowSub}>{i.request_no} · {TYPE[i.request_type]?.label} · ยื่น {fmtDate(i.created_at)} · เอกสาร {i.file_count} ไฟล์</span>
                </span>
                <span><StatusTag status={i.status} /></span>
                <span>
                  {['approved', 'in_progress', 'testing', 'done'].includes(i.status)
                    ? <Progress percent={i.progress} size="small" strokeColor={STATUS[i.status].color} style={{ margin: 0 }} />
                    : <span style={{ fontSize: 13, color: 'var(--app-text-3)' }}>{i.status === 'pending' ? 'รองานคอมพิวเตอร์รับเรื่อง' : ''}</span>}
                </span>
              </button>
            ))}
          </div>
        )}
      </main>

      <CreateDrawer open={creating} onClose={() => setCreating(false)} onCreated={id => { setCreating(false); void load(); setOpenId(id) }} />
      <DetailDrawer id={openId} onClose={() => setOpenId(null)} onChanged={() => void load()} />
    </div>
  )
}

export default function DevRequestPage() {
  const { mode } = useThemeMode()
  return (
    <ConfigProvider theme={devTheme(mode === 'dark')}>
      <App>
        <PageContent />
      </App>
    </ConfigProvider>
  )
}
