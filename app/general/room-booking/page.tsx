'use client'
// ขอห้องพัก/บ้านพักเจ้าหน้าที่ (งานบริหารงานทั่วไป)
// ยื่นคำขอ → หัวหน้าในสายบังคับบัญชารับรอง → เจ้าหน้าที่ดูแลบ้านพักบันทึกผลตามมติคณะกรรมการ (อนุมัติ · รอคิว · ไม่อนุมัติ)
// ข้อมูล: /api/v1/general/housing/* (สิทธิ์ตรวจที่ backend — แท็บรับรอง/พิจารณาแสดงตาม meta)
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, App, Badge, Button, Card, Checkbox, Col, ConfigProvider, Descriptions, Drawer, Empty, Form, Input, InputNumber, Modal, Result, Row, Segmented, Space, Steps, Table, Tabs, Tag, Timeline, Typography, theme } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { CheckCircleOutlined, ClockCircleOutlined, CloseCircleOutlined, EditOutlined, FileTextOutlined, HomeOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons'
import { FaBed } from 'react-icons/fa'
import dayjs from 'dayjs'
import Navbar from '@/app/components/Navbar'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import { useThemeMode } from '@/app/components/ThemeProvider'

const { Title, Text, Paragraph } = Typography
const API = '/api/v1/general/housing'
const PRIMARY = '#d97706'

type Status = 'pending' | 'waitlist' | 'approved' | 'rejected' | 'cancelled'
interface ChainStep { step: number; level_name: string; approver_name: string; is_acting: boolean; unit_name: string | null }
interface Action { step: number | null; level_name: string; actor_name: string; is_acting: boolean; action: string; comment: string | null; acted_at: string }
interface Req {
  id: number; requester_id: number; requester_name: string; position: string | null; unit_name: string | null; phone: string
  reasons: string[]; other_reason: string | null; hometown: string | null; distance_km: number | null; family_members: number; additional_info: string | null
  status: Status; stage: 'chain' | 'officer' | null; approval_chain: ChainStep[]; current_step: number
  result_note: string | null; room_note: string | null; decided_by_name: string | null; decided_at: string | null; cancel_reason: string | null
  created_at: string; updated_at: string
  waiting_for: { level_name: string; approver_name: string; is_acting: boolean } | null
  can_edit: boolean; can_cancel: boolean; can_endorse: boolean; can_decide: boolean; actions?: Action[]
}
interface Meta {
  me: { name: string; position: string | null; unit_name: string | null; staff_type: string | null }
  approval_chain: ChainStep[]; is_officer: boolean; is_approver: boolean; counts: { to_endorse: number; to_decide: number }; open_id: number | null
}
interface FormValues { reasons: string[]; other_reason?: string; hometown?: string; distance_km?: number | null; family_members: number; phone: string; additional_info?: string }

const REASONS: { value: string; label: string; hint: string }[] = [
  { value: 'not_phayao_resident', label: 'ภูมิลำเนาไม่ใช่จังหวัดพะเยา', hint: 'ระบุจังหวัดภูมิลำเนา' },
  { value: 'far_from_hospital', label: 'บ้านอยู่ไกลจากโรงพยาบาลมากกว่า 20 กิโลเมตร', hint: 'ระบุระยะทางจากบ้านถึงโรงพยาบาล' },
  { value: 'new_government_officer', label: 'ข้าราชการบรรจุใหม่', hint: '' },
  { value: 'shift_work_nature', label: 'ลักษณะงานต้องเข้าเวร / เปลี่ยนเวลางาน', hint: '' },
  { value: 'other', label: 'อื่น ๆ', hint: 'อธิบายเหตุผล' },
]
const REASON_LABEL = Object.fromEntries(REASONS.map(r => [r.value, r.label]))
const STATUS: Record<Status, { label: string; color: string; icon: React.ReactNode }> = {
  pending: { label: 'กำลังพิจารณา', color: 'processing', icon: <ClockCircleOutlined /> },
  waitlist: { label: 'รอคิวห้องว่าง', color: 'gold', icon: <ClockCircleOutlined /> },
  approved: { label: 'อนุมัติแล้ว', color: 'success', icon: <CheckCircleOutlined /> },
  rejected: { label: 'ไม่อนุมัติ', color: 'error', icon: <CloseCircleOutlined /> },
  cancelled: { label: 'ยกเลิกแล้ว', color: 'default', icon: <StopOutlined /> },
}
const ACTION_LABEL: Record<string, string> = { submitted: 'ยื่นคำขอ', edited: 'แก้ไขคำขอ', endorsed: 'รับรอง', rejected: 'ไม่รับรอง / ไม่อนุมัติ', approved: 'อนุมัติ', waitlist: 'จัดเข้าคิวรอห้องว่าง', cancelled: 'ยกเลิกคำขอ' }
const thDate = (s: string | null) => s ? dayjs(s).format('DD/MM/') + (dayjs(s).year() + 543) + dayjs(s).format(' HH:mm') : '-'
const StatusTag = ({ s }: { s: Status }) => <Tag color={STATUS[s].color} icon={STATUS[s].icon} style={{ margin: 0, fontWeight: 600 }}>{STATUS[s].label}</Tag>

async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`${API}/${path}`, init ? { method: init.method ?? 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body ?? {}) } : undefined)
  const j = await res.json().catch(() => ({}))
  if (!res.ok || !j.success) throw Object.assign(new Error(j.message || 'ทำรายการไม่สำเร็จ'), { field: j.field })
  return (j.data ?? j) as T
}

/** ความคืบหน้า: ยื่น → หัวหน้าในสาย → งานบริหารทั่วไป → ผล */
const progressItems = (r: Pick<Req, 'status' | 'stage' | 'approval_chain' | 'current_step'>) => {
  const steps = [{ title: 'ยื่นคำขอ' }, ...r.approval_chain.map(s => ({ title: s.level_name, content: `${s.is_acting ? 'รักษาการ ' : ''}${s.approver_name}` })), { title: 'งานบริหารทั่วไปพิจารณา', content: 'ตามมติคณะกรรมการ' }]
  const officerIdx = steps.length - 1
  const cur = r.status === 'pending' ? (r.stage === 'chain' ? Number(r.current_step) : officerIdx) : officerIdx
  return steps.map((s, i) => ({
    ...s,
    status: (r.status === 'cancelled' ? (i === 0 ? 'finish' : 'wait')
      : i < cur ? 'finish' : i > cur ? 'wait'
        : r.status === 'pending' ? 'process' : r.status === 'rejected' ? 'error' : r.status === 'waitlist' ? 'process' : 'finish') as 'finish' | 'process' | 'wait' | 'error',
  }))
}

// ── ฟอร์มยื่น/แก้ไขคำขอ ──
const RequestForm = ({ meta, edit, onDone, onCancelEdit }: { meta: Meta; edit: Req | null; onDone: (id: number) => void; onCancelEdit?: () => void }) => {
  const { message } = App.useApp()
  const [form] = Form.useForm<FormValues>()
  const [saving, setSaving] = useState(false)
  const reasons = Form.useWatch('reasons', form) ?? []
  const has = (k: string) => reasons.includes(k)
  const init: Partial<FormValues> = edit
    ? { reasons: edit.reasons, other_reason: edit.other_reason ?? undefined, hometown: edit.hometown ?? undefined, distance_km: edit.distance_km, family_members: edit.family_members, phone: edit.phone, additional_info: edit.additional_info ?? undefined }
    : { reasons: [], family_members: 0 }
  const submit = async (v: FormValues) => {
    setSaving(true)
    try {
      const body = { ...v, distance_km: v.distance_km ?? null }
      if (edit) { await api(`requests/${edit.id}`, { method: 'PUT', body }); message.success('บันทึกการแก้ไขแล้ว'); onDone(edit.id) } else {
        const res = await fetch(`${API}/requests`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        const j = await res.json().catch(() => ({}))
        if (!res.ok || !j.success) throw Object.assign(new Error(j.message || 'ส่งคำขอไม่สำเร็จ'), { field: j.field })
        message.success(j.message || 'ส่งคำขอแล้ว'); onDone(j.data.id)
      }
    } catch (e) {
      const err = e as Error & { field?: string }
      if (err.field) form.setFields([{ name: err.field as keyof FormValues, errors: [err.message] }])
      message.error(err.message)
    } finally { setSaving(false) }
  }
  const chain = edit ? edit.approval_chain : meta.approval_chain
  return (
    <Form form={form} layout="vertical" initialValues={init} onFinish={submit} requiredMark="optional" scrollToFirstError>
      <Row gutter={[20, 20]}>
        <Col xs={24} lg={15}>
          <Card style={{ borderRadius: 16 }} title={<span><FileTextOutlined style={{ color: PRIMARY, marginRight: 8 }} />{edit ? 'แก้ไขคำขอ' : 'รายละเอียดการขอเข้าพัก'}</span>}>
            <Descriptions size="small" column={{ xs: 1, sm: 2 }} style={{ marginBottom: 16 }} items={[
              { key: 'n', label: 'ผู้ขอ', children: <b>{meta.me.name}</b> },
              { key: 'p', label: 'ตำแหน่ง', children: meta.me.position ?? '-' },
              { key: 'u', label: 'หน่วยงาน', children: meta.me.unit_name ?? '-' },
              { key: 't', label: 'ประเภท', children: meta.me.staff_type ?? '-' },
            ]} />
            <Form.Item name="reasons" label="เหตุผลในการขอห้องพัก (เลือกได้มากกว่า ๑ ข้อ)" rules={[{ required: true, type: 'array', min: 1, message: 'กรุณาเลือกเหตุผลอย่างน้อย ๑ ข้อ' }]}>
              <Checkbox.Group style={{ width: '100%' }}>
                <div style={{ display: 'grid', gap: 8, width: '100%' }}>
                  {REASONS.map(r => (
                    <Checkbox key={r.value} value={r.value} data-testid={`reason-${r.value}`} style={{ alignItems: 'flex-start', padding: '10px 12px', borderRadius: 10, marginInlineStart: 0,
                      border: `1px solid ${has(r.value) ? PRIMARY : 'var(--ant-color-border)'}`, background: has(r.value) ? 'rgba(217,119,6,0.08)' : undefined }}>
                      {r.label}{r.hint && <Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{r.hint}</Text>}
                    </Checkbox>
                  ))}
                </div>
              </Checkbox.Group>
            </Form.Item>
            <Row gutter={12}>
              {has('not_phayao_resident') && <Col xs={24} sm={12}>
                <Form.Item name="hometown" label="จังหวัดภูมิลำเนา" rules={[{ required: true, whitespace: true, message: 'กรุณาระบุจังหวัดภูมิลำเนา' }]}><Input maxLength={100} placeholder="เช่น เชียงราย" /></Form.Item>
              </Col>}
              {has('far_from_hospital') && <Col xs={24} sm={12}>
                <Form.Item name="distance_km" label="ระยะทางจากบ้านถึงโรงพยาบาล (กม.)" rules={[{ required: true, message: 'กรุณาระบุระยะทาง' }]}><InputNumber min={0} max={2000} step={1} style={{ width: '100%' }} placeholder="เช่น 35" /></Form.Item>
              </Col>}
              {has('other') && <Col xs={24}>
                <Form.Item name="other_reason" label="เหตุผลอื่น" rules={[{ required: true, whitespace: true, message: 'กรุณาอธิบายเหตุผล' }]}><Input maxLength={300} showCount /></Form.Item>
              </Col>}
            </Row>
            <Row gutter={12}>
              <Col xs={24} sm={12}>
                <Form.Item name="phone" label="เบอร์โทรศัพท์ที่ติดต่อได้" rules={[{ required: true, whitespace: true, message: 'กรุณาระบุเบอร์โทรศัพท์' }, { pattern: /^[0-9+\-\s()]{6,30}$/, message: 'เบอร์โทรศัพท์ไม่ถูกต้อง' }]}>
                  <Input maxLength={30} inputMode="tel" placeholder="เช่น 081-234-5678" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="family_members" label="สมาชิกครอบครัวที่จะพักด้วย (ไม่นับตัวเอง)" rules={[{ required: true, message: 'กรุณาระบุจำนวน' }]}>
                  <InputNumber min={0} max={10} style={{ width: '100%' }} suffix="คน" />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item name="additional_info" label="รายละเอียดเพิ่มเติม"><Input.TextArea rows={3} maxLength={1000} showCount placeholder="เช่น ความจำเป็นเร่งด่วน วันที่ต้องการเข้าพัก" /></Form.Item>
          </Card>
        </Col>
        <Col xs={24} lg={9}>
          <Card style={{ borderRadius: 16, marginBottom: 20 }} title="คำขอนี้จะส่งถึง">
            <Steps orientation="vertical" size="small" current={-1} items={[
              ...chain.map(s => ({ title: s.level_name, content: <>{s.is_acting ? 'รักษาการ ' : ''}{s.approver_name}{s.unit_name ? <div><Text type="secondary" style={{ fontSize: 12 }}>{s.unit_name}</Text></div> : null}</>, status: 'wait' as const })),
              { title: 'งานบริหารงานทั่วไป', content: 'บันทึกผลตามมติคณะกรรมการ', status: 'wait' as const },
            ]} />
            {chain.length === 0 && <Alert type="info" showIcon style={{ marginTop: 8 }} title="ไม่มีหัวหน้าในสายที่ต้องรับรอง — คำขอส่งถึงงานบริหารงานทั่วไปโดยตรง" />}
          </Card>
          <Card style={{ borderRadius: 16 }}>
            <Paragraph type="secondary" style={{ fontSize: 13 }}>คณะกรรมการพิจารณาจัดสรรจากระยะทาง ภูมิลำเนา และลักษณะการปฏิบัติงานเป็นสำคัญ ถ้ายังไม่มีห้องว่างจะจัดเข้าคิวไว้</Paragraph>
            <Button type="primary" htmlType="submit" size="large" block loading={saving} data-testid="submit">{edit ? 'บันทึกการแก้ไข' : 'ส่งคำขอ'}</Button>
            {edit && <Button block type="text" style={{ marginTop: 8 }} onClick={onCancelEdit}>ไม่แก้ไข</Button>}
          </Card>
        </Col>
      </Row>
    </Form>
  )
}

// ── รายละเอียดคำขอ + ปุ่มตามสิทธิ์ (รับรอง / บันทึกผล / แก้ไข / ยกเลิก) ──
const RequestDetail = ({ id, onClose, onChanged, onEdit }: { id: number; onClose: () => void; onChanged: () => void; onEdit: (r: Req) => void }) => {
  const { message, modal } = App.useApp()
  const [r, setR] = useState<Req | null>(null)
  const [act, setAct] = useState<'endorse' | 'decide' | null>(null)
  const reload = useCallback(() => api<Req>(`requests/${id}`).then(setR).catch(e => message.error((e as Error).message)), [id, message])
  useEffect(() => { let alive = true; api<Req>(`requests/${id}`).then(x => { if (alive) setR(x) }).catch(e => { if (alive) message.error((e as Error).message) }); return () => { alive = false } }, [id, message])
  const cancel = () => {
    let reason = ''
    modal.confirm({
      title: 'ยกเลิกคำขอห้องพัก?', okText: 'ยกเลิกคำขอ', okButtonProps: { danger: true }, cancelText: 'ไม่ยกเลิก',
      content: <Input.TextArea rows={2} maxLength={300} placeholder="เหตุผล (ไม่บังคับ)" onChange={e => { reason = e.target.value }} />,
      onOk: async () => { try { await api(`requests/${id}/cancel`, { body: { reason } }); message.success('ยกเลิกคำขอแล้ว'); onChanged(); reload() } catch (e) { message.error((e as Error).message) } },
    })
  }
  return (
    <Drawer open onClose={onClose} size={640} title={r ? <Space>คำขอห้องพัก #{r.id}<StatusTag s={r.status} /></Space> : 'คำขอห้องพัก'} destroyOnHidden
      extra={r && <Space>
        {r.can_edit && <Button icon={<EditOutlined />} onClick={() => onEdit(r)}>แก้ไข</Button>}
        {r.can_cancel && <Button danger onClick={cancel}>ยกเลิกคำขอ</Button>}
      </Space>}>
      {!r ? <Card loading variant="borderless" /> : <>
        {(r.can_endorse || r.can_decide) && <Alert type="warning" showIcon style={{ marginBottom: 16 }}
          title={r.can_endorse ? 'คำขอนี้รอคุณรับรอง' : r.status === 'waitlist' ? 'คำขอนี้อยู่ในคิว — บันทึกผลเมื่อมีห้องว่าง' : 'คำขอนี้รอบันทึกผลการพิจารณา'}
          action={<Button type="primary" onClick={() => setAct(r.can_endorse ? 'endorse' : 'decide')} data-testid="act">{r.can_endorse ? 'รับรอง / ไม่รับรอง' : 'บันทึกผล'}</Button>} />}
        {r.status === 'approved' && <Alert type="success" showIcon style={{ marginBottom: 16 }} title={`อนุมัติแล้ว${r.room_note ? ` · ${r.room_note}` : ''}`} description={r.result_note ?? 'ติดต่องานบริหารงานทั่วไปเพื่อนัดรับกุญแจ'} />}
        {r.status === 'rejected' && <Alert type="error" showIcon style={{ marginBottom: 16 }} title="ไม่อนุมัติ" description={r.result_note} />}
        {r.status === 'waitlist' && !r.can_decide && <Alert type="info" showIcon style={{ marginBottom: 16 }} title="ผ่านการพิจารณา รอคิวห้องว่าง" description={r.result_note ?? 'งานบริหารงานทั่วไปจะแจ้งเมื่อมีห้องว่าง'} />}
        <Steps size="small" orientation="vertical" current={-1} items={progressItems(r)} style={{ marginBottom: 12 }} />
        <Descriptions size="small" column={1} bordered items={[
          { key: 'n', label: 'ผู้ขอ', children: <>{r.requester_name}<div><Text type="secondary" style={{ fontSize: 12 }}>{[r.position, r.unit_name].filter(Boolean).join(' · ')}</Text></div></> },
          { key: 'ph', label: 'โทรศัพท์', children: r.phone },
          { key: 'r', label: 'เหตุผล', children: <ul style={{ margin: 0, paddingLeft: 18 }}>{r.reasons.map(x => <li key={x}>{REASON_LABEL[x] ?? x}{x === 'other' && r.other_reason ? `: ${r.other_reason}` : ''}{x === 'not_phayao_resident' && r.hometown ? ` (${r.hometown})` : ''}{x === 'far_from_hospital' && r.distance_km != null ? ` (${r.distance_km} กม.)` : ''}</li>)}</ul> },
          { key: 'f', label: 'ผู้พักร่วม', children: r.family_members ? `${r.family_members} คน` : 'พักคนเดียว' },
          ...(r.additional_info ? [{ key: 'a', label: 'รายละเอียดเพิ่มเติม', children: r.additional_info }] : []),
          { key: 'c', label: 'ยื่นเมื่อ', children: thDate(r.created_at) },
        ]} />
        <Title level={5} style={{ marginTop: 20 }}>ประวัติ</Title>
        <Timeline items={(r.actions ?? []).map(a => ({
          color: a.action === 'rejected' ? 'red' : a.action === 'approved' || a.action === 'endorsed' ? 'green' : a.action === 'cancelled' ? 'gray' : 'blue',
          content: <><b>{ACTION_LABEL[a.action] ?? a.action}</b> · {a.level_name} {a.is_acting ? '(รักษาการ) ' : ''}{a.actor_name}
            <div><Text type="secondary" style={{ fontSize: 12 }}>{thDate(a.acted_at)}</Text></div>{a.comment && <div style={{ fontSize: 13 }}>“{a.comment}”</div>}</>,
        }))} />
      </>}
      {act && r && <ActModal mode={act} r={r} onClose={() => setAct(null)} onDone={() => { setAct(null); onChanged(); reload() }} />}
    </Drawer>
  )
}

const ActModal = ({ mode, r, onClose, onDone }: { mode: 'endorse' | 'decide'; r: Req; onClose: () => void; onDone: () => void }) => {
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const opts = mode === 'endorse'
    ? [{ value: 'endorsed', label: 'รับรอง' }, { value: 'rejected', label: 'ไม่รับรอง' }]
    : [{ value: 'approved', label: 'อนุมัติ' }, ...(r.status === 'waitlist' ? [] : [{ value: 'waitlist', label: 'รอคิวห้องว่าง' }]), { value: 'rejected', label: 'ไม่อนุมัติ' }]
  const result = Form.useWatch('result', form) as string | undefined
  const save = async () => {
    const v = await form.validateFields().catch(() => null)
    if (!v) return
    setSaving(true)
    try {
      const res = await fetch(`${API}/requests/${r.id}/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.success) { if (j.field) form.setFields([{ name: j.field, errors: [j.message] }]); throw new Error(j.message || 'บันทึกไม่สำเร็จ') }
      message.success(j.message || 'บันทึกแล้ว'); onDone()
    } catch (e) { message.error((e as Error).message) } finally { setSaving(false) }
  }
  const noteRequired = result === 'rejected'
  return (
    <Modal open title={mode === 'endorse' ? `รับรองคำขอของ ${r.requester_name}` : `บันทึกผลการพิจารณา — ${r.requester_name}`} onCancel={onClose} onOk={save} confirmLoading={saving} okText="บันทึก" cancelText="ปิด" destroyOnHidden>
      <Form form={form} layout="vertical" initialValues={{ result: opts[0].value }}>
        <Form.Item name="result" label="ผล"><Segmented block options={opts} /></Form.Item>
        {mode === 'decide' && result === 'approved' && <Form.Item name="room_note" label="ห้อง/อาคารที่จัดให้"><Input maxLength={200} placeholder="เช่น แฟลต 2 ห้อง 204" /></Form.Item>}
        <Form.Item name={mode === 'endorse' ? 'comment' : 'note'} label={noteRequired ? 'เหตุผล' : 'ความเห็น / หมายเหตุ'} rules={[{ required: noteRequired, whitespace: true, message: 'กรุณาระบุเหตุผล' }]}>
          <Input.TextArea rows={3} maxLength={500} showCount />
        </Form.Item>
      </Form>
    </Modal>
  )
}

// ── ตารางรายการ ──
const ListTable = ({ rows, loading, onOpen, who }: { rows: Req[]; loading: boolean; onOpen: (id: number) => void; who: boolean }) => {
  const cols: ColumnsType<Req> = [
    { title: '#', dataIndex: 'id', width: 64 },
    ...(who ? [{ title: 'ผู้ขอ', key: 'who', render: (_: unknown, r: Req) => <><b>{r.requester_name}</b><div><Text type="secondary" style={{ fontSize: 12 }}>{[r.position, r.unit_name].filter(Boolean).join(' · ')}</Text></div></> }] : []),
    { title: 'เหตุผล', key: 'reasons', responsive: ['md'], render: (_: unknown, r) => <span style={{ fontSize: 12.5 }}>{r.reasons.map(x => REASON_LABEL[x] ?? x).join(' · ')}</span> },
    { title: 'ยื่นเมื่อ', dataIndex: 'created_at', width: 150, render: (v: string) => thDate(v) },
    { title: 'สถานะ', key: 'st', width: 230, render: (_: unknown, r) => <><StatusTag s={r.status} />{r.waiting_for && <div><Text type="secondary" style={{ fontSize: 12 }}>รอ{r.waiting_for.level_name}{r.stage === 'chain' ? ` (${r.waiting_for.approver_name})` : ''}</Text></div>}</> },
    { title: '', key: 'go', width: 110, align: 'right', render: (_: unknown, r) => <Button size="small" type={r.can_endorse || r.can_decide ? 'primary' : 'default'} onClick={() => onOpen(r.id)}>{r.can_endorse ? 'รับรอง' : r.can_decide ? 'บันทึกผล' : 'ดู'}</Button> },
  ]
  return <Table size="small" rowKey="id" loading={loading} dataSource={rows} columns={cols} pagination={{ pageSize: 20, hideOnSinglePage: true }} onRow={r => ({ onDoubleClick: () => onOpen(r.id) })}
    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="ไม่มีรายการ" /> }} scroll={{ x: 760 }} />
}

const PageContent = () => {
  const { message } = App.useApp()
  const [meta, setMeta] = useState<Meta | null>(null)
  const [tab, setTab] = useState('request')
  const [rows, setRows] = useState<Req[]>([])
  const [open, setOpen] = useState<Req | null>(null)
  const [loading, setLoading] = useState(false)
  const [detail, setDetail] = useState<number | null>(null)
  const [editing, setEditing] = useState<Req | null>(null)
  const [officerStatus, setOfficerStatus] = useState<string>('')
  const [error, setError] = useState<string | null>(null)

  const loadMeta = useCallback(async () => {
    try {
      const m = await api<Meta>('meta'); setMeta(m); setError(null)
      setOpen(m.open_id ? await api<Req>(`requests/${m.open_id}`) : null)
    } catch (e) { setError((e as Error).message) }
  }, [])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- โหลดข้อมูลจาก API
  useEffect(() => { loadMeta() }, [loadMeta])

  const scope = tab === 'endorse' ? 'endorse' : tab === 'officer' ? 'officer' : tab === 'mine' ? 'mine' : null
  const loadList = useCallback(async () => {
    if (!scope) return
    setLoading(true)
    try { setRows(await api<Req[]>(`requests?scope=${scope}${scope === 'officer' && officerStatus ? `&status=${encodeURIComponent(officerStatus)}` : ''}`)) }
    catch (e) { message.error((e as Error).message) } finally { setLoading(false) }
  }, [scope, officerStatus, message])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- โหลดรายการตามแท็บ
  useEffect(() => { loadList() }, [loadList])

  const refresh = () => { loadMeta(); loadList() }
  const counts = meta?.counts
  const items = useMemo(() => {
    if (!meta) return []
    const requestTab = editing
      ? <RequestForm meta={meta} edit={editing} onDone={id => { setEditing(null); refresh(); setDetail(id) }} onCancelEdit={() => setEditing(null)} />
      : open ? (
        <Card style={{ borderRadius: 16 }} data-testid="open-request">
          <Space wrap style={{ marginBottom: 12 }}><Title level={4} style={{ margin: 0 }}>คำขอของคุณ #{open.id}</Title><StatusTag s={open.status} /></Space>
          <Paragraph type="secondary">{open.waiting_for ? `ตอนนี้รอ${open.waiting_for.level_name} (${open.waiting_for.is_acting ? 'รักษาการ ' : ''}${open.waiting_for.approver_name})` : open.result_note}</Paragraph>
          <Steps size="small" current={-1} items={progressItems(open)} responsive style={{ marginBottom: 16 }} />
          <Space wrap>
            <Button type="primary" onClick={() => setDetail(open.id)}>ดูรายละเอียด</Button>
            {open.can_edit && <Button icon={<EditOutlined />} onClick={() => setEditing(open)}>แก้ไขคำขอ</Button>}
          </Space>
          <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12, marginBottom: 0 }}>มีคำขอที่ยังพิจารณาอยู่ได้ครั้งละ ๑ รายการ — ต้องการเปลี่ยนแปลงหลังหัวหน้ารับรองแล้ว ให้ยกเลิกแล้วยื่นใหม่</Paragraph>
        </Card>
      ) : <RequestForm meta={meta} edit={null} onDone={id => { refresh(); setDetail(id) }} />
    return [
      { key: 'request', label: open && !editing ? 'คำขอปัจจุบัน' : 'ยื่นคำขอ', children: requestTab },
      { key: 'mine', label: 'ประวัติคำขอของฉัน', children: <Card style={{ borderRadius: 16 }} styles={{ body: { padding: 12 } }}><ListTable rows={rows} loading={loading} onOpen={setDetail} who={false} /></Card> },
      ...(meta.is_approver ? [{ key: 'endorse', label: <Badge count={counts?.to_endorse} size="small" offset={[8, -2]}>รอฉันรับรอง</Badge>, children: <Card style={{ borderRadius: 16 }} styles={{ body: { padding: 12 } }}><ListTable rows={rows} loading={loading} onOpen={setDetail} who /></Card> }] : []),
      ...(meta.is_officer ? [{
        key: 'officer', label: <Badge count={counts?.to_decide} size="small" offset={[8, -2]}>พิจารณาคำขอ</Badge>, children: <Card style={{ borderRadius: 16 }} styles={{ body: { padding: 12 } }}>
          <Segmented style={{ marginBottom: 12 }} value={officerStatus} onChange={v => setOfficerStatus(String(v))} options={[
            { value: '', label: 'ทั้งหมด' }, { value: 'pending', label: 'กำลังพิจารณา' }, { value: 'waitlist', label: 'รอคิว' }, { value: 'approved', label: 'อนุมัติ' }, { value: 'rejected', label: 'ไม่อนุมัติ' }, { value: 'cancelled', label: 'ยกเลิก' },
          ]} />
          <ListTable rows={rows} loading={loading} onOpen={setDetail} who /></Card>,
      }] : []),
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh อ่านค่าล่าสุดเสมอ
  }, [meta, open, editing, rows, loading, counts, officerStatus])

  if (error && !meta) return <Result status="warning" title={error} extra={<Button onClick={loadMeta}>ลองใหม่</Button>} />
  return (
    <>
      <Card style={{ background: 'linear-gradient(135deg, #92400e 0%, #d97706 55%, #f59e0b 100%)', border: 'none', borderRadius: 16, marginBottom: 20 }}>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center justify-center rounded-2xl" style={{ width: 56, height: 56, backgroundColor: 'rgba(255,255,255,0.18)' }}><FaBed className="text-2xl text-white" /></div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <Title level={3} style={{ color: '#fff', margin: 0 }}>ขอห้องพัก / บ้านพักเจ้าหน้าที่</Title>
            <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 14 }}>ยื่นคำขอ → หัวหน้ารับรอง → งานบริหารงานทั่วไปพิจารณาตามมติคณะกรรมการ</Text>
          </div>
          <Button icon={<ReloadOutlined />} onClick={refresh}>โหลดใหม่</Button>
        </div>
      </Card>
      {!meta ? <Card loading style={{ borderRadius: 16 }} /> : <Tabs activeKey={tab} onChange={k => { setRows([]); setTab(k) }} items={items} />}
      {detail != null && <RequestDetail key={detail} id={detail} onClose={() => setDetail(null)} onChanged={refresh}
        onEdit={r => { setDetail(null); setTab('request'); setEditing(r) }} />}
    </>
  )
}

export default function RoomBookingPage() {
  const { mode } = useThemeMode()
  const isDark = mode === 'dark'
  return (
    <ConfigProvider theme={{ algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm, token: { colorPrimary: PRIMARY, borderRadius: 8 } }}>
      <App>
        <div className="min-h-screen w-full bg-app-bg text-app-text">
          <Navbar />
          <div className="p-4 md:p-8 max-w-[1300px] mx-auto">
            <Breadcrumb className="mb-4" items={[
              { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
              { href: '/general', title: 'งานบริหารงานทั่วไป' },
              { title: 'ขอห้องพักเจ้าหน้าที่' },
            ]} />
            <PageContent />
          </div>
        </div>
      </App>
    </ConfigProvider>
  )
}
