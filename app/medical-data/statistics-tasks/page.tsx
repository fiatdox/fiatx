'use client'
// เจ้าพนักงานเวชสถิติ: งานที่ได้รับมอบหมาย — ดูข้อจำกัด PDPA แล้วบันทึกส่งมอบพร้อมไฟล์ผลลัพธ์
import React, { useState } from 'react'
import { App, Button, Form, Input, Upload, type UploadFile } from 'antd'
import { CarryOutOutlined, CheckOutlined, InboxOutlined } from '@ant-design/icons'
import s from '../med.module.css'
import { RequestList, useRequests } from '../RequestList'
import { FileList, History, MedShell, MedTheme, PdpaNotice, PdpaPill, RequestInfo, StepBar, UrgencyPill } from '../statUI'
import { RESULT_EXT, accept, api, filesError, fmtDate, type StatRequest } from '../statShared'

interface Values { delivered_note: string; result_files?: UploadFile[] }

function DeliverForm({ r, onDone }: { r: StatRequest; onDone: () => void }) {
  const { message, modal } = App.useApp()
  const [form] = Form.useForm<Values>()
  const [saving, setSaving] = useState(false)
  const restricted = r.restricted_fields ?? []

  const send = async (v: Values) => {
    const fd = new FormData()
    fd.append('delivered_note', v.delivered_note.trim())
    for (const f of v.result_files ?? []) fd.append('result_files', f.originFileObj as File)
    setSaving(true)
    try {
      await api(`/${r.id}/deliver`, { method: 'POST', body: fd })
      message.success(`ส่งมอบ ${r.request_no} แล้ว`)
      onDone()
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }
  const confirm = (v: Values) => modal.confirm({
    title: 'ยืนยันการส่งมอบ?', okText: 'ส่งมอบ', cancelText: 'ตรวจอีกครั้ง', onOk: () => send(v),
    content: restricted.length ? <>ตรวจแล้วว่าไฟล์ไม่มีฟิลด์เหล่านี้: <b>{restricted.map(f => f.field_name).join(', ')}</b></> : 'ส่งมอบแล้วแก้ไขไม่ได้',
  })

  return (
    <Form form={form} layout="vertical" requiredMark={false} disabled={saving} onFinish={confirm} scrollToFirstError>
      <h3>บันทึกส่งมอบ</h3>
      <Form.Item
        name="result_files" label="ไฟล์ผลลัพธ์ (ไม่บังคับ)" valuePropName="fileList" getValueFromEvent={(e: { fileList: UploadFile[] }) => e.fileList}
        extra="แนบแล้วผู้ขอดาวน์โหลดในระบบได้ทันที สูงสุด 5 ไฟล์ รวมไม่เกิน 10MB (Excel, CSV, PDF)"
        rules={[{ validator: (_, l?: UploadFile[]) => { const e = filesError((l ?? []).map(f => f.originFileObj as File).filter(Boolean), RESULT_EXT); return e ? Promise.reject(new Error(e)) : Promise.resolve() } }]}
      >
        <Upload.Dragger multiple beforeUpload={() => false} accept={accept(RESULT_EXT)}>
          <p style={{ margin: 0, fontSize: 28 }}><InboxOutlined /></p>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>กดเลือกไฟล์ หรือลากมาวางที่นี่</p>
        </Upload.Dragger>
      </Form.Item>
      <Form.Item name="delivered_note" label="รายละเอียดการส่งมอบ" rules={[{ required: true, whitespace: true, message: 'กรุณาระบุรายละเอียดการส่งมอบ' }]} extra="ผู้ขอเห็นข้อความนี้">
        <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} maxLength={2000} placeholder="เช่น แนบไฟล์ในระบบแล้ว หรือส่งทางอีเมลแล้ว" />
      </Form.Item>
      <Button block size="large" type="primary" htmlType="submit" icon={<CheckOutlined />} loading={saving}>ส่งมอบข้อมูล</Button>
    </Form>
  )
}

function Page() {
  const data = useRequests('assigned')
  return (
    <MedShell title="งานที่ได้รับมอบหมาย" icon={<CarryOutOutlined />} lead="คำขอที่หัวหน้ากลุ่มงานมอบหมายให้คุณจัดทำ ตรวจฟิลด์ที่ห้ามส่งก่อนส่งมอบทุกครั้ง">
      <RequestList
        data={data} statuses={['processing', 'delivered']} initial="processing" drawerTitle="งาน" emptyText="ยังไม่มีงานที่ได้รับมอบหมาย"
        actionLabel={r => (r.status === 'processing' ? 'จัดทำ/ส่งมอบ' : 'ดูงาน')}
        columns={[
          { title: 'เลขที่ / วันที่ยื่น', dataIndex: 'request_no', width: 180, render: (v, r) => <><div className={s.no}>{v}</div><div className={s.sub}>{fmtDate(r.created_at)}</div></> },
          { title: 'ผู้ขอ', key: 'who', width: 220, render: (_, r) => <><div className={s.strong}>{r.requester_name}</div><div className={s.sub}>{r.requester_department}</div></> },
          { title: 'ข้อมูลที่ขอ', key: 'data', render: (_, r) => <><div className={`${s.strong} ${s.clamp}`}>{r.data_detail}</div><div className={s.sub}>{fmtDate(r.period_from)} ถึง {fmtDate(r.period_to)}</div></> },
          { title: 'ความเร่งด่วน', dataIndex: 'urgency_name', width: 130, render: v => <UrgencyPill name={v} /> },
          { title: 'PDPA', dataIndex: 'review_type', width: 150, render: v => <PdpaPill type={v} /> },
        ]}
        renderDetail={(r, close) => (
          <>
            <StepBar status={r.status} />
            <RequestInfo r={r} />
            <PdpaNotice r={r} />
            <FileList r={r} kind="sample" title="ไฟล์ตัวอย่างจากผู้ขอ" />
            <FileList r={r} kind="result" title="ไฟล์ผลลัพธ์" />
            {r.can?.deliver && <DeliverForm r={r} onDone={() => { close(); void data.reload() }} />}
            <History r={r} />
          </>
        )}
      />
    </MedShell>
  )
}

export default function StatisticsTasksPage() {
  return <MedTheme><Page /></MedTheme>
}
