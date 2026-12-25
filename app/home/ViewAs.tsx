'use client'
// ช่อง "ดูแบบผู้ใช้" หน้าโฮม (เฉพาะ ADMIN) — เลือกบุคลากรเพื่อดูว่าคนนั้นเห็นเมนูอะไรบ้าง ดูอย่างเดียว ไม่ได้เข้าใช้งานแทน
// ใช้ API เดียวกับช่องดูแบบเจ้าหน้าที่ในหน้าระบบลา (/api/v1/hr/leave-access-preview — backend ตรวจว่าเป็น ADMIN)
import React, { useRef, useState } from 'react'
import { Alert, Button, Select, Tag } from 'antd'
import { UserSwitchOutlined } from '@ant-design/icons'
import { normalizeRoles } from '../lib/menuAccess'
import s from './home.module.css'

/** สิทธิ์ของคนที่กำลังดูแทน — ใช้กรองเมนูแทนสิทธิ์ของผู้ดูแลระบบเอง */
export interface ViewAccess { id: number; name: string; active: boolean; roles: string[]; isLeaveApprover: boolean; isDirector: boolean }
/** null = ดูของตัวเอง · 'pending' = เลือกแล้วแต่ยังไม่ได้สิทธิ์ (กำลังโหลด) ห้ามแสดงเมนูของตัวเองปนไป */
export type ViewState = ViewAccess | 'pending' | null

interface UserRow { id: number; is_active?: string; pname?: string; fname?: string; lname?: string; position_name?: string; level_name?: string }

/** ตำแหน่ง + ระดับ เช่น พยาบาลวิชาชีพชำนาญการ · ระดับแบบรหัส (ช 2) เว้นวรรค · ไม่มีระดับหรือเป็น "-" แสดงแค่ตำแหน่ง */
const positionText = (u: UserRow) => {
  const [pos, level] = [u.position_name, u.level_name].map(v => { const t = (v ?? '').trim(); return t === '-' ? '' : t })
  return pos && level ? `${pos}${/\d/.test(level) ? ' ' : ''}${level}` : pos || level
}

export function ViewAs({ view, menuCount, onChange }: { view: ViewState; menuCount: number; onChange: (v: ViewState) => void }) {
  const [options, setOptions] = useState<{ value: number; label: string }[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef<number | null>(null)

  // โหลดรายชื่อเมื่อเปิดช่องครั้งแรกเท่านั้น (รายชื่อทั้งโรงพยาบาล ไม่ต้องโหลดทุกครั้งที่เข้าหน้าโฮม)
  const loadStaff = async () => {
    if (options || loading) return
    setLoading(true)
    try {
      const j = await (await fetch('/api/v1/users')).json()
      if (!j?.success || !Array.isArray(j.data)) throw new Error()
      setOptions((j.data as UserRow[]).filter(u => u.is_active !== 'N').map(u => ({
        value: Number(u.id),
        label: [`${u.pname ?? ''}${u.fname ?? ''} ${u.lname ?? ''}`.trim(), positionText(u)].filter(Boolean).join(' · '),
      })))
      setError(null)
    } catch {
      setError('โหลดรายชื่อบุคลากรไม่สำเร็จ ลองเปิดช่องเลือกอีกครั้ง')
    } finally {
      setLoading(false)
    }
  }

  const pick = async (id: number | null) => {
    latest.current = id
    setPicked(id); setError(null)
    if (id == null) return onChange(null)
    onChange('pending')
    try {
      const j = await (await fetch(`/api/v1/hr/leave-access-preview?user_id=${id}`)).json()
      if (latest.current !== id) return   // เลือกคนอื่นไปแล้วระหว่างรอ
      if (!j?.success) throw new Error(j?.message)
      onChange({
        id, name: j.data.user.name, active: !!j.data.user.is_active, roles: normalizeRoles(j.data.roles),
        isLeaveApprover: !!j.data.approver?.is_approver, isDirector: !!j.data.approver?.is_director,
      })
    } catch (e) {
      if (latest.current !== id) return
      setPicked(null); onChange(null)   // กลับเป็นเมนูของตัวเอง ไม่ค้างหน้าโหลด
      setError((e as Error).message || 'โหลดสิทธิ์ของผู้ใช้ไม่สำเร็จ')
    }
  }

  const shown = view && view !== 'pending' ? view : null
  return (
    <section className={s.viewAs} aria-label="ดูแบบผู้ใช้">
      <div className={s.viewAsRow}>
        <label htmlFor="view-as" className={s.viewAsLabel}><UserSwitchOutlined /> ดูแบบผู้ใช้ (ADMIN)</label>
        <Select
          id="view-as" allowClear style={{ flex: '1 1 280px', maxWidth: 520, minWidth: 0 }}
          placeholder="ดูของตัวเอง หรือค้นหาชื่อเพื่อดูว่าเห็นเมนูอะไรบ้าง"
          showSearch={{ optionFilterProp: 'label' }} options={options ?? []} loading={loading}
          notFoundContent={loading ? 'กำลังโหลดรายชื่อ...' : 'ไม่พบรายชื่อ'}
          value={picked ?? undefined}
          onOpenChange={o => { if (o) void loadStaff() }}
          onChange={(v?: number) => void pick(v ?? null)}
        />
        {picked != null && <Button onClick={() => void pick(null)}>กลับเป็นของฉัน</Button>}
      </div>
      {error && <Alert type="error" showIcon title={error} style={{ marginTop: 10 }} />}
      {shown && (
        <div className={s.viewAsInfo} role="status">
          <b>กำลังดูแบบ {shown.name}{shown.active ? '' : ' (บัญชีปิดใช้งาน)'}</b> เห็นเมนูหน้าหลัก {menuCount} เมนู · ดูอย่างเดียว กดเข้าเมนูไม่ได้
          <div className={s.viewAsTags}>
            <span>สิทธิ์ (Role):</span>
            {shown.roles.length ? shown.roles.map(r => <Tag key={r} style={{ margin: 0 }}>{r}</Tag>) : <span>ไม่มี</span>}
            {shown.isDirector && <Tag color="green" style={{ margin: 0 }}>ผอ. / รักษาการ ผอ.</Tag>}
            {shown.isLeaveApprover && !shown.isDirector && <Tag color="green" style={{ margin: 0 }}>อนุมัติการลาได้</Tag>}
          </div>
        </div>
      )}
    </section>
  )
}
