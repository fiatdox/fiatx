'use client'
// ข้อมูลระบบสำหรับนักพัฒนา: GitHub repo / ฐานข้อมูล / Data Dictionary / DFD / ER Diagram
// เห็นเฉพาะงาน IT · แก้ไขได้เฉพาะผู้รับงานหรือหัวหน้า (can.plan)
import React, { useState } from 'react'
import { Alert, App, AutoComplete, Button, ConfigProvider, Form, Input } from 'antd'
import { DatabaseOutlined, GithubOutlined, SaveOutlined } from '@ant-design/icons'
import { API, FileSection, readJson, type DevDetail, type TechKind } from './shared'

const SLOTS: { kind: TechKind; title: string }[] = [
  { kind: 'dict', title: 'Data Dictionary' },
  { kind: 'dfd', title: 'DFD (Data Flow Diagram)' },
  { kind: 'erd', title: 'ER Diagram' },
]
const DB_TYPES = ['PostgreSQL', 'MySQL', 'MariaDB', 'SQL Server', 'Oracle', 'SQLite', 'MongoDB'].map(value => ({ value }))
interface TechValues { repo_name: string; repo_url: string; db_name: string; db_type: string; tech_note: string }

export function TechPanel({ d, locked, onChanged, onDirty }: {
  d: DevDetail; locked: string | null; onChanged: () => Promise<void>; onDirty: (dirty: boolean) => void
}) {
  const { message } = App.useApp()
  const [form] = Form.useForm<TechValues>()
  const [saving, setSaving] = useState(false)
  const save = async (v: TechValues) => {
    setSaving(true)
    try {
      await readJson(await fetch(`${API}/${d.id}/tech`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) }))
      onDirty(false)
      await onChanged()
      message.success('บันทึกข้อมูลระบบแล้ว')
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <div>
      <Alert
        type="info" showIcon style={{ marginBottom: 16 }} title={locked ?? 'ข้อมูลส่วนนี้เห็นเฉพาะงานคอมพิวเตอร์ ผู้ยื่นขอไม่เห็น'}
        description={locked ? undefined : 'ต้องระบุ repo และฐานข้อมูลก่อนส่งมอบระบบ · ห้ามใส่รหัสผ่านหรือ token'}
      />
      {/* อ่านอย่างเดียว: ให้ตัวหนังสือชัดเท่าปกติ ไม่จางแบบช่องที่ปิดใช้งาน */}
      <ConfigProvider theme={locked ? { token: { colorTextDisabled: 'var(--app-text)' } } : undefined}>
      <Form
        form={form} layout="vertical" disabled={!!locked || saving} onFinish={save} onValuesChange={() => onDirty(true)}
        initialValues={{ repo_name: d.repo_name ?? '', repo_url: d.repo_url ?? '', db_name: d.db_name ?? '', db_type: d.db_type ?? '', tech_note: d.tech_note ?? '' }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0 16px' }}>
          <Form.Item name="repo_name" label="ชื่อ GitHub repo" rules={[{ required: true, whitespace: true, message: 'ระบุชื่อ repo (ถ้าไม่มีให้ใส่ "ไม่มี")' }]}>
            <Input prefix={<GithubOutlined />} maxLength={200} placeholder="เช่น hospital/meeting-room" />
          </Form.Item>
          <Form.Item
            name="repo_url" label="ลิงก์ repo (ถ้ามี)" rules={[{ type: 'url', message: 'ลิงก์ต้องขึ้นต้นด้วย https://' }]}
            extra={d.repo_url ? <a href={d.repo_url} target="_blank" rel="noopener noreferrer">เปิด repo</a> : undefined}
          >
            <Input maxLength={500} placeholder="https://github.com/..." />
          </Form.Item>
          <Form.Item name="db_name" label="ชื่อฐานข้อมูล (Database)" rules={[{ required: true, whitespace: true, message: 'ระบุชื่อฐานข้อมูล (ถ้าไม่ใช้ให้ใส่ "ไม่มี")' }]}>
            <Input prefix={<DatabaseOutlined />} maxLength={200} placeholder="เช่น meeting_room" />
          </Form.Item>
          <Form.Item name="db_type" label="ชนิดฐานข้อมูล">
            <AutoComplete options={DB_TYPES} maxLength={50} placeholder="เช่น PostgreSQL" />
          </Form.Item>
        </div>
        <Form.Item name="tech_note" label="รายละเอียดเพิ่มเติม">
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 8 }} maxLength={5000} placeholder="เช่น ภาษา/เฟรมเวิร์ก เครื่องที่ติดตั้ง ตารางหลัก ระบบที่เชื่อมต่อ" />
        </Form.Item>
        {!locked && <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>บันทึกข้อมูลระบบ</Button>}
      </Form>
      </ConfigProvider>
      {SLOTS.map(x => <FileSection key={x.kind} title={x.title} kind={x.kind} files={d.files.filter(f => f.kind === x.kind)} detail={d} onChanged={onChanged} viewerId={null} />)}
      <div style={{ fontSize: 12, color: 'var(--app-text-3)', marginTop: 12 }}>แนบเมื่อมี ช่องละไม่เกิน 10 ไฟล์ ไฟล์ละไม่เกิน 10MB (PNG, JPG, PDF, Word, Excel, PowerPoint, draw.io, SQL)</div>
    </div>
  )
}
