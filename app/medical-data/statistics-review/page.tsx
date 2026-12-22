'use client'
// หัวหน้ากลุ่มงาน: ตรวจ PDPA อนุมัติ/ไม่อนุมัติ และมอบหมายเจ้าพนักงานเวชสถิติ (backend ตรวจบทบาทซ้ำ)
import React, { useEffect, useState } from 'react'
import { Alert, App, Button, Form, Input, Radio, Select } from 'antd'
import { AuditOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import s from '../med.module.css'
import { RequestList, useRequests } from '../RequestList'
import { FileList, History, MedShell, MedTheme, PdpaNotice, RequestInfo, StepBar, UrgencyPill, useIsHead } from '../statUI'
import { api, fmtDate, postJson, type StatRequest, type StatStaff } from '../statShared'

interface Values { decision: 'full' | 'partial' | 'reject'; restricted_fields?: { field_name: string; note?: string }[]; assigned_to?: number; review_note?: string }
/** ฟิลด์ที่ระบุตัวบุคคลที่พบบ่อย — กดเพิ่มได้ทันที */
const COMMON_FIELDS = ['ชื่อ-นามสกุล', 'HN / AN', 'เลขบัตรประชาชน', 'ที่อยู่', 'เบอร์โทรศัพท์', 'วันเกิด']

function ReviewForm({ r, staff, onDone }: { r: StatRequest; staff: StatStaff[]; onDone: () => void }) {
  const { message } = App.useApp()
  const [form] = Form.useForm<Values>()
  const [saving, setSaving] = useState(false)
  const decision = Form.useWatch('decision', form)
  const picked = (Form.useWatch('restricted_fields', form) ?? []).map(f => f?.field_name?.trim())

  const save = async (v: Values) => {
    setSaving(true)
    try {
      await api(`/${r.id}/review`, postJson(v.decision === 'reject'
        ? { decision: 'reject', review_note: v.review_note }
        : { decision: 'approve', review_type: v.decision, assigned_to: v.assigned_to, review_note: v.review_note ?? '', restricted_fields: v.decision === 'partial' ? v.restricted_fields : [] }))
      message.success(v.decision === 'reject' ? `ไม่อนุมัติ ${r.request_no} แล้ว` : `อนุมัติและมอบหมาย ${r.request_no} แล้ว`)
      onDone()
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Form form={form} layout="vertical" requiredMark={false} disabled={saving} onFinish={v => void save(v)} scrollToFirstError>
      <h3>ผลการพิจารณา</h3>
      <Form.Item name="decision" rules={[{ required: true, message: 'กรุณาเลือกผลการพิจารณา' }]}>
        <Radio.Group className={s.choices}>
          <Radio value="full" className={s.choice}>อนุมัติทั้งหมด<small>ส่งได้ทุกฟิลด์ตามที่ขอ</small></Radio>
          <Radio value="partial" className={s.choice}>อนุมัติแบบตัดบางฟิลด์<small>ห้ามส่งข้อมูลที่ระบุตัวบุคคล</small></Radio>
          <Radio value="reject" className={s.choice}>ไม่อนุมัติ<small>ต้องระบุเหตุผลให้ผู้ขอทราบ</small></Radio>
        </Radio.Group>
      </Form.Item>

      {decision === 'partial' && (
        <Form.List name="restricted_fields" rules={[{ validator: (_, v) => (v?.length ? Promise.resolve() : Promise.reject(new Error('กรุณาระบุฟิลด์ที่ห้ามส่งอย่างน้อย 1 รายการ'))) }]}>
          {(fields, { add, remove }, { errors }) => (
            <Form.Item label="ฟิลด์ที่ห้ามส่ง">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                {COMMON_FIELDS.filter(f => !picked.includes(f)).map(f => <Button key={f} icon={<PlusOutlined />} onClick={() => add({ field_name: f })}>{f}</Button>)}
              </div>
              {fields.map(f => (
                <div key={f.key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <Form.Item name={[f.name, 'field_name']} style={{ flex: '1 1 45%', marginBottom: 10 }} rules={[{ required: true, whitespace: true, message: 'ระบุชื่อฟิลด์' }]}><Input maxLength={150} placeholder="ชื่อฟิลด์" aria-label="ชื่อฟิลด์ที่ห้ามส่ง" /></Form.Item>
                  <Form.Item name={[f.name, 'note']} style={{ flex: '1 1 45%', marginBottom: 10 }}><Input maxLength={255} placeholder="เหตุผล (ไม่บังคับ)" aria-label="เหตุผล" /></Form.Item>
                  <Button danger icon={<DeleteOutlined />} aria-label="ลบฟิลด์นี้" onClick={() => remove(f.name)} />
                </div>
              ))}
              <Button block type="dashed" icon={<PlusOutlined />} onClick={() => add()}>เพิ่มฟิลด์อื่น</Button>
              <Form.ErrorList errors={errors} />
            </Form.Item>
          )}
        </Form.List>
      )}
      {(decision === 'full' || decision === 'partial') && (
        <Form.Item name="assigned_to" label="มอบหมายให้" rules={[{ required: true, message: 'กรุณาเลือกผู้จัดทำข้อมูล' }]}>
          <Select size="large" showSearch={{ optionFilterProp: 'label' }} placeholder="เลือกเจ้าพนักงานเวชสถิติ" options={staff.map(x => ({ value: x.id, label: x.name }))} />
        </Form.Item>
      )}
      {decision && (
        <>
          <Form.Item name="review_note" label={decision === 'reject' ? 'เหตุผลที่ไม่อนุมัติ' : 'หมายเหตุ (ไม่บังคับ)'} rules={decision === 'reject' ? [{ required: true, whitespace: true, message: 'กรุณาระบุเหตุผล' }] : []} extra="ผู้ขอเห็นข้อความนี้">
            <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} maxLength={2000} />
          </Form.Item>
          <Button block size="large" type="primary" danger={decision === 'reject'} htmlType="submit" loading={saving}>{decision === 'reject' ? 'บันทึกไม่อนุมัติ' : 'อนุมัติและมอบหมาย'}</Button>
        </>
      )}
    </Form>
  )
}

function Content() {
  const data = useRequests('all')
  const [staff, setStaff] = useState<StatStaff[]>([])
  useEffect(() => { api<StatStaff[]>('/staff').then(setStaff, () => {}) }, [])
  return (
    <RequestList
      data={data} statuses={['pending', 'processing', 'delivered', 'rejected']} initial="pending" drawerTitle="ตรวจสอบ" emptyText="ยังไม่มีคำขอเข้ามา"
      actionLabel={r => (r.status === 'pending' ? 'ตรวจสอบ' : 'ดูคำขอ')}
      columns={[
        { title: 'เลขที่ / วันที่ยื่น', dataIndex: 'request_no', width: 180, render: (v, r) => <><div className={s.no}>{v}</div><div className={s.sub}>{fmtDate(r.created_at)}</div></> },
        { title: 'ผู้ขอ', key: 'who', width: 220, render: (_, r) => <><div className={s.strong}>{r.requester_name}</div><div className={s.sub}>{r.requester_department}</div></> },
        { title: 'ข้อมูลที่ขอ', key: 'data', render: (_, r) => <><div className={`${s.strong} ${s.clamp}`}>{r.data_detail}</div><div className={s.sub}>{r.purpose_category_name}</div></> },
        { title: 'ความเร่งด่วน', dataIndex: 'urgency_name', width: 130, render: v => <UrgencyPill name={v} /> },
        { title: 'ผู้จัดทำ', dataIndex: 'assigned_to_name', width: 180, render: v => v?.trim() || '-' },
      ]}
      renderDetail={(r, close) => (
        <>
          <StepBar status={r.status} />
          <RequestInfo r={r} />
          <FileList r={r} kind="sample" title="ไฟล์ตัวอย่างจากผู้ขอ" />
          <FileList r={r} kind="result" title="ไฟล์ผลลัพธ์" />
          <PdpaNotice r={r} />
          {r.can?.review && <ReviewForm r={r} staff={staff} onDone={() => { close(); void data.reload() }} />}
          <History r={r} />
        </>
      )}
    />
  )
}

function Page() {
  const isHead = useIsHead()
  return (
    <MedShell title="ตรวจสอบและอนุมัติคำขอ" icon={<AuditOutlined />} lead="ตรวจความเหมาะสมด้านข้อมูลส่วนบุคคล (PDPA) แล้วมอบหมายเจ้าพนักงานเวชสถิติจัดทำข้อมูล">
      {isHead ? <Content /> : <Alert type="warning" showIcon title="หน้านี้สำหรับหัวหน้ากลุ่มงานข้อมูลทางการแพทย์" />}
    </MedShell>
  )
}

export default function StatisticsReviewPage() {
  return <MedTheme><Page /></MedTheme>
}
