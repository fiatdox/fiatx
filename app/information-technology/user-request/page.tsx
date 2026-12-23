'use client'
// ขอรหัสผู้ใช้งานระบบ — รายการคำร้อง ออกรหัส/ปฏิเสธ/ยกเลิก (เฉพาะ IT) และสรุปภาพรวม
import { useState, useMemo, useCallback, useEffect, useRef, type ReactNode } from 'react'
import Cookies from 'js-cookie'
import { Table, Typography, Button, Form, Input, Select, Space, Alert, Spin, App, Drawer, Dropdown } from 'antd'
import {
  HomeOutlined, KeyOutlined, PlusOutlined, EyeOutlined, IdcardOutlined, ReloadOutlined, SafetyCertificateOutlined,
  SearchOutlined, UnorderedListOutlined, BarChartOutlined, MoreOutlined, CloseCircleOutlined, StopOutlined, PrinterOutlined,
} from '@ant-design/icons'
import { FaUserShield } from 'react-icons/fa'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import Navbar from '@/app/components/Navbar'
import { LicenseNoField, fetchLicenseRule, needsLicense, type LicenseRule } from '@/app/components/LicenseNoField'
import { ConsentBox, fetchConsentTerm, printConsentForm, type ConsentTerm } from '@/app/components/UserConsent'
import b from '@/app/components/board/board.module.css'
import m from '@/app/components/clean.module.css'
import { Stat, CleanTheme } from '@/app/components/CleanTheme'
import { Dashboard } from './Dashboard'
import {
  CitizenId, ICON_MAP, STATUS, StatusPill, fmtDate, fmtDateTime, fullName, genPassword, useIsIt, waitDays,
  type CredentialRequest, type DashboardData, type ReqStatus, type SystemOption, type SystemUser,
} from './shared'

const { Text } = Typography

// ── ชิ้นส่วนแสดงผล ──
const Item = ({ label, full, children }: { label: string; full?: boolean; children: ReactNode }) => <div className={full ? m.full : ''}><dt>{label}</dt><dd>{children}</dd></div>
const required = (label: ReactNode, { required: on }: { required: boolean }) => <>{label}{on && <span className={m.req} aria-hidden>*</span>}</>
const DrawerTitle = ({ title, sub }: { title: string; sub?: ReactNode }) => (
  <div><div style={{ fontSize: 18, fontWeight: 700 }}>{title}</div>{sub && <div style={{ fontSize: 14, fontWeight: 400 }}>{sub}</div>}</div>
)
/** ช่อง username / password (ใช้ทั้งออกรหัสให้คำร้อง และ IT เพิ่มเอง) */
const CredentialFields = ({ onRandom }: { onRandom: () => void }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0 16px' }}>
    <Form.Item name="username" label="Username" rules={[{ required: true, message: 'กรุณากำหนด username' }]}>
      <Input prefix={<IdcardOutlined />} placeholder="เช่น somsri.r" autoComplete="off" />
    </Form.Item>
    <Form.Item label="Password" required>
      <Space.Compact style={{ width: '100%' }}>
        <Form.Item name="password" noStyle rules={[{ required: true, message: 'กรุณากำหนด password' }]}>
          <Input prefix={<KeyOutlined />} placeholder="รหัสผ่านที่ตั้งให้ผู้ใช้" autoComplete="off" aria-label="Password" />
        </Form.Item>
        <Button icon={<ReloadOutlined />} onClick={onRandom}>สุ่ม</Button>
      </Space.Compact>
    </Form.Item>
  </div>
)

const PageContent = () => {
  const { message, modal } = App.useApp()

  // ผู้ดำเนินการ (จาก cookie login) — ส่งเป็น "id" ของผู้ใช้ ไม่ใช่ชื่อ/username
  const actor = useMemo(() => {
    try {
      const id = JSON.parse(Cookies.get('user_data') || '{}').id
      return id != null ? String(id) : ''
    } catch { return '' }
  }, [])

  // เจ้าหน้าที่ IT: เห็นเลขบัตรประชาชน + ออกรหัส/ปฏิเสธ/ยกเลิกได้ (หน้านี้ผู้ใช้ทั่วไปเปิดดูได้ · backend ตรวจซ้ำ)
  const isIt = useIsIt()

  const [systems, setSystems] = useState<SystemOption[]>([])
  const [requests, setRequests] = useState<CredentialRequest[]>([])
  const [listLoading, setListLoading] = useState(false)
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [dashFailed, setDashFailed] = useState(false)
  const [total, setTotal] = useState(0)
  const [tab, setTab] = useState<'list' | 'dashboard'>('list')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ReqStatus | null>(null)
  const [systemFilter, setSystemFilter] = useState<number | null>(null)

  // ── Drawer: ออกรหัสให้คำร้อง ──
  const [issueOpen, setIssueOpen] = useState(false)
  const [selected, setSelected] = useState<CredentialRequest | null>(null)
  const [issueForm] = Form.useForm()
  const [issuing, setIssuing] = useState(false)
  const [requesterDetail, setRequesterDetail] = useState<SystemUser | null>(null)
  const [requesterLoading, setRequesterLoading] = useState(false)

  // ── Drawer: IT เพิ่มเอง ──
  const [addOpen, setAddOpen] = useState(false)
  const [addForm] = Form.useForm()
  const [users, setUsers] = useState<SystemUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [pickedUser, setPickedUser] = useState<SystemUser | null>(null)
  const [pickedLoading, setPickedLoading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [addLicenseRule, setAddLicenseRule] = useState<LicenseRule | null>(null)
  const [consentTerm, setConsentTerm] = useState<ConsentTerm | null>(null)
  const addSystemId = Form.useWatch('system_id', addForm) as number | undefined

  // ── Drawer: ดูรายละเอียด ──
  const [viewOpen, setViewOpen] = useState(false)

  // ── lookup ระบบ ──
  const systemByCode = useMemo(
    () => Object.fromEntries(systems.map(s => [s.system_code, s])) as Record<string, SystemOption>,
    [systems],
  )
  const systemById = useMemo(
    () => Object.fromEntries(systems.map(s => [s.id, s])) as Record<number, SystemOption>,
    [systems],
  )

  const systemSelectOptions = useMemo(() => systems.map(s => ({
    value: s.id,
    label: (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <span style={{ color: s.color, display: 'inline-flex' }}>{ICON_MAP[s.icon_key ?? ''] }</span>
        {s.label}
      </span>
    ),
  })), [systems])

  const renderSystem = useCallback((r: CredentialRequest) => {
    const meta = (r.system_code && systemByCode[r.system_code]) || systemById[r.system_id]
    const label = r.system_name ?? meta?.label ?? `#${r.system_id}`
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        {meta && <span style={{ color: meta.color, display: 'inline-flex' }}>{ICON_MAP[meta.icon_key ?? '']}</span>}
        {label}
      </span>
    )
  }, [systemByCode, systemById])

  // ── โหลดข้อมูลจาก API ──
  const loadSystems = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/it/user-requests/systems')
      const data = await res.json()
      const arr = (data?.data ?? []) as Array<Record<string, unknown>>
      setSystems(arr.map(s => ({
        id: Number(s.id),
        system_code: String(s.system_code ?? ''),
        label: String(s.label ?? s.name_th ?? s.system_code ?? ''),
        icon_key: s.icon_key as string | undefined,
        color: s.color as string | undefined,
        requires_license: s.requires_license === 'Y',
      })))
    } catch {
      message.error('โหลดรายการระบบไม่สำเร็จ')
    }
  }, [message])

  // พิมพ์แบบยินยอม — ใช้ข้อตกลงฉบับที่ผู้ขอยอมรับไว้จริง (ไม่ใช่ฉบับปัจจุบัน)
  const handlePrintConsent = async (r: CredentialRequest) => {
    if (!r.consent_term_id) return
    const term = await fetchConsentTerm(r.consent_term_id)
    if (!term) { message.error('โหลดข้อตกลงการใช้งานไม่สำเร็จ'); return }
    if (!printConsentForm({ ...r, system_name: r.system_name ?? systemById[r.system_id]?.label }, term)) {
      message.error('กรุณาอนุญาต popup เพื่อพิมพ์แบบยินยอม')
    }
  }
  const printConsentBtn = (r: CredentialRequest | null) => r?.consent_term_id ? (
    <Button icon={<PrinterOutlined />} onClick={() => void handlePrintConsent(r)}>พิมพ์แบบยินยอม</Button>
  ) : null
  const renderConsent = (r: CredentialRequest) => r.consent_accepted_at
    ? <>ยอมรับแล้ว (ฉบับ {r.consent_version ?? '-'}) · {fmtDateTime(r.consent_accepted_at)}<br />
        <Text type="secondary" style={{ fontSize: 14 }}>{r.consent_method === 'staff' ? 'เจ้าหน้าที่บันทึกแทน — ให้ผู้ขอลงนามในแบบพิมพ์' : 'ผู้ขอยอมรับเองผ่านระบบ'}</Text></>
    : <Text type="secondary">ไม่มี (คำร้องก่อนเริ่มใช้แบบยินยอม)</Text>

  // แถวเลขใบอนุญาตในรายละเอียด — แสดงเมื่อมีเลข หรือเป็นระบบ HIS (คำร้องเก่าที่ยังไม่มีเลข = เตือน)
  const renderLicense = (r: CredentialRequest) => {
    if (r.license_no) return <>{r.license_no}{r.license_type && <Text type="secondary"> · {r.license_type}</Text>}</>
    if (systemById[r.system_id]?.requires_license) return <Text type="secondary">ไม่ได้ระบุ (ตรวจสอบตำแหน่งก่อนออกรหัส)</Text>
    return null
  }

  const loadRequests = useCallback(async () => {
    setListLoading(true)
    try {
      // คำร้องล่าสุด 200 รายการ + ที่ยังรอออกรหัส (งานค้างเก่าต้องไม่ตกหล่นจากรายการ)
      const get = (q: string) => fetch(`/api/v1/it/user-requests?limit=200&sort=-request_date${q}`).then(x => x.json())
      const [latest, waiting] = await Promise.all([get(''), get('&status=pending')])
      if (!Array.isArray(latest?.data)) throw new Error()
      const rows = new Map<number, CredentialRequest>()
      for (const x of [...latest.data, ...(Array.isArray(waiting?.data) ? waiting.data : [])] as CredentialRequest[]) rows.set(x.id, x)
      setRequests([...rows.values()])
      setTotal(Number(latest.pagination?.total) || rows.size)
    } catch {
      message.error('โหลดรายการคำร้องไม่สำเร็จ')
    } finally {
      setListLoading(false)
    }
  }, [message])

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/it/user-requests/dashboard')
      const data = await res.json()
      setDashboard((data?.data ?? null) as DashboardData | null)
      setDashFailed(!data?.data)
    } catch {
      setDashFailed(true)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => Promise.all([loadSystems(), loadRequests(), loadDashboard()]))
  }, [loadSystems, loadRequests, loadDashboard])

  const reloadAll = useCallback(() => {
    void loadRequests()
    void loadDashboard()
  }, [loadRequests, loadDashboard])

  // ── กรอง (client-side) ──
  // ค้นหา + ระบบ ก่อน แล้วนับตามสถานะ — ตัวเลขบนการ์ดจึงตรงกับรายการที่จะเห็นเมื่อกด
  const matched = useMemo(() => {
    const q = search.trim().toLowerCase()
    return requests.filter(r => (systemFilter == null || r.system_id === systemFilter) && (!q
      || [r.request_no, r.requester_name, r.department, r.system_name, r.purpose].some(x => (x ?? '').toLowerCase().includes(q))))
  }, [requests, search, systemFilter])
  const filtered = useMemo(() => statusFilter ? matched.filter(r => r.status === statusFilter) : matched, [matched, statusFilter])
  const countOf = (s: ReqStatus) => matched.filter(r => r.status === s).length

  // ── ดึงข้อมูลผู้ขอจาก /info (เพื่อแสดง + เอา id_card ไปทำ citizen_id) ──
  // เปิดคำร้องติดกันเร็ว ๆ: รับเฉพาะผลของคนล่าสุด ไม่ให้เลขบัตรของคนก่อนหน้ามาทับ
  const requesterReq = useRef(0)
  const loadRequester = useCallback(async (userId?: number | null) => {
    const seq = ++requesterReq.current
    setRequesterDetail(null)
    if (userId == null) { setRequesterLoading(false); return }
    setRequesterLoading(true)
    try {
      const res = await fetch(`/api/v1/users/${userId}/info`)
      const data = await res.json()
      const u = (data?.data ?? data?.result ?? data) as SystemUser
      if (u && (u.employee_name || u.fname || u.lname || u.id_card) && seq === requesterReq.current) setRequesterDetail(u)
    } catch {
      // เงียบ — ใช้ snapshot จากคำร้อง
    } finally {
      if (seq === requesterReq.current) setRequesterLoading(false)
    }
  }, [])

  const openIssue = (r: CredentialRequest) => {
    setSelected(r)
    issueForm.resetFields()
    setIssueOpen(true)
    void loadRequester(r.requester_user_id)
  }

  const openView = (r: CredentialRequest) => {
    setSelected(r)
    setViewOpen(true)
  }

  // ── ออกรหัส: ส่ง username/password ผ่านหมอพร้อม (ไม่เก็บลง DB) ──
  const handleIssue = () => {
    issueForm.validateFields().then(async values => {
      if (!selected) return
      const citizenId = requesterDetail?.id_card
      if (!citizenId) {
        message.error('ไม่พบเลขบัตรประชาชน (id_card) ของผู้ขอ — ไม่สามารถส่งหมอพร้อมได้')
        return
      }
      setIssuing(true)
      try {
        const res = await fetch(`/api/v1/it/user-requests/${selected.id}/issue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: values.username,
            password: values.password,
            morprom_target: { citizen_id: citizenId, user_ref: selected.requester_user_id ?? null },
            issued_by: actor,
            note: values.note,
          }),
        })
        const data = await res.json()
        if (!res.ok || data?.success === false) {
          const msg = data?.error?.message
          message.error(res.status === 502 ? (msg || 'ส่งหมอพร้อมไม่สำเร็จ กรุณาลองใหม่') : (msg || 'ออกรหัสไม่สำเร็จ'))
          return
        }
        message.success(`ออกรหัสและส่งหมอพร้อมให้ ${selected.requester_name} เรียบร้อยแล้ว`)
        setIssueOpen(false)
        reloadAll()
      } catch {
        message.error('เกิดข้อผิดพลาดในการเชื่อมต่อ')
      } finally {
        setIssuing(false)
      }
    }, () => { /* ช่องที่ไม่ครบแสดงข้อความใต้ช่องแล้ว */ })
  }

  // ── IT เพิ่มเอง ──
  const loadUsers = useCallback(async () => {
    setUsersLoading(true)
    try {
      const res = await fetch('/api/v1/users')
      const data = await res.json()
      const arr = (Array.isArray(data) ? data : data?.data ?? data?.result ?? data?.items ?? []) as SystemUser[]
      setUsers(arr)
    } catch {
      message.error('โหลดรายชื่อผู้ใช้ไม่สำเร็จ')
    } finally {
      setUsersLoading(false)
    }
  }, [message])

  const openAdd = () => {
    addForm.resetFields()
    setPickedUser(null)
    setAddLicenseRule(null)
    void fetchConsentTerm().then(setConsentTerm)
    setAddOpen(true)
    if (users.length === 0) void loadUsers()
  }

  const pickReq = useRef(0)
  const onPickUser = async (userId?: number) => {
    const seq = ++pickReq.current
    setAddLicenseRule(null)
    addForm.setFieldValue('license_no', undefined)
    if (userId == null) { setPickedUser(null); setPickedLoading(false); return }
    setPickedUser(users.find(x => x.id === userId) ?? null)
    setPickedLoading(true)
    void fetchLicenseRule(userId).then(rule => {
      if (seq !== pickReq.current) return
      setAddLicenseRule(rule)
      if (rule?.license_type && rule.last_license_no) addForm.setFieldValue('license_no', rule.last_license_no)
    })
    try {
      const res = await fetch(`/api/v1/users/${userId}/info`)
      const data = await res.json()
      const u = (data?.data ?? data?.result ?? data) as SystemUser
      if (u && (u.employee_name || u.fname || u.lname || u.id_card) && seq === pickReq.current) setPickedUser(u)
    } catch {
      message.error('ดึงข้อมูลบุคลากรไม่สำเร็จ')
    } finally {
      if (seq === pickReq.current) setPickedLoading(false)
    }
  }

  // เพิ่ม: สร้างคำร้อง (POST /) แล้วออกรหัสทันที (POST /:id/issue)
  const handleAdd = () => {
    addForm.validateFields().then(async values => {
      const u = pickedUser ?? users.find(x => x.id === values.userId)
      if (!u) { message.error('กรุณาเลือกบุคลากร'); return }
      if (!u.id_card) {
        message.error('ไม่พบเลขบัตรประชาชน (id_card) ของบุคลากร — ไม่สามารถส่งหมอพร้อมได้')
        return
      }
      setAdding(true)
      try {
        // 1) สร้างคำร้อง
        const createRes = await fetch('/api/v1/it/user-requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requester_user_id: u.id,
            requester_name: fullName(u),
            position_name: u.position_name ?? null,
            department: u.mission_name ?? u.major_name ?? null,
            phone: u.phone ?? null,
            system_id: values.system_id,
            purpose: values.purpose ?? null,
            license_no: needsLicense(addLicenseRule, values.system_id) ? values.license_no?.trim() || null : null,
            consent_term_id: consentTerm?.id ?? null,
            consent_accepted: values.consent_accepted === true,
          }),
        })
        const created = await createRes.json()
        if (!createRes.ok || created?.success === false) {
          message.error(created?.error?.message || 'สร้างคำร้องไม่สำเร็จ')
          return
        }
        const newId = created?.data?.id
        // 2) ออกรหัส + ส่งหมอพร้อม
        const issueRes = await fetch(`/api/v1/it/user-requests/${newId}/issue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: values.username,
            password: values.password,
            morprom_target: { citizen_id: u.id_card, user_ref: u.id },
            issued_by: actor,
            note: values.purpose ?? null,
          }),
        })
        const issued = await issueRes.json()
        if (!issueRes.ok || issued?.success === false) {
          message.warning(issued?.error?.message
            || 'สร้างคำร้องแล้ว แต่ส่งหมอพร้อมไม่สำเร็จ — ลองออกรหัสซ้ำจากรายการคำร้อง')
          reloadAll()
          setAddOpen(false)
          return
        }
        message.success(`เพิ่มและออกรหัสให้ ${fullName(u)} เรียบร้อยแล้ว`)
        setAddOpen(false)
        reloadAll()
      } catch {
        message.error('เกิดข้อผิดพลาดในการเชื่อมต่อ')
      } finally {
        setAdding(false)
      }
    }, () => { /* ช่องที่ไม่ครบแสดงข้อความใต้ช่องแล้ว */ })
  }

  // ── ปฏิเสธ / ยกเลิกคำร้อง ──
  const doAction = useCallback(async (r: CredentialRequest, type: 'reject' | 'cancel') => {
    try {
      const res = await fetch(`/api/v1/it/user-requests/${r.id}/${type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actor }),
      })
      const data = await res.json()
      if (!res.ok || data?.success === false) {
        message.error(data?.error?.message || 'ดำเนินการไม่สำเร็จ')
        return
      }
      message.success(type === 'reject' ? 'ปฏิเสธคำร้องแล้ว' : 'ยกเลิกคำร้องแล้ว')
      reloadAll()
    } catch {
      message.error('เกิดข้อผิดพลาดในการเชื่อมต่อ')
    }
  }, [actor, message, reloadAll])

  const confirmAction = (r: CredentialRequest, type: 'reject' | 'cancel') => {
    modal.confirm({
      title: type === 'reject' ? 'ปฏิเสธคำร้องนี้?' : 'ยกเลิกคำร้องนี้?',
      content: `${r.request_no} · ${r.requester_name}`,
      okText: type === 'reject' ? 'ปฏิเสธ' : 'ยกเลิกคำร้อง',
      okButtonProps: { danger: true },
      cancelText: 'ไม่',
      onOk: () => doAction(r, type),
    })
  }

  // ── columns ──
  const columns = [
    // เลขลำดับตามรายการที่กรองอยู่ นับต่อเนื่องข้ามหน้า
    { title: 'ลำดับ', key: 'no', width: 80, align: 'center' as const, render: (_: unknown, r: CredentialRequest) => <span className={m.index}>{filtered.indexOf(r) + 1}</span> },
    {
      title: 'คำร้อง', key: 'request_no', width: 160,
      render: (_: unknown, r: CredentialRequest) => <><div className={m.no}>{r.request_no}</div><div className={m.sub}>{fmtDate(r.request_date)}</div></>,
    },
    {
      title: 'ผู้ขอ', key: 'requester',
      render: (_: unknown, r: CredentialRequest) => <><div className={m.strong}>{r.requester_name}</div><div className={m.sub}>{[r.position_name, r.department].filter(Boolean).join(' · ') || '-'}</div></>,
    },
    { title: 'ระบบที่ขอใช้งาน', key: 'system', width: 250, render: (_: unknown, r: CredentialRequest) => <span className={m.strong}>{renderSystem(r)}</span> },
    {
      title: 'สถานะ', key: 'status', width: 170,
      render: (_: unknown, r: CredentialRequest) => {
        const days = r.status === 'pending' ? waitDays(r.request_date) : 0
        return <><StatusPill status={r.status} />{r.status === 'pending' && <div className={m.sub} style={{ marginTop: 4 }}>{days ? `รอมา ${days} วัน` : 'ยื่นวันนี้'}</div>}</>
      },
    },
    {
      title: 'จัดการ', key: 'action', width: 190,
      render: (_: unknown, r: CredentialRequest) => {
        const pending = r.status === 'pending' && isIt
        const more = [
          ...(pending ? [{ key: 'view', icon: <EyeOutlined />, label: 'ดูรายละเอียด', onClick: () => openView(r) }] : []),
          ...(r.consent_term_id ? [{ key: 'print', icon: <PrinterOutlined />, label: 'พิมพ์แบบยินยอม', onClick: () => void handlePrintConsent(r) }] : []),
          ...(pending ? [
            { key: 'cancel', icon: <StopOutlined />, label: 'ยกเลิกคำร้อง', onClick: () => confirmAction(r, 'cancel') },
            { key: 'reject', icon: <CloseCircleOutlined />, label: 'ปฏิเสธคำร้อง', danger: true, onClick: () => confirmAction(r, 'reject') },
          ] : []),
        ]
        return (
          <Space size={8}>
            {pending
              ? <Button type="primary" icon={<KeyOutlined />} onClick={() => openIssue(r)}>ออกรหัส</Button>
              : <Button icon={<EyeOutlined />} onClick={() => openView(r)}>รายละเอียด</Button>}
            {more.length > 0 && <Dropdown trigger={['click']} menu={{ items: more }}><Button icon={<MoreOutlined />} aria-label={`คำสั่งเพิ่มเติมของ ${r.request_no}`} /></Dropdown>}
          </Space>
        )
      },
    },
  ]

  return (
    <div className={`min-h-screen bg-app-bg text-app-text ${m.page}`}>
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1500, margin: '0 auto' }}>
        <Breadcrumb
          className="mb-6"
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { title: 'งานคอมพิวเตอร์และเทคโนโลยีสารสนเทศ' },
            { title: 'ขอรหัสผู้ใช้งานระบบ' },
          ]}
        />

        <section className={b.hero} aria-labelledby="ur-title">
          <div>
            <h1 id="ur-title" className={m.title}><FaUserShield />ขอรหัสผู้ใช้งานระบบ</h1>
            <p className={b.heroLead} style={{ marginBottom: 0, maxWidth: '62ch' }}>
              {isIt
                ? 'ออกบัญชีผู้ใช้ให้บุคลากร แล้วส่ง username และ password ผ่านหมอพร้อม ระบบไม่เก็บรหัสผ่านไว้'
                : 'ติดตามคำร้องขอรหัส ยื่นคำร้องใหม่ได้ที่หน้าหลัก เมนู "ขอรหัสผู้ใช้งาน" รหัสจะส่งให้ผ่านหมอพร้อม'}
            </p>
          </div>
          {isIt && <div className={m.heroSide}><Button size="large" icon={<PlusOutlined />} className={m.cta} onClick={openAdd}>ออกรหัสให้บุคลากร</Button></div>}
        </section>

        <div className={m.nav} role="group" aria-label="มุมมอง">
          {([['list', <UnorderedListOutlined key="i" />, 'รายการคำร้อง'], ['dashboard', <BarChartOutlined key="i" />, 'สรุปภาพรวม']] as const).map(([k, icon, label]) => (
            <button key={k} type="button" className={`${m.tab} ${tab === k ? m.tabOn : ''}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{icon}{label}</button>
          ))}
        </div>

        {tab === 'dashboard' ? <Dashboard data={dashboard} failed={dashFailed} /> : (
          <>
            <div className={`${m.card} ${m.stats}`}>
              <Stat tone="teal" value={matched.length} label="ทุกสถานะ" on={statusFilter === null} onClick={() => setStatusFilter(null)} />
              {(Object.keys(STATUS) as ReqStatus[]).map(k => (
                <Stat key={k} tone={STATUS[k].tone} value={countOf(k)} label={STATUS[k].label} on={statusFilter === k} onClick={() => setStatusFilter(statusFilter === k ? null : k)} />
              ))}
            </div>
            <div className={m.card}>
            <div className={m.toolbar}>
              <Input allowClear className={m.search} prefix={<SearchOutlined />} placeholder="ค้นหาเลขที่ ชื่อ หน่วยงาน ระบบ" aria-label="ค้นหาคำร้อง" value={search} onChange={e => setSearch(e.target.value)} />
              <Select
                allowClear style={{ flex: '0 1 240px', minWidth: 180 }} placeholder="ทุกระบบ" aria-label="กรองตามระบบ"
                options={systemSelectOptions} value={systemFilter ?? undefined} onChange={(v?: number) => setSystemFilter(v ?? null)}
              />
              <Button icon={<ReloadOutlined />} loading={listLoading} onClick={reloadAll}>โหลดใหม่</Button>
              <span className={m.found}>พบ {filtered.length.toLocaleString('th-TH')} คำร้อง</span>
            </div>
            {total > requests.length && <p className={m.note} style={{ padding: '0 22px 14px' }}>แสดงคำร้องล่าสุด 200 รายการ และคำร้องที่รอออกรหัส จากทั้งหมด {total.toLocaleString('th-TH')} คำร้อง</p>}
            <Table
              className={m.table} columns={columns} dataSource={filtered} rowKey="id" loading={listLoading}
              pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }} scroll={{ x: 1080 }}
              locale={{ emptyText: <div className={m.empty}>{requests.length ? 'ไม่พบคำร้องตามเงื่อนไข' : 'ยังไม่มีคำร้อง'}</div> }}
            />
            </div>
          </>
        )}
      </main>

      {/* ─── Drawer: ออกรหัสให้คำร้อง ─── */}
      <Drawer
        rootClassName={m.drawer} size={680} open={issueOpen} onClose={() => setIssueOpen(false)}
        title={<DrawerTitle title="ออกรหัสผู้ใช้งาน" sub={`คำร้อง ${selected?.request_no ?? ''}`} />}
        footer={
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 }}>
            {printConsentBtn(selected)}
            <Button onClick={() => setIssueOpen(false)}>ปิด</Button>
            <Button type="primary" icon={<SafetyCertificateOutlined />} loading={issuing} onClick={handleIssue}>ออกรหัสและส่งหมอพร้อม</Button>
          </div>
        }
      >
        {selected && (
          <>
            <div className={m.who}>
              <b>{requesterDetail ? fullName(requesterDetail) : selected.requester_name}</b> {requesterLoading && <Spin size="small" />}
              <div className={m.sub}>{[requesterDetail?.position_name ?? selected.position_name, requesterDetail?.mission_name ?? requesterDetail?.major_name ?? selected.department].filter(Boolean).join(' · ') || '-'}</div>
              <dl className={m.dl}>
                {isIt && <Item label="เลขบัตรประชาชน"><CitizenId user={requesterDetail} loading={requesterLoading} /></Item>}
                <Item label="ระบบที่ขอ">{renderSystem(selected)}</Item>
                <Item label="เบอร์โทร">{requesterDetail?.phone ?? selected.phone ?? '-'}</Item>
                {renderLicense(selected) && <Item label="เลขใบอนุญาต">{renderLicense(selected)}</Item>}
                <Item label="วัตถุประสงค์" full>{selected.purpose || '-'}</Item>
                <Item label="แบบยินยอม" full>{renderConsent(selected)}</Item>
              </dl>
            </div>
            <h3>รหัสที่ออกให้</h3>
            <p className={m.note} style={{ margin: '0 0 14px' }}>กรอก username และ password ที่สร้างไว้ในระบบปลายทาง ระบบจะส่งให้ผู้ขอผ่านหมอพร้อมทันที และไม่บันทึกรหัสผ่านลงฐานข้อมูล</p>
            <Form form={issueForm} layout="vertical" requiredMark={required}>
              <CredentialFields onRandom={() => issueForm.setFieldValue('password', genPassword())} />
              <Form.Item name="note" label="หมายเหตุ">
                <Input.TextArea rows={2} placeholder="เช่น สิทธิ์การใช้งาน หรือข้อกำหนดเพิ่มเติม" />
              </Form.Item>
            </Form>
          </>
        )}
      </Drawer>

      {/* ─── Drawer: IT เพิ่มเอง ─── */}
      <Drawer
        rootClassName={m.drawer} size={680} open={addOpen} onClose={() => setAddOpen(false)}
        title={<DrawerTitle title="ออกรหัสให้บุคลากร" sub="เจ้าหน้าที่ IT สร้างคำร้องแทนและออกรหัสทันที" />}
        footer={
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setAddOpen(false)}>ปิด</Button>
            <Button type="primary" icon={<SafetyCertificateOutlined />} loading={adding} onClick={handleAdd}>บันทึกและส่งหมอพร้อม</Button>
          </div>
        }
      >
        <Form form={addForm} layout="vertical" requiredMark={required}>
          <Form.Item name="userId" label="บุคลากร" rules={[{ required: true, message: 'กรุณาเลือกบุคลากร' }]}>
            <Select
              showSearch={{ optionFilterProp: 'label' }} allowClear loading={usersLoading} placeholder="พิมพ์ชื่อหรือนามสกุลเพื่อค้นหา"
              onChange={onPickUser}
              notFoundContent={usersLoading ? <Spin size="small" /> : 'ไม่พบข้อมูล'}
              options={users.map(u => {
                const dept = u.mission_name ?? u.major_name
                return { value: u.id, label: `${fullName(u)}${u.position_name ? ' · ' + u.position_name : ''}${dept ? ' · ' + dept : ''}` }
              })}
            />
          </Form.Item>

          {pickedUser && (
            <div className={m.who} style={{ marginBottom: 20 }}>
              <b>{fullName(pickedUser)}</b> {pickedLoading && <Spin size="small" />}
              <div className={m.sub}>{pickedUser.position_name ?? '-'}</div>
              <dl className={m.dl}>
                {isIt && <Item label="เลขบัตรประชาชน"><CitizenId user={pickedUser} loading={pickedLoading} /></Item>}
                <Item label="ประเภทบุคลากร">{pickedUser.user_type_name ?? '-'}</Item>
                <Item label="กลุ่มภารกิจ">{pickedUser.mission_name ?? '-'}</Item>
                <Item label="กลุ่มงาน">{[pickedUser.major_name, pickedUser.submajor_name].filter(Boolean).join(' · ') || '-'}</Item>
              </dl>
            </div>
          )}

          <Form.Item name="system_id" label="ระบบที่ขอใช้งาน" rules={[{ required: true, message: 'กรุณาเลือกระบบ' }]}>
            <Select options={systemSelectOptions} allowClear placeholder="เลือกระบบ" />
          </Form.Item>
          {addLicenseRule && needsLicense(addLicenseRule, addSystemId) && (
            <LicenseNoField rule={addLicenseRule} systemName={systemById[addSystemId!]?.label} />
          )}
          <CredentialFields onRandom={() => addForm.setFieldValue('password', genPassword())} />
          <Form.Item name="purpose" label="วัตถุประสงค์ / หมายเหตุ">
            <Input.TextArea rows={2} placeholder="เช่น ออกรหัสให้บุคลากรใหม่" />
          </Form.Item>
          {consentTerm && <ConsentBox term={consentTerm} mode="staff" />}
        </Form>
      </Drawer>

      {/* ─── Drawer: ดูรายละเอียดคำร้อง ─── */}
      <Drawer
        rootClassName={m.drawer} size={680} open={viewOpen} onClose={() => setViewOpen(false)}
        title={<DrawerTitle title="รายละเอียดคำร้อง" sub={selected?.request_no} />}
        footer={<div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>{printConsentBtn(selected)}<Button onClick={() => setViewOpen(false)}>ปิด</Button></div>}
      >
        {selected && (
          <>
            {selected.status === 'issued' && (
              <Alert
                type="success" showIcon style={{ marginBottom: 16 }} title="ออกรหัสและแจ้งผ่านหมอพร้อมแล้ว"
                description={`ส่งเมื่อ ${fmtDateTime(selected.notified_at)} ระบบไม่เก็บรหัสผ่านไว้`}
              />
            )}
            <div className={`${m.who} ${m.last}`}>
              <div className={m.whoHead}><b>{selected.requester_name}</b><StatusPill status={selected.status} /></div>
              <div className={m.sub}>{[selected.position_name, selected.department].filter(Boolean).join(' · ') || '-'}</div>
              <dl className={m.dl}>
                <Item label="ระบบที่ใช้งาน">{renderSystem(selected)}</Item>
                <Item label="วันที่ยื่น">{fmtDate(selected.request_date)}</Item>
                {renderLicense(selected) && <Item label="เลขใบอนุญาตประกอบวิชาชีพ">{renderLicense(selected)}</Item>}
                {selected.status === 'issued' && <Item label="ออกรหัสโดย">{selected.issued_by_name ?? selected.issued_by ?? '-'} · {fmtDate(selected.issued_date)}</Item>}
                <Item label="วัตถุประสงค์" full>{selected.purpose || '-'}</Item>
                <Item label="แบบยินยอม" full>{renderConsent(selected)}</Item>
                {selected.note && <Item label="หมายเหตุ" full>{selected.note}</Item>}
              </dl>
            </div>
          </>
        )}
      </Drawer>
    </div>
  )
}

const UserRequestPage = () => (
  <CleanTheme>
    <PageContent />
  </CleanTheme>
)

export default UserRequestPage
