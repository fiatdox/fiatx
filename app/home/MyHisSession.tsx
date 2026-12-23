'use client'
// เคลียร์ session HOSxP ที่ค้างของตัวเอง — เปิดจากการ์ดในหน้าโฮม
// backend หาเจ้าของจากเลขบัตรประชาชนของผู้ล็อกอิน หน้านี้ไม่ส่งเลขบัตรหรือชื่อล็อกอิน
import React, { useEffect, useState } from 'react'
import { Alert, App, Button, Checkbox, ConfigProvider, Modal, Skeleton } from 'antd'
import { DesktopOutlined, ReloadOutlined, UnlockOutlined } from '@ant-design/icons'

interface Session { onlineid: string; login: string; computername: string | null; department: string | null; login_time: string | null; /** ชื่อใน HOSxP เมื่อไม่ตรงกับผู้ใช้ (บัญชีใช้ร่วมกัน/คนอื่นใช้ต่อ) */ other_name: string | null }
interface Mine { reason: 'no_id' | 'no_match' | null; sessions: Session[] }

const API = '/api/v1/his/my-sessions'
const read = async <T,>(res: Response): Promise<T> => {
  const j = await res.json().catch(() => null)
  if (!res.ok || !j?.success) throw new Error(j?.message ?? 'ทำรายการไม่สำเร็จ กรุณาลองใหม่')
  return j.data as T
}
const fetchMine = () => fetch(API, { cache: 'no-store' }).then(r => read<Mine>(r))
const fmtTime = (v: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(v ?? '')
  return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543} ${m[4]} น.` : '-'
}
const REASON: Record<NonNullable<Mine['reason']>, string> = {
  no_id: 'ทะเบียนบุคลากรของคุณยังไม่มีเลขบัตรประชาชนที่ถูกต้อง',
  no_match: 'ไม่พบล็อกอิน HOSxP ที่เลขบัตรประชาชนตรงกับคุณ',
}

function Body({ onDone }: { onDone: () => void }) {
  const { message } = App.useApp()
  const [mine, setMine] = useState<Mine | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const apply = (x: Mine) => { setMine(x); setError(null); setPicked(x.sessions.filter(v => !v.other_name).map(v => v.onlineid)) }   // บัญชีที่ชื่อไม่ตรงต้องเลือกเอง
  useEffect(() => {
    let alive = true
    fetchMine().then(x => { if (alive) apply(x) }, e => { if (alive) setError((e as Error).message) })
    return () => { alive = false }
  }, [])
  const reload = async () => {
    setBusy(true)
    await fetchMine().then(apply, e => setError((e as Error).message))
    setBusy(false)
  }
  const clear = async () => {
    setBusy(true)
    try {
      const r = await read<{ cleared: number }>(await fetch(API, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: picked }) }))
      message.success(`เคลียร์แล้ว ${r.cleared} รายการ ล็อกอิน HOSxP ได้เลย`)
      onDone()
    } catch (e) {
      message.error((e as Error).message)
      await reload()
    } finally {
      setBusy(false)
    }
  }

  const again = <Button icon={<ReloadOutlined />} onClick={() => void reload()} loading={busy}>ตรวจอีกครั้ง</Button>
  if (error) return <Alert type="error" showIcon title={error} action={again} />
  if (!mine) return <Skeleton active paragraph={{ rows: 3 }} />
  if (mine.reason) return <Alert type="warning" showIcon title={REASON[mine.reason]} description="กรุณาติดต่องานคอมพิวเตอร์ให้เคลียร์และแก้ข้อมูลให้ตรงกัน" />
  if (!mine.sessions.length) {
    return (
      <Alert
        type="success" showIcon title="ไม่มีล็อกอิน HOSxP ของคุณค้างอยู่" action={again}
        description="ถ้ายังล็อกอินไม่ได้ ให้ตรวจชื่อผู้ใช้และรหัสผ่าน หรือติดต่องานคอมพิวเตอร์"
      />
    )
  }
  return (
    <>
      <p style={{ margin: '0 0 12px', fontSize: 15, color: 'var(--app-text)' }}>ล็อกอินของคุณยังค้างอยู่ที่เครื่องต่อไปนี้ เลือกรายการที่ต้องการเคลียร์</p>
      <div style={{ display: 'grid', gap: 10 }}>
        {mine.sessions.map(v => {
          const on = picked.includes(v.onlineid)
          return (
            <Checkbox
              key={v.onlineid} checked={on} disabled={busy}
              onChange={e => setPicked(p => (e.target.checked ? [...p, v.onlineid] : p.filter(x => x !== v.onlineid)))}
              style={{ padding: '12px 14px', border: `1px solid ${on ? '#0f766e' : 'var(--app-border-strong)'}`, borderRadius: 12, width: '100%', background: on ? 'rgba(15, 118, 110, .1)' : undefined }}
            >
              <span style={{ display: 'block', fontSize: 16, fontWeight: 700, color: 'var(--app-text)' }}><DesktopOutlined /> {v.computername || 'ไม่ทราบชื่อเครื่อง'}</span>
              <span style={{ display: 'block', fontSize: 14, color: 'var(--app-text)' }}>ล็อกอิน {v.login}{v.department ? ` · ${v.department}` : ''}</span>
              <span style={{ display: 'block', fontSize: 14, color: 'var(--app-text)' }}>เข้าใช้เมื่อ {fmtTime(v.login_time)}</span>
              {v.other_name && <span style={{ display: 'block', marginTop: 6, padding: '6px 10px', borderRadius: 8, fontSize: 14, color: 'var(--app-text)', background: 'rgba(245, 158, 11, .18)' }}>ล็อกอินนี้ใน HOSxP ชื่อ &quot;{v.other_name}&quot; อาจมีคนอื่นใช้อยู่ เลือกเมื่อแน่ใจเท่านั้น</span>}
            </Checkbox>
          )
        })}
      </div>
      <Alert type="warning" showIcon style={{ margin: '14px 0' }} title="ถ้ายังเปิด HOSxP ใช้งานอยู่ที่เครื่องนั้น งานที่ยังไม่ได้บันทึกอาจหาย" />
      <Button type="primary" danger block size="large" icon={<UnlockOutlined />} loading={busy} disabled={!picked.length} onClick={() => void clear()}>
        เคลียร์ที่เลือก ({picked.length})
      </Button>
    </>
  )
}

export function MyHisSessionModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ConfigProvider theme={{ token: { colorError: '#b91c1c' } }}>
    <Modal open={open} onCancel={onClose} footer={null} width={520} destroyOnHidden title="Clear User Session HOSxP ของฉัน">
      {open && <Body onDone={onClose} />}
    </Modal>
    </ConfigProvider>
  )
}
