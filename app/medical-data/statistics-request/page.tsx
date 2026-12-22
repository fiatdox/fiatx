'use client'
// ผู้ขอ: ยื่นคำขอข้อมูลสถิติ ติดตามสถานะ รับไฟล์ผลลัพธ์ ยกเลิก หรือยื่นใหม่จากคำขอเดิม
import React, { useEffect, useState } from 'react'
import { Alert, App, Button, DatePicker, Drawer, Form, Input, Popconfirm, Radio, Select, Upload, type UploadFile } from 'antd'
import { CopyOutlined, FormOutlined, InboxOutlined, PlusOutlined, SendOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import s from '../med.module.css'
import { RequestList, useRequests } from '../RequestList'
import { FileList, History, MedShell, MedTheme, PdpaNotice, RequestInfo, StepBar, UrgencyPill } from '../statUI'
import { SAMPLE_EXT, accept, api, filesError, fmtDate, type StatMeta, type StatRequest } from '../statShared'

interface Values {
  email: string; purpose_category_id: number; purpose_detail?: string; data_detail: string
  period: [Dayjs, Dayjs]; format?: string; urgency_id?: number; sample_files?: UploadFile[]
}
const required = (label: React.ReactNode, { required: r }: { required: boolean }) => <>{label}{r ? <span className={s.req}>*</span> : <span style={{ marginLeft: 6, fontWeight: 400 }}>(ไม่บังคับ)</span>}</>

function CreateDrawer({ open, from, meta, onClose, onDone }: { open: boolean; from: StatRequest | null; meta: StatMeta | null; onClose: () => void; onDone: () => void }) {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<Values>()
  const [saving, setSaving] = useState(false)

  const submit = async (v: Values) => {
    const files = (v.sample_files ?? []).map(f => f.originFileObj as File)
    const fd = new FormData()
    fd.append('email', v.email.trim())
    fd.append('purpose_category_id', String(v.purpose_category_id))
    if (v.purpose_detail?.trim()) fd.append('purpose_detail', v.purpose_detail.trim())
    fd.append('data_detail', v.data_detail.trim())
    fd.append('period_from', v.period[0].format('YYYY-MM-DD'))
    fd.append('period_to', v.period[1].format('YYYY-MM-DD'))
    if (v.format) fd.append('format', v.format)
    if (v.urgency_id) fd.append('urgency_id', String(v.urgency_id))
    files.forEach(f => fd.append('sample_files', f))
    setSaving(true)
    try {
      const r = await api<{ request_no: string }>('', { method: 'POST', body: fd })
      message.success(`ยื่นคำขอ ${r.request_no} แล้ว`)
      onDone()
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }
  const close = () => {
    if (!form.isFieldsTouched()) return onClose()
    modal.confirm({ title: 'ปิดโดยไม่ยื่นคำขอ?', content: 'ข้อมูลที่กรอกไว้จะหายไป', okText: 'ปิด', cancelText: 'กรอกต่อ', okButtonProps: { danger: true }, onOk: onClose })
  }

  return (
    <Drawer
      rootClassName={s.drawer} size={720} open={open} onClose={close} destroyOnHidden title={from ? `ยื่นใหม่จาก ${from.request_no}` : 'ยื่นคำขอข้อมูลสถิติ'}
      footer={<div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}><Button size="large" onClick={close}>ยกเลิก</Button><Button size="large" type="primary" icon={<SendOutlined />} loading={saving} onClick={() => form.submit()}>ยื่นคำขอ</Button></div>}
    >
      <Form
        form={form} layout="vertical" requiredMark={required} disabled={saving} onFinish={v => void submit(v)} scrollToFirstError
        initialValues={{
          format: from?.format ?? 'Excel (.xlsx)', urgency_id: from?.urgency_id ?? meta?.urgency_levels[0]?.id, email: from?.email ?? undefined,
          purpose_category_id: from?.purpose_category_id ?? undefined, purpose_detail: from?.purpose_detail ?? undefined, data_detail: from?.data_detail ?? undefined,
          period: from?.period_from && from.period_to ? [dayjs(from.period_from), dayjs(from.period_to)] : undefined,
        }}
      >
        {from?.review_note && <Alert type="warning" showIcon style={{ marginBottom: 16 }} title="เหตุผลที่ไม่อนุมัติครั้งก่อน" description={from.review_note} />}
        <Form.Item name="data_detail" label="ข้อมูลที่ต้องการ" rules={[{ required: true, whitespace: true, message: 'กรุณาระบุข้อมูลที่ต้องการ' }]} extra="ระบุรหัสโรค (ICD-10) การแยกกลุ่ม และเงื่อนไขให้ชัด จะได้ข้อมูลตรงและเร็วขึ้น">
          <Input.TextArea autoSize={{ minRows: 3, maxRows: 10 }} maxLength={5000} placeholder="เช่น ผู้ป่วยเบาหวาน E10-E14 แยกรายเดือนและช่วงอายุ" />
        </Form.Item>
        <Form.Item name="period" label="ช่วงเวลาของข้อมูล" rules={[{ required: true, message: 'กรุณาเลือกช่วงเวลา' }]}>
          <DatePicker.RangePicker
            size="large" style={{ width: '100%' }} format="DD/MM/YYYY" placeholder={['ตั้งแต่', 'ถึง']}
            presets={[0, 1, 2].map(n => { const y = dayjs().year() - (dayjs().month() >= 9 ? 0 : 1) - n; return { label: `ปีงบประมาณ ${y + 544}`, value: [dayjs(`${y}-10-01`), dayjs(`${y + 1}-09-30`)] as [Dayjs, Dayjs] } })}
          />
        </Form.Item>
        <Form.Item name="purpose_category_id" label="นำไปใช้ทำอะไร" rules={[{ required: true, message: 'กรุณาเลือกจุดประสงค์' }]}>
          <Select size="large" placeholder="เลือกจุดประสงค์" options={(meta?.purpose_categories ?? []).map(p => ({ value: p.id, label: p.name }))} />
        </Form.Item>
        <Form.Item name="purpose_detail" label="อธิบายจุดประสงค์เพิ่มเติม">
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} maxLength={2000} placeholder="เช่น ประกอบงานวิจัยเรื่อง... หรือรายงาน KPI ไตรมาส 1" />
        </Form.Item>
        <Form.Item
          name="sample_files" label="ไฟล์ตัวอย่างตารางที่ต้องการ" valuePropName="fileList" getValueFromEvent={(e: { fileList: UploadFile[] }) => e.fileList}
          extra="1–5 ไฟล์ รวมไม่เกิน 10MB (Excel หรือ CSV) ใส่เฉพาะหัวตาราง ไม่ต้องใส่ข้อมูลผู้ป่วย"
          rules={[
            { required: true, message: 'กรุณาแนบไฟล์ตัวอย่างอย่างน้อย 1 ไฟล์' },
            { validator: (_, l?: UploadFile[]) => { const e = filesError((l ?? []).map(f => f.originFileObj as File).filter(Boolean), SAMPLE_EXT); return e ? Promise.reject(new Error(e)) : Promise.resolve() } },
          ]}
        >
          <Upload.Dragger multiple beforeUpload={() => false} accept={accept(SAMPLE_EXT)}>
            <p style={{ margin: 0, fontSize: 28 }}><InboxOutlined /></p>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>กดเลือกไฟล์ หรือลากมาวางที่นี่</p>
          </Upload.Dragger>
        </Form.Item>
        <Form.Item name="format" label="รูปแบบไฟล์ที่อยากได้">
          <Select size="large" options={(meta?.formats ?? []).map(f => ({ value: f, label: f }))} />
        </Form.Item>
        <Form.Item name="urgency_id" label="ความเร่งด่วน">
          <Radio.Group className={s.choices}>{(meta?.urgency_levels ?? []).map(u => <Radio key={u.id} value={u.id} className={s.choice}><UrgencyPill name={u.name} /></Radio>)}</Radio.Group>
        </Form.Item>
        <Form.Item name="email" label="อีเมลสำหรับรับข้อมูล" rules={[{ required: true, message: 'กรุณาระบุอีเมล' }, { type: 'email', message: 'รูปแบบอีเมลไม่ถูกต้อง' }]} extra="ถ้าเจ้าหน้าที่แนบไฟล์ผลลัพธ์ในระบบ ดาวน์โหลดจากหน้านี้ได้ด้วย">
          <Input size="large" inputMode="email" placeholder="name@hospital.go.th" />
        </Form.Item>
      </Form>
    </Drawer>
  )
}

function Page() {
  const { message } = App.useApp()
  const data = useRequests('mine')
  const [meta, setMeta] = useState<StatMeta | null>(null)
  const [creating, setCreating] = useState<{ from: StatRequest | null } | null>(null)
  useEffect(() => { api<StatMeta>('/meta').then(setMeta, () => message.error('โหลดตัวเลือกของแบบฟอร์มไม่สำเร็จ กรุณาโหลดหน้าใหม่')) }, [message])

  const cancel = async (r: StatRequest, close: () => void) => {
    try {
      await api(`/${r.id}/cancel`, { method: 'POST' })
      message.success(`ยกเลิก ${r.request_no} แล้ว`)
      close()
      void data.reload()
    } catch (e) { message.error((e as Error).message) }
  }

  return (
    <MedShell
      title="ขอข้อมูลสถิติ" icon={<FormOutlined />} lead="ยื่นคำขอข้อมูลสถิติทางการแพทย์ ติดตามสถานะ และรับไฟล์ผลลัพธ์ได้ที่หน้านี้"
      side={<Button size="large" icon={<PlusOutlined />} className={s.cta} disabled={!meta} onClick={() => setCreating({ from: null })}>ยื่นคำขอใหม่</Button>}
    >
      <RequestList
        data={data} statuses={['pending', 'processing', 'delivered', 'rejected']} initial="all" drawerTitle="คำขอ" emptyText="ยังไม่มีคำขอ กดยื่นคำขอใหม่เพื่อเริ่ม"
        actionLabel={r => (r.status === 'delivered' ? 'รับข้อมูล' : 'ดูคำขอ')}
        columns={[
          { title: 'เลขที่ / วันที่ยื่น', dataIndex: 'request_no', width: 180, render: (v, r) => <><div className={s.no}>{v}</div><div className={s.sub}>{fmtDate(r.created_at)}</div></> },
          { title: 'ข้อมูลที่ขอ', key: 'data', render: (_, r) => <><div className={`${s.strong} ${s.clamp}`}>{r.data_detail}</div><div className={s.sub}>{r.purpose_category_name}</div></> },
          { title: 'ช่วงข้อมูล', key: 'period', width: 210, render: (_, r) => <>{fmtDate(r.period_from)}<div>ถึง {fmtDate(r.period_to)}</div></> },
          { title: 'ความเร่งด่วน', dataIndex: 'urgency_name', width: 130, render: v => <UrgencyPill name={v} /> },
        ]}
        renderDetail={(r, close) => (
          <>
            <StepBar status={r.status} />
            <FileList r={r} kind="result" title="ไฟล์ผลลัพธ์" />
            <PdpaNotice r={r} />
            <div style={{ height: 16 }} />
            <RequestInfo r={r} />
            <FileList r={r} kind="sample" title="ไฟล์ตัวอย่างที่แนบ" />
            <History r={r} />
            {r.can?.cancel && (
              <Popconfirm title="ยกเลิกคำขอนี้?" description="ยกเลิกแล้วต้องยื่นใหม่" okText="ยกเลิกคำขอ" cancelText="ไม่" okButtonProps={{ danger: true }} onConfirm={() => cancel(r, close)}>
                <Button danger block size="large">ยกเลิกคำขอ</Button>
              </Popconfirm>
            )}
            {(r.status === 'rejected' || r.status === 'cancelled') && <Button type="primary" block size="large" icon={<CopyOutlined />} disabled={!meta} onClick={() => { close(); setCreating({ from: r }) }}>แก้ไขแล้วยื่นใหม่</Button>}
          </>
        )}
      />
      <CreateDrawer key={creating?.from?.id ?? 'new'} open={!!creating} from={creating?.from ?? null} meta={meta} onClose={() => setCreating(null)} onDone={() => { setCreating(null); void data.reload() }} />
    </MedShell>
  )
}

export default function StatisticsRequestPage() {
  return <MedTheme><Page /></MedTheme>
}
