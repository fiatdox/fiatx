'use client'
// HIS User Sessions — ใครล็อกอิน HOSxP อยู่บ้าง (ชื่อจริง ตำแหน่ง เครื่อง) และบังคับออกจากระบบ · เฉพาะเจ้าหน้าที่ IT
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, App, Button, ConfigProvider, Input, Table } from 'antd'
import type { TableColumnsType } from 'antd'
import { DeleteOutlined, HomeOutlined, LogoutOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { FaUserClock } from 'react-icons/fa'
import Swal from 'sweetalert2'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import Navbar from '@/app/components/Navbar'
import { AppThemeProvider, useThemeMode } from '@/app/components/ThemeProvider'
import b from '@/app/components/board/board.module.css'
import s from './his.module.css'

interface OnlineUser {
  key: string
  onlineid: string | number
  kskloginname: string
  fullname: string | null
  position: string | null
  /** ชื่อในทะเบียนเจ้าหน้าที่ HIS เฉพาะเมื่อไม่ตรงกับชื่อของล็อกอิน */
  registry_name: string | null
  login_time: string | null   // YYYY-MM-DD HH:mm
  computername: string | null
  servername: string | null
  client_version: string | null
  department: string | null
}

// ข้อความจาก HIS ใส่ลง html ของ Swal ต้อง escape ก่อน
const esc = (v: string | null | undefined) =>
  String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!))
const who = (u: OnlineUser) => `<b>${esc(u.fullname || u.kskloginname)}</b> (${esc(u.kskloginname)})`
/** "2026-12-22 08:15" → 22/12/2569 08:15 น. */
const fmtTime = (v: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(v ?? '')
  return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543} ${m[4]} น.` : '-'
}
const SWAL = { background: 'var(--app-surface)', color: 'var(--app-text)' }
const by = (f: (u: OnlineUser) => string | null) => (x: OnlineUser, y: OnlineUser) => (f(x) ?? '').localeCompare(f(y) ?? '', 'th')

const fetchSessions = async (): Promise<OnlineUser[]> => {
  const res = await fetch('/api/v1/his/sessions', { cache: 'no-store' })
  if (!res.ok) throw new Error(res.status === 403 ? 'หน้านี้สำหรับเจ้าหน้าที่งานคอมพิวเตอร์เท่านั้น' : 'โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่')
  const data: Omit<OnlineUser, 'key'>[] = await res.json()
  return data.map((d, i) => ({ ...d, key: String(d.onlineid ?? i) }))
}

const PageContent = () => {
  const { message } = App.useApp()
  const [users, setUsers] = useState<OnlineUser[]>([])
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [searchText, setSearchText] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => fetchSessions()
    .then(x => { setUsers(x); setError(null) }, e => setError((e as Error).message))
    .finally(() => setLoading(false)), [])
  useEffect(() => { void load() }, [load])

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    if (!q) return users
    return users.filter(u => [u.fullname, u.kskloginname, u.position, u.registry_name, u.computername, u.department, u.servername]
      .some(v => (v ?? '').toLowerCase().includes(q)))
  }, [users, searchText])

  const refresh = () => {
    setLoading(true)
    setSelectedRowKeys([])
    void load()
  }

  /** ยืนยัน → ลบ → เอาออกจากรายการเฉพาะเมื่อ backend ลบสำเร็จจริง */
  const clear = async (list: OnlineUser[]) => {
    const { isConfirmed } = await Swal.fire({
      ...SWAL, icon: 'warning', showCancelButton: true,
      title: list.length === 1 ? 'บังคับออกจากระบบ HIS?' : `บังคับออกจากระบบ HIS ${list.length} รายการ?`,
      html: `<div style="text-align:left;max-height:240px;overflow-y:auto;border:1px solid #94a3b8;padding:10px 14px;border-radius:8px;font-size:15px;line-height:1.7">
        ${list.map(u => `<div>${who(u)}<br/>เครื่อง ${esc(u.computername) || '-'} · ${esc(u.department) || '-'}</div>`).join('<hr style="margin:6px 0;border:0;border-top:1px solid #94a3b8"/>')}
      </div><div style="margin-top:10px;font-size:14px">งานที่ผู้ใช้ยังไม่ได้บันทึกอาจหาย</div>`,
      confirmButtonText: 'บังคับออก', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#b91c1c', cancelButtonColor: '#475569', focusCancel: true,
    })
    if (!isConfirmed) return
    try {
      const res = list.length === 1
        ? await fetch(`/api/v1/his/sessions/${encodeURIComponent(String(list[0].onlineid))}`, { method: 'DELETE' })
        : await fetch('/api/v1/his/sessions', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: list.map(u => u.onlineid) }) })
      // 404 = ผู้ใช้ออกจากระบบไปเองก่อนแล้ว
      if (!res.ok && res.status !== 404) throw new Error()
      const keys = new Set(list.map(u => u.key))
      setUsers(prev => prev.filter(u => !keys.has(u.key)))
      setSelectedRowKeys(prev => prev.filter(k => !keys.has(String(k))))
      message.success(res.status === 404 ? 'ผู้ใช้ออกจากระบบไปก่อนแล้ว' : `บังคับออกจากระบบแล้ว ${list.length} รายการ`)
    } catch {
      void Swal.fire({ ...SWAL, icon: 'error', title: 'บังคับออกไม่สำเร็จ', text: 'ผู้ใช้ยังอยู่ในระบบ กรุณาลองใหม่', confirmButtonColor: '#475569' })
    }
  }

  const selected = users.filter(u => selectedRowKeys.includes(u.key))

  const columns: TableColumnsType<OnlineUser> = [
    {
      title: 'ผู้ใช้งาน', key: 'user', width: 340, sorter: by(u => u.fullname),
      render: (_, u) => (
        <>
          <div className={s.name}>{u.fullname || 'ไม่พบชื่อใน HIS'}</div>
          <div className={s.meta}><span className={s.login}>{u.kskloginname}</span>{u.position}</div>
          {u.registry_name && <div className={s.diff}>ทะเบียนเจ้าหน้าที่ใช้ชื่อ {u.registry_name}</div>}
        </>
      ),
    },
    { title: 'แผนก', dataIndex: 'department', key: 'department', width: 210, sorter: by(u => u.department), render: v => <span className={s.main}>{v || '-'}</span> },
    {
      title: 'เครื่อง', key: 'computer', width: 200, sorter: by(u => u.computername),
      render: (_, u) => <><div className={s.main}>{u.computername || '-'}</div><div className={s.sub}>Server {u.servername || '-'}</div></>,
    },
    { title: 'เข้าใช้เมื่อ', dataIndex: 'login_time', key: 'login_time', width: 175, sorter: by(u => u.login_time), render: v => <span className={s.main}>{fmtTime(v)}</span> },
    { title: 'เวอร์ชัน', dataIndex: 'client_version', key: 'client_version', width: 130, render: v => <span className={s.sub}>{v || '-'}</span> },
    {
      title: '', key: 'action', width: 130, align: 'center',
      render: (_, u) => (
        <Button danger type="primary" icon={<LogoutOutlined />} aria-label={`บังคับ ${u.fullname || u.kskloginname} ออกจากระบบ`} onClick={() => void clear([u])}>บังคับออก</Button>
      ),
    },
  ]

  return (
    <div className={`min-h-screen bg-app-bg text-app-text ${s.page}`}>
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1500, margin: '0 auto' }}>
        <Breadcrumb
          className="mb-6"
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { title: 'งานคอมพิวเตอร์และเทคโนโลยีสารสนเทศ' },
            { title: 'HIS User Sessions' },
          ]}
        />

        <section className={b.hero} aria-labelledby="his-title">
          <div>
            <h1 id="his-title" className={s.title} style={{ display: 'flex', alignItems: 'center', gap: 12 }}><FaUserClock /> HIS User Sessions</h1>
            <p className={b.heroLead} style={{ marginBottom: 0 }}>ผู้ที่ล็อกอินระบบ HIS อยู่ขณะนี้ เลือกแล้วบังคับออกจากระบบได้</p>
          </div>
          <div className={b.bigPct}>{loading && !users.length ? '–' : users.length}<small> ออนไลน์</small></div>
        </section>

        <div className={s.toolbar}>
          <Input
            className={s.search} size="large" allowClear prefix={<SearchOutlined />}
            placeholder="ค้นหาชื่อ ล็อกอิน ตำแหน่ง แผนก หรือเครื่อง" aria-label="ค้นหาผู้ใช้งานออนไลน์"
            value={searchText} onChange={e => setSearchText(e.target.value)}
          />
          <span className={s.found}>{searchText.trim() ? `พบ ${filtered.length} รายการ` : ''}{selected.length ? `${searchText.trim() ? ' · ' : ''}เลือกแล้ว ${selected.length} รายการ` : ''}</span>
          <div className={s.actions}>
            {selected.length > 0 && <Button size="large" onClick={() => setSelectedRowKeys([])}>ยกเลิกการเลือก</Button>}
            <Button size="large" icon={<ReloadOutlined />} onClick={refresh} loading={loading}>โหลดใหม่</Button>
            {selected.length > 0 && <Button size="large" type="primary" danger icon={<DeleteOutlined />} onClick={() => void clear(selected)}>บังคับออกที่เลือก ({selected.length})</Button>}
          </div>
        </div>

        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 14 }} />}
        <Table
          className={s.table} rowKey="key" loading={loading} columns={columns} dataSource={filtered} scroll={{ x: 1240 }}
          rowSelection={{ selectedRowKeys, onChange: setSelectedRowKeys, columnWidth: 60, getCheckboxProps: u => ({ title: `เลือก ${u.fullname || u.kskloginname}` }) }}
          locale={{ emptyText: searchText.trim() ? 'ไม่พบผู้ใช้ตามคำค้น' : 'ไม่มีผู้ใช้ออนไลน์' }}
          pagination={{ defaultPageSize: 15, showSizeChanger: true, showTotal: n => <span className={s.found}>ทั้งหมด {n} รายการ</span> }}
        />
      </main>
    </div>
  )
}

export default function HisUsersSessionPage() {
  const isDark = useThemeMode().mode === 'dark'
  return (
    <AppThemeProvider>
      <ConfigProvider
        theme={{
          token: {
            colorBorder: isDark ? '#94a3b8' : '#475569', lineWidth: 1.5, colorText: isDark ? '#f1f5f9' : '#0f172a',
            colorTextPlaceholder: isDark ? '#cbd5e1' : '#475569', colorError: '#991b1b',
          },
          components: {
            Breadcrumb: { itemColor: isDark ? '#cbd5e1' : '#334155', linkColor: isDark ? '#cbd5e1' : '#334155', separatorColor: isDark ? '#cbd5e1' : '#334155' },
            Table: {
              headerBg: isDark ? '#0f5c53' : '#00564a', headerColor: '#ffffff', headerSortActiveBg: isDark ? '#0c4b44' : '#003d34', headerSortHoverBg: isDark ? '#0c4b44' : '#003d34',
              headerSplitColor: 'transparent', bodySortBg: 'transparent',
            },
            Pagination: isDark ? { itemActiveColor: '#5eead4', itemActiveColorHover: '#99f6e4' } : { itemActiveColor: '#00493e' },
          },
        }}
      >
        <PageContent />
      </ConfigProvider>
    </AppThemeProvider>
  )
}
