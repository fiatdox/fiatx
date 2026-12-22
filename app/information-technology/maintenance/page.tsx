'use client'
import { withBase } from '@/app/lib/basePath'
import React, { useState, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import {
  ConfigProvider, App, Form, Input, Select, Button, Upload, Table, Tabs,
  Typography, Tooltip, InputNumber,
  Radio, Modal, Space, Descriptions, Timeline, Spin, DatePicker, Image as AntImage,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import Breadcrumb from '@/app/components/AppBreadcrumb'
import {
  DesktopOutlined, ToolOutlined, PlusOutlined,
  ClockCircleOutlined, CheckCircleOutlined, CloseCircleOutlined,
  UploadOutlined, HomeOutlined, SearchOutlined,
  AppstoreOutlined, ShoppingCartOutlined, SwapOutlined, SendOutlined,
  EyeOutlined, PrinterOutlined, UnorderedListOutlined,
} from '@ant-design/icons'
import { FaMicrochip, FaPrint, FaLaptop, FaDesktop, FaNetworkWired } from 'react-icons/fa'
import Swal from 'sweetalert2'
import Cookies from 'js-cookie'
import Navbar from '@/app/components/Navbar'
import { AppThemeProvider, useThemeMode } from '@/app/components/ThemeProvider'
import { Pill, categoryTone, priorityTone, useTone, type ToneName } from '@/app/components/repairTone'
import b from '@/app/components/board/board.module.css'
import s from './repair.module.css'
import RepairKanbanView from '@/app/components/RepairKanbanView'
import type { RepairSlipData } from '@/app/components/RepairSlipPDF'

const RepairSlipPDFViewer = dynamic(
  () => import('@/app/components/RepairSlipPDF'),
  {
    ssr: false,
    loading: () => (
      <div style={{ height: 580, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
        <Spin size="large" />
        <Text type="secondary">กำลังสร้าง PDF ใบส่งซ่อม...</Text>
      </div>
    ),
  }
)

const { Text } = Typography
const { TextArea } = Input

interface RepairRequest {
  it_repair_request_id: number
  equipment_number: string
  equipment_name: string
  brand: string | null
  location: string
  problem_description: string
  created_at: string
  equipment_type_name: string
  problem_category_name: string
  priority_name: string
  process_status_name: string
  process_status_id: number
  created_by?: number | null
  created_by_name: string
  position_name?: string | null   // ตำแหน่งของผู้ส่งซ่อม (มากับ row คำร้อง)
  major_name: string
  submajor_name: string | null
  it_priority_level_id?: number
  // ผลประเมินของช่าง (มากับงานที่บันทึกผลแล้ว)
  repair_assessment_id?: number | null
  assessment_name?: string | null
  assessment_detail?: string | null
  parts_used?: string | null   // รายการที่ต้องซื้อ/อะไหล่ (มากับ row คำร้อง)
  assigned_to_name?: string | null   // ชื่อช่างผู้รับงาน
  // อนุมัติหัวหน้า 2 ระดับ (มากับ row คำร้อง) — 1=อนุมัติ, 2=ไม่อนุมัติ
  header_approve?: number | null
  header_approve_by_name?: string | null
  header_approve_date?: string | null
  header_comment?: string | null
  it_head_name?: string | null
  it_head_position?: string | null
  it_head_level?: string | null
  mission_head_name?: string | null
  mission_head_position?: string | null
  mission_head_level?: string | null
  mission_approve?: number | null
  mission_approve_by_name?: string | null
  mission_approve_date?: string | null
  mission_comment?: string | null
}




interface EquipmentType {
  id: number
  name: string
}

interface EquipmentAsset {
  noid: string
  names: string
  models: string
  locates: string
  fy: string
  docno: string
  notes: string
  companyname: string
  perunits: number | null
}

const EQUIPMENT_TYPE_ICONS: Record<number, React.ReactNode> = {
  1: <FaDesktop />,
  2: <FaLaptop />,
  3: <FaPrint />,
  4: <FaDesktop />,
  5: <FaMicrochip />,
  6: <FaNetworkWired />,
  7: <FaMicrochip />,
  8: <FaMicrochip />,
}

interface ProblemCategory {
  it_problem_category_id: number
  name: string
  description: string
}

interface ProcessStatus {
  id: number
  it_process_status_name: string
  description: string | null
}

interface RepairRequestImage {
  it_repair_request_image_id: number
  it_repair_request_id: number
  attach_file_name: string
  created_at: string
  created_by: number
}


interface PriorityLevel {
  it_priority_level_id: number
  name: string
  description: string
  response_days: number | null
  display_order: number
}


// ตาราง it_process_statuses (ชุดเดียวกับหน้าจัดการงานซ่อมและบอร์ด Kanban)
const statusConfig: Record<number, { tone: ToneName; label: string; icon: React.ReactNode }> = {
  1:  { tone: 'amber',  label: 'รอดำเนินการ',            icon: <ClockCircleOutlined /> },
  2:  { tone: 'cyan',   label: 'กำลังซ่อม',              icon: <ToolOutlined /> },
  3:  { tone: 'orange', label: 'เตรียมเอกสาร / ออก PR',  icon: <ShoppingCartOutlined /> },
  4:  { tone: 'pink',   label: 'แนะนำซื้อทดแทน',         icon: <SwapOutlined /> },
  5:  { tone: 'green',  label: 'ซ่อมเสร็จแล้ว',          icon: <CheckCircleOutlined /> },
  6:  { tone: 'violet', label: 'รออนุมัติหัวหน้า IT',    icon: <ClockCircleOutlined /> },
  7:  { tone: 'teal',   label: 'พัสดุดำเนินการ PO',      icon: <ShoppingCartOutlined /> },
  8:  { tone: 'blue',   label: 'รอรับของ / อะไหล่',      icon: <ShoppingCartOutlined /> },
  9:  { tone: 'violet', label: 'รออนุมัติหัวหน้าภารกิจ', icon: <ClockCircleOutlined /> },
  10: { tone: 'red',    label: 'ปฏิเสธ',                 icon: <CloseCircleOutlined /> },
  11: { tone: 'pink',   label: 'อนุมัติซื้อทดแทน',       icon: <SwapOutlined /> },
}
const StatusPill = ({ r }: { r: RepairRequest }) => {
  const c = statusConfig[r.process_status_id]
  return <Pill tone={c?.tone ?? 'slate'} icon={c?.icon}>{c?.label ?? r.process_status_name}</Pill>
}
// การ์ดสรุปด้านบน — กดเพื่อดูรายการในกลุ่มนั้น
const SUMMARY: { label: string; ids: number[] }[] = [
  { label: 'รอดำเนินการ', ids: [1] },
  { label: 'กำลังซ่อม', ids: [2] },
  { label: 'รออนุมัติ / จัดซื้อ', ids: [3, 4, 6, 7, 8, 9, 11] },
  { label: 'ซ่อมเสร็จแล้ว', ids: [5] },
]
const PRIMARY = '#006a5a'
const repairNo = (id?: number) => `IT-${String(id ?? '').padStart(4, '0')}`

const PageContent = () => {
  const [form] = Form.useForm()
  const [requests, setRequests] = useState<RepairRequest[]>([])
  const [activeTab, setActiveTab] = useState('kanban')
  const [assetModalOpen, setAssetModalOpen] = useState(false)
  const [assetSearch, setAssetSearch] = useState('')
  const [assetResults, setAssetResults] = useState<EquipmentAsset[]>([])
  const [assetLoading, setAssetLoading] = useState(false)
  const [imageList, setImageList] = useState<any[]>([])
  const [detailModal, setDetailModal] = useState<RepairRequest | null>(null)
  const [printSlip, setPrintSlip] = useState<RepairRequest | null>(null)
  const [printPr, setPrintPr] = useState<{ prNumber?: string; prNote?: string } | null>(null)
  const [priorityLevels, setPriorityLevels] = useState<PriorityLevel[]>([])
  const [problemCategories, setProblemCategories] = useState<ProblemCategory[]>([])
  const [equipmentTypes, setEquipmentTypes] = useState<EquipmentType[]>([])
  const [processStatuses, setProcessStatuses] = useState<ProcessStatus[]>([])
  const [filterStatusIds, setFilterStatusIds] = useState<number[]>([])
  const [filterDateRange, setFilterDateRange] = useState<[Dayjs, Dayjs] | null>(null)
  const [searchText, setSearchText] = useState('')
  const [detailImages, setDetailImages] = useState<RepairRequestImage[]>([])
  const [detailImagesLoading, setDetailImagesLoading] = useState(false)
  const { message } = App.useApp()
  const tone = useTone()

  useEffect(() => {
    fetch('/api/v1/it/priority-levels')
      .then(r => r.json())
      .then(json => { if (json.success && Array.isArray(json.data)) setPriorityLevels(json.data) })
      .catch(() => {})
    fetch('/api/v1/it/problem-categories')
      .then(r => r.json())
      .then(json => { if (json.success && Array.isArray(json.data)) setProblemCategories(json.data) })
      .catch(() => {})
    fetch('/api/v1/it/equipment-types')
      .then(r => r.json())
      .then(json => { if (json.success && Array.isArray(json.data)) setEquipmentTypes(json.data) })
      .catch(() => {})
    fetch('/api/v1/it/process-statuses')
      .then(r => r.json())
      .then(json => { if (json.success && Array.isArray(json.data)) setProcessStatuses(json.data) })
      .catch(() => {})
  }, [])

  // วันที่แบบ พ.ศ. (DD/MM/พ.ศ.) สำหรับใบพิมพ์
  const fmtThaiDate = (iso?: string | null): string | undefined => {
    if (!iso) return undefined
    const d = new Date(iso)
    if (isNaN(d.getTime())) return undefined
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear() + 543}`
  }

  const fmtThaiDateTime = (iso?: string | null): string | undefined => {
    const day = fmtThaiDate(iso)
    if (!day || !iso) return undefined
    const t = new Date(iso)
    return `${day} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')} น.`
  }

  const toSlipData = (r: RepairRequest, pr?: { prNumber?: string; prNote?: string } | null): RepairSlipData => ({
    id:                   `IT-${String(r.it_repair_request_id).padStart(4, '0')}`,
    requestDate:          new Date(r.created_at).toLocaleDateString('th-TH', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    status:               String(r.process_status_id),
    statusLabel:          statusConfig[r.process_status_id]?.label ?? r.process_status_name,
    requesterName:        r.created_by_name,
    position:             r.position_name ?? undefined,
    department:           r.major_name,
    phone:                '',
    equipmentTypeLabel:   r.equipment_type_name,
    deviceBrand:          r.brand ?? '',
    assetNo:              r.equipment_number,
    deviceSerial:         '',
    deviceLocation:       r.location,
    problemCategoryLabel: r.problem_category_name,
    priorityLabel:        r.priority_name,
    symptom:              r.problem_description,
    assignedTo:           r.assigned_to_name ?? undefined,
    resolvedDate:         undefined,
    resolvedNote:         undefined,
    // รายงานการซ่อมของช่าง
    technicianNote:       r.assessment_detail ?? undefined,
    assessmentResult:     r.assessment_name ?? undefined,
    // อะไหล่ที่ขอซื้อ — ใช้ parts_used จาก row ก่อน แล้ว fallback เป็นรายละเอียดใบ PR
    prNote:               r.parts_used ?? pr?.prNote ?? undefined,
    prNumber:             pr?.prNumber ?? undefined,
    prDate:               undefined,
    replacementNote:      undefined,
    // อนุมัติหัวหน้า IT (ระดับ 1)
    itHeadName:           r.it_head_name ?? r.header_approve_by_name ?? undefined,
    itHeadPosition:       r.it_head_position ?? undefined,
    itHeadLevel:          r.it_head_level ?? undefined,
    itHeadDate:           fmtThaiDate(r.header_approve_date),
    itHeadComment:        r.header_comment ?? undefined,
    itHeadDecision:       r.header_approve === 1 ? 'approved' : r.header_approve === 2 ? 'rejected' : undefined,
    // อนุมัติหัวหน้าภารกิจ (ระดับ 2)
    missionHeadName:      r.mission_head_name ?? r.mission_approve_by_name ?? undefined,
    missionHeadPosition:  r.mission_head_position ?? undefined,
    missionHeadLevel:     r.mission_head_level ?? undefined,
    missionHeadDate:      fmtThaiDate(r.mission_approve_date),
    missionHeadComment:   r.mission_comment ?? undefined,
    missionHeadDecision:  r.mission_approve === 1 ? 'approved' : r.mission_approve === 2 ? 'rejected' : undefined,
  })

  useEffect(() => {
    if (!detailModal) { setDetailImages([]); return }
    setDetailImagesLoading(true)
    fetch(`/api/v1/it/repair-requests/${detailModal.it_repair_request_id}/images`)
      .then(r => r.json())
      .then(json => { if (json.success && Array.isArray(json.data)) setDetailImages(json.data) })
      .catch(() => {})
      .finally(() => setDetailImagesLoading(false))
  }, [detailModal])

  // ดึงใบ PR (อะไหล่ที่ขอซื้อ) มาเติมในใบพิมพ์เมื่อเปิด modal พิมพ์
  useEffect(() => {
    if (!printSlip) { setPrintPr(null); return }
    fetch(`/api/v1/it/repair-requests/${printSlip.it_repair_request_id}/pr`)
      .then(r => r.json())
      .then(json => {
        const d = json?.data
        if (json?.success && d) {
          setPrintPr({ prNumber: d.pr_number || undefined, prNote: d.pr_detail ?? d.pr_note ?? undefined })
        }
      })
      .catch(() => {})
  }, [printSlip])

  // โหลดจาก GET /repair-requests — row มี position_name, assessment_name/detail ครบสำหรับใบพิมพ์
  const fetchRequests = () => {
    fetch('/api/v1/it/repair-requests')
      .then(r => r.json())
      .then(json => { if (json.success && Array.isArray(json.data)) setRequests(json.data) })
      .catch(() => {})
  }

  useEffect(() => { fetchRequests() }, [])

  // กรองทั้งหมดฝั่ง client — สถานะ + ช่วงวันที่ + เลขที่/เลขครุภัณฑ์
  // ใช้ร่วมกันทั้ง tab สถานะการซ่อมและ kanban
  const filteredRequests = useMemo(() => {
    let list = requests
    // สถานะ
    if (filterStatusIds.length > 0) list = list.filter(r => filterStatusIds.includes(r.process_status_id))
    // ช่วงวันเวลาที่แจ้ง (created_at) — รวมนาทีสุดท้ายทั้งนาที
    if (filterDateRange) {
      const start = filterDateRange[0].startOf('minute').valueOf()
      const end   = filterDateRange[1].endOf('minute').valueOf()
      list = list.filter(r => { const t = new Date(r.created_at).getTime(); return t >= start && t <= end })
    }
    // เลขที่ / เลขครุภัณฑ์ — รองรับ "IT-0032", "0032", "32"
    const q = searchText.trim().toLowerCase()
    if (q) {
      const qNum = q.replace(/^it-?/i, '').replace(/^0+/, '')
      list = list.filter(r => {
        const idFormatted = `it-${String(r.it_repair_request_id).padStart(4, '0')}`
        return idFormatted.includes(q)
          || (qNum !== '' && String(r.it_repair_request_id) === qNum)
          || (r.equipment_number ?? '').toLowerCase().includes(q)
      })
    }
    return list
  }, [requests, searchText, filterStatusIds, filterDateRange])

  useEffect(() => {
    if (!assetModalOpen) return
    const t = setTimeout(() => {
      setAssetLoading(true)
      fetch(`/api/v1/equipment/search?keyword=${encodeURIComponent(assetSearch.trim())}`)
        .then(r => r.json())
        .then(json => { if (Array.isArray(json.data)) setAssetResults(json.data) })
        .catch(() => {})
        .finally(() => setAssetLoading(false))
    }, 350)
    return () => clearTimeout(t)
  }, [assetSearch, assetModalOpen])

  const handleSelectItAsset = (asset: EquipmentAsset) => {
    form.setFieldsValue({
      assetNo:        asset.noid,
      assetNames:     asset.names,
      assetCompany:   asset.companyname,
      assetFy:        asset.fy,
      deviceBrand:    [asset.models].filter(Boolean).join(' '),
      deviceLocation: asset.locates,
      price:          asset.perunits ?? undefined,
    })
    setAssetModalOpen(false)
    setAssetSearch('')
    message.success(`เลือกครุภัณฑ์ ${asset.noid} แล้ว`)
  }

  const handleSubmit = async () => {
    let values: any
    try {
      values = await form.validateFields()
    } catch (err: any) {
      const msgs = (err?.errorFields ?? []).map((f: any) => `• ${f.errors[0]}`).join('<br>')
      Swal.fire({
        title: 'กรุณากรอกข้อมูลให้ครบ',
        html: msgs || 'มีช่องที่จำเป็นต้องกรอกยังไม่ได้ระบุ',
        icon: 'warning',
        confirmButtonText: 'ตกลง',
        background: 'var(--app-surface)',
        color: 'var(--app-text)',
        confirmButtonColor: PRIMARY,
      })
      return
    }

    const { isConfirmed } = await Swal.fire({
      title: 'ยืนยันการแจ้งซ่อม?',
      text: 'ระบบจะบันทึกคำร้องและส่งให้เจ้าหน้าที่ IT ดำเนินการ',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'ยืนยัน',
      cancelButtonText: 'ยกเลิก',
      background: 'var(--app-surface)',
      color: 'var(--app-text)',
      confirmButtonColor: PRIMARY,
      cancelButtonColor: '#475569',
    })
    if (!isConfirmed) return

    // ดึง user_id จาก cookie
    const userId = (() => { try { return JSON.parse(Cookies.get('user_data') ?? '')?.id ?? null } catch { return null } })()
    if (!userId) {
      Swal.fire({ title: 'ไม่พบข้อมูลผู้ใช้', text: 'กรุณาเข้าสู่ระบบใหม่', icon: 'error', background: 'var(--app-surface)', color: 'var(--app-text)', confirmButtonColor: PRIMARY })
      return
    }

    // Step 1: อัปโหลดภาพไปเก็บที่ public/it/maintenance ก่อน
    const filesToUpload = imageList.filter(f => f.originFileObj)
    if (filesToUpload.length > 0) {
      try {
        const uploadData = new FormData()
        filesToUpload.forEach(f => uploadData.append('images', f.originFileObj))
        const uploadRes = await fetch('/api/v1/it/maintenance/upload', { method: 'POST', body: uploadData })
        const uploadJson = await uploadRes.json()
        if (!uploadJson.success) {
          Swal.fire({ title: 'อัปโหลดรูปไม่สำเร็จ', text: uploadJson.message ?? 'เกิดข้อผิดพลาด', icon: 'error', background: 'var(--app-surface)', color: 'var(--app-text)', confirmButtonColor: PRIMARY })
          return
        }
        // files saved to public/it/maintenance/ with UUID names
      } catch {
        Swal.fire({ title: 'เกิดข้อผิดพลาด', text: 'ไม่สามารถอัปโหลดรูปได้', icon: 'error', background: 'var(--app-surface)', color: 'var(--app-text)', confirmButtonColor: PRIMARY })
        return
      }
    }

    // Step 2: Build multipart payload ตาม API spec
    const formData = new FormData()
    formData.append('user_id', String(userId))
    formData.append('it_equipment_type_id', String(values.deviceType      ?? ''))
    formData.append('equipment_number',     values.assetNo         ?? '')
    formData.append('equipment_name',       values.assetNames      ?? '')
    formData.append('location',             values.deviceLocation  ?? '')
    formData.append('problem_category_id',  String(values.problemCategory ?? ''))
    formData.append('problem_description',  values.symptom         ?? '')
    formData.append('it_priority_level_id', String(values.urgency  ?? ''))
    if (values.deviceBrand)  formData.append('brand',        values.deviceBrand)
    if (values.price != null) formData.append('unit_price',  String(values.price))
    if (values.assetCompany) formData.append('company_name', values.assetCompany)
    if (values.assetFy)      formData.append('budget_year',  values.assetFy)
    filesToUpload.forEach(f => formData.append('images', f.originFileObj))

    let repairId: number | null = null
    try {
      const res = await fetch('/api/v1/it/repair-requests', { method: 'POST', body: formData })
      const json = await res.json()
      if (!json.success) {
        Swal.fire({ title: 'บันทึกไม่สำเร็จ', text: json.message ?? 'เกิดข้อผิดพลาด', icon: 'error', background: 'var(--app-surface)', color: 'var(--app-text)', confirmButtonColor: PRIMARY })
        return
      }
      repairId = json.data?.it_repair_request_id ?? null
    } catch {
      Swal.fire({ title: 'เกิดข้อผิดพลาด', text: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', icon: 'error', background: 'var(--app-surface)', color: 'var(--app-text)', confirmButtonColor: PRIMARY })
      return
    }

    form.resetFields()
    setImageList([])
    fetchRequests()
    setActiveTab('status')

    Swal.fire({
      title: 'บันทึกสำเร็จ!',
      text: repairId ? `เลขที่คำร้อง #${repairId}` : 'ส่งคำร้องแจ้งซ่อมเรียบร้อยแล้ว',
      icon: 'success',
      confirmButtonText: 'ตกลง',
      background: 'var(--app-surface)',
      color: 'var(--app-text)',
      confirmButtonColor: PRIMARY,
    })
  }

  const showGroup = (ids: number[]) => {
    const same = ids.length === filterStatusIds.length && ids.every(x => filterStatusIds.includes(x))
    setFilterStatusIds(same && activeTab === 'status' ? [] : ids)
    setActiveTab('status')
  }

  const columns = [
    {
      title: 'เลขที่ / วันที่แจ้ง', dataIndex: 'it_repair_request_id', key: 'it_repair_request_id', width: 150,
      render: (v: number, r: RepairRequest) => (
        <>
          <div className={s.no}>{repairNo(v)}</div>
          <div className={s.sub}>{fmtThaiDateTime(r.created_at)}</div>
        </>
      ),
    },
    {
      title: 'อุปกรณ์และอาการ', key: 'device',
      render: (_: unknown, r: RepairRequest) => (
        <>
          <div className={s.strong}>{r.equipment_type_name}{r.brand ? ` · ${r.brand}` : ''}</div>
          <Tooltip title={r.problem_description.length > 90 ? r.problem_description : undefined}>
            <div className={s.symptom}>{r.problem_description}</div>
          </Tooltip>
          <div className={s.sub}>{[r.equipment_number && `ครุภัณฑ์ ${r.equipment_number}`, r.location].filter(Boolean).join(' · ')}</div>
        </>
      ),
    },
    {
      title: 'ผู้แจ้ง', key: 'requester', width: 200,
      render: (_: unknown, r: RepairRequest) => (
        <>
          <div className={s.strong}>{r.created_by_name}</div>
          <div className={s.sub}>{r.submajor_name || r.major_name}</div>
        </>
      ),
    },
    {
      title: 'หมวดหมู่', dataIndex: 'problem_category_name', key: 'problem_category_name', width: 180,
      render: (v: string) => <Pill tone={categoryTone(v)}>{v}</Pill>,
    },
    {
      title: 'ความเร่งด่วน', dataIndex: 'priority_name', key: 'priority_name', width: 125,
      render: (v: string) => <Pill tone={priorityTone(v)}>{v}</Pill>,
    },
    {
      title: 'สถานะ', dataIndex: 'process_status_id', key: 'process_status_id', width: 215,
      render: (_: number, r: RepairRequest) => (
        <>
          <StatusPill r={r} />
          {r.assigned_to_name && <div className={s.sub} style={{ marginTop: 4 }}>ช่าง {r.assigned_to_name}</div>}
        </>
      ),
    },
    {
      title: '', key: 'action', width: 100,
      render: (_: unknown, r: RepairRequest) => (
        <Space size={4}>
          <Tooltip title="ดูรายละเอียด">
            <Button icon={<EyeOutlined />} aria-label={`ดูรายละเอียด ${repairNo(r.it_repair_request_id)}`} onClick={e => { e.stopPropagation(); setDetailModal(r) }} />
          </Tooltip>
          <Tooltip title="พิมพ์ใบส่งซ่อม">
            <Button icon={<PrinterOutlined />} aria-label={`พิมพ์ใบส่งซ่อม ${repairNo(r.it_repair_request_id)}`} onClick={e => { e.stopPropagation(); setPrintSlip(r) }} />
          </Tooltip>
        </Space>
      ),
    },
  ]

  // ตัวกรองใช้ร่วมกันทั้งแท็บรายการและ Kanban
  const now = dayjs()
  const filterBar = (
    <div className={s.filters}>
      <Input
        allowClear prefix={<SearchOutlined />} placeholder="เลขที่ เช่น IT-0032 หรือเลขครุภัณฑ์" aria-label="ค้นหางานซ่อม"
        value={searchText} onChange={e => setSearchText(e.target.value)}
      />
      <Select
        mode="multiple" allowClear placeholder="ทุกสถานะ" aria-label="กรองตามสถานะ" maxTagCount="responsive"
        value={filterStatusIds} onChange={v => setFilterStatusIds(v ?? [])}
        options={processStatuses.map(x => ({ value: x.id, label: statusConfig[x.id]?.label ?? x.it_process_status_name }))}
      />
      <DatePicker.RangePicker
        allowClear format="DD/MM/YYYY HH:mm" placeholder={['แจ้งตั้งแต่ วันที่ เวลา', 'ถึง วันที่ เวลา']}
        showTime={{ format: 'HH:mm', defaultOpenValue: [now.startOf('day'), now.endOf('day')] }}
        classNames={{ popup: { root: s.picker } }}
        value={filterDateRange} onChange={v => setFilterDateRange(v?.[0] && v?.[1] ? [v[0], v[1]] : null)}
        presets={[
          { label: 'วันนี้', value: [now.startOf('day'), now.endOf('day')] },
          { label: '24 ชั่วโมงล่าสุด', value: [now.subtract(24, 'hour'), now] },
          { label: '7 วันล่าสุด', value: [now.subtract(6, 'day').startOf('day'), now.endOf('day')] },
          { label: 'เดือนนี้', value: [now.startOf('month'), now.endOf('day')] },
        ]}
      />
      <span className={s.found}>พบ {filteredRequests.length} งาน</span>
    </div>
  )

  const d = detailModal
  const timeline = d ? [
    { color: 'green', content: <>แจ้งซ่อมโดย {d.created_by_name} · {fmtThaiDateTime(d.created_at)}</> },
    ...(d.assigned_to_name ? [{ color: 'green', content: <>ช่างผู้รับงาน {d.assigned_to_name}</> }] : []),
    ...(d.assessment_name ? [{ color: 'green', content: <>ผลประเมินของช่าง: {d.assessment_name}</> }] : []),
    ...(d.header_approve === 1 || d.header_approve === 2 ? [{ color: d.header_approve === 1 ? 'green' : 'red', content: <>หัวหน้า IT {d.header_approve === 1 ? 'อนุมัติ' : 'ไม่อนุมัติ'} · {fmtThaiDate(d.header_approve_date) ?? '-'}</> }] : []),
    ...(d.mission_approve === 1 || d.mission_approve === 2 ? [{ color: d.mission_approve === 1 ? 'green' : 'red', content: <>หัวหน้าภารกิจ {d.mission_approve === 1 ? 'อนุมัติ' : 'ไม่อนุมัติ'} · {fmtThaiDate(d.mission_approve_date) ?? '-'}</> }] : []),
    { color: d.process_status_id === 5 ? 'green' : d.process_status_id === 10 ? 'red' : 'blue', content: <b>สถานะปัจจุบัน: {statusConfig[d.process_status_id]?.label ?? d.process_status_name}</b> },
  ] : []

  const TABS = [
    { key: 'form', icon: <PlusOutlined />, label: 'แจ้งซ่อม' },
    { key: 'status', icon: <UnorderedListOutlined />, label: 'รายการซ่อม', count: requests.length },
    { key: 'kanban', icon: <AppstoreOutlined />, label: 'บอร์ด Kanban' },
  ]

  return (
    <div className="min-h-screen w-full bg-app-bg text-app-text">
      <Navbar />
      <main className="p-6 md:p-8" style={{ maxWidth: 1500, margin: '0 auto' }}>
        <Breadcrumb
          className="mb-6"
          items={[
            { href: '/home', title: <><HomeOutlined /> หน้าหลัก</> },
            { title: 'งานคอมพิวเตอร์และเทคโนโลยีสารสนเทศ' },
            { title: 'แจ้งซ่อมคอมพิวเตอร์' },
          ]}
        />

        <section className={b.hero} aria-labelledby="repair-title">
          <div>
            <h1 id="repair-title" className={s.title}><DesktopOutlined /> แจ้งซ่อมคอมพิวเตอร์และอุปกรณ์ IT</h1>
            <p className={b.heroLead}>แจ้งปัญหาคอมพิวเตอร์ เครื่องพิมพ์ อินเทอร์เน็ต และโปรแกรม แล้วติดตามงานซ่อมได้ที่หน้านี้</p>
            <Button size="large" icon={<PlusOutlined />} className={s.cta} onClick={() => setActiveTab('form')}>แจ้งซ่อมใหม่</Button>
          </div>
          <div className={s.tiles}>
            {SUMMARY.map(x => {
              const on = activeTab === 'status' && filterStatusIds.length === x.ids.length && x.ids.every(i => filterStatusIds.includes(i))
              return (
                <button key={x.label} type="button" className={`${s.tile} ${on ? s.tileOn : ''}`} aria-pressed={on} onClick={() => showGroup(x.ids)}>
                  <b>{requests.filter(r => x.ids.includes(r.process_status_id)).length}</b><span>{x.label}</span>
                </button>
              )
            })}
          </div>
        </section>

        <div className={s.tabs} role="group" aria-label="มุมมอง">
          {TABS.map(t => (
            <button key={t.key} type="button" className={`${s.tab} ${activeTab === t.key ? s.tabOn : ''}`} aria-pressed={activeTab === t.key} onClick={() => setActiveTab(t.key)}>
              {t.icon}{t.label}{t.count != null && <span className={s.tabCount}>{t.count}</span>}
            </button>
          ))}
        </div>

        {/* ใช้ Tabs เฉพาะตัวเนื้อหา — สลับแท็บแล้วข้อมูลที่กรอกค้างในฟอร์มไม่หาย */}
        <Tabs
          activeKey={activeTab} renderTabBar={() => <></>}
          items={[
            {
              key: 'form', label: 'แจ้งซ่อม',
              children: (
                <Form
                  form={form} layout="vertical" initialValues={{ urgency: 2, problemCategory: 1 }}
                  requiredMark={(label, { required }) => <>{label}{required && <span style={{ color: tone('red').fg, marginLeft: 4, fontWeight: 700 }}>*</span>}</>}
                >
                  <section className={s.panel} aria-labelledby="sec-device">
                    <h2 id="sec-device" className={s.secTitle}><span className={s.step}>1</span>อุปกรณ์ที่มีปัญหา</h2>
                    <div className={s.grid}>
                      <Form.Item label="เลขครุภัณฑ์" required extra="กดค้นหาเพื่อเติมข้อมูลอุปกรณ์ให้อัตโนมัติ">
                        <Space.Compact style={{ width: '100%' }}>
                          <Form.Item name="assetNo" noStyle rules={[{ required: true, message: 'กรุณาระบุเลขครุภัณฑ์' }]}>
                            <Input placeholder="เช่น IT-67-001" />
                          </Form.Item>
                          <Button type="primary" icon={<SearchOutlined />} onClick={() => { setAssetSearch(''); setAssetModalOpen(true) }}>ค้นหา</Button>
                        </Space.Compact>
                      </Form.Item>
                      <Form.Item name="deviceType" label="ประเภทอุปกรณ์" rules={[{ required: true, message: 'กรุณาเลือกประเภทอุปกรณ์' }]}>
                        <Select
                          placeholder="เลือกประเภทอุปกรณ์" allowClear
                          options={equipmentTypes.map(et => ({
                            value: et.id,
                            label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>{EQUIPMENT_TYPE_ICONS[et.id] ?? <ToolOutlined />}{et.name}</span>,
                          }))}
                        />
                      </Form.Item>
                      <Form.Item name="assetNames" label="ชื่ออุปกรณ์" rules={[{ required: true, message: 'กรุณาระบุชื่ออุปกรณ์' }]}>
                        <Input placeholder="ชื่อครุภัณฑ์" />
                      </Form.Item>
                      <Form.Item name="deviceLocation" label="สถานที่ติดตั้งอุปกรณ์" rules={[{ required: true, message: 'กรุณาระบุสถานที่ติดตั้ง' }]}>
                        <Input placeholder="เช่น ห้องการเงิน ชั้น 2 อาคาร A" />
                      </Form.Item>
                    </div>
                    <div className={s.optional}>ข้อมูลเพิ่มเติม (ไม่บังคับ)</div>
                    <div className={s.grid}>
                      <Form.Item name="deviceBrand" label="ยี่ห้อ / รุ่น"><Input placeholder="เช่น DELL OptiPlex 7090" /></Form.Item>
                      <Form.Item name="assetCompany" label="บริษัท"><Input placeholder="บริษัทผู้ผลิต" /></Form.Item>
                      <Form.Item name="assetFy" label="ปีงบประมาณ"><Input placeholder="เช่น 67" /></Form.Item>
                      <Form.Item name="price" label="ราคา (บาท)">
                        <InputNumber
                          style={{ width: '100%' }} placeholder="0.00" min={0}
                          formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                          parser={(v) => v?.replace(/,/g, '') as any}
                        />
                      </Form.Item>
                    </div>
                  </section>

                  <section className={s.panel} aria-labelledby="sec-problem">
                    <h2 id="sec-problem" className={s.secTitle}><span className={s.step}>2</span>ปัญหาที่พบ</h2>
                    <Form.Item name="problemCategory" label="หมวดหมู่ปัญหา" rules={[{ required: true, message: 'กรุณาเลือกหมวดหมู่ปัญหา' }]}>
                      <Radio.Group className={s.cards}>
                        {problemCategories.map(c => (
                          <Radio key={c.it_problem_category_id} value={c.it_problem_category_id} className={s.card}>
                            <span className={s.cardName}>{c.name}</span>
                            <span className={s.cardDesc}>{c.description}</span>
                          </Radio>
                        ))}
                      </Radio.Group>
                    </Form.Item>
                    <Form.Item
                      name="symptom" label="อาการที่พบ" rules={[{ required: true, message: 'กรุณาระบุอาการที่พบ' }]}
                      extra="ยิ่งละเอียดยิ่งซ่อมได้เร็ว เช่น เริ่มเป็นเมื่อไร มีข้อความ Error ว่าอะไร"
                    >
                      <TextArea
                        rows={4} showCount maxLength={500}
                        placeholder={`เช่น\n• เครื่องไม่ติด กดปุ่ม Power แล้วไม่มีสัญญาณ\n• เปิดโปรแกรมไม่ได้ ขึ้น Error ว่า...`}
                      />
                    </Form.Item>
                    <Form.Item name="urgency" label="ความเร่งด่วน" rules={[{ required: true, message: 'กรุณาเลือกความเร่งด่วน' }]}>
                      <Radio.Group className={s.cards}>
                        {priorityLevels.map(l => (
                          <Radio key={l.it_priority_level_id} value={l.it_priority_level_id} className={s.card}>
                            <Pill tone={priorityTone(l.name)}>{l.name}</Pill>
                            <span className={s.cardDesc}>{l.description}</span>
                          </Radio>
                        ))}
                      </Radio.Group>
                    </Form.Item>
                    <Form.Item label="ภาพถ่ายอาการ (ถ้ามี)" extra="สูงสุด 3 รูป รองรับ JPG, PNG, WEBP" style={{ marginBottom: 0 }}>
                      <Upload
                        listType="picture-card"
                        fileList={imageList}
                        accept=".jpg,.jpeg,.png,.gif,.webp"
                        beforeUpload={(file) => {
                          const isImage = file.type.startsWith('image/')
                          if (!isImage) {
                            message.error(`${file.name} ไม่ใช่ไฟล์รูปภาพ`)
                            return Upload.LIST_IGNORE
                          }
                          if (imageList.length >= 3) {
                            message.error('อัปโหลดได้สูงสุด 3 รูปเท่านั้น')
                            return Upload.LIST_IGNORE
                          }
                          return false
                        }}
                        onChange={({ fileList }) => setImageList(fileList.slice(0, 3))}
                        onRemove={(file) => setImageList(prev => prev.filter(f => f.uid !== file.uid))}
                      >
                        {imageList.length < 3 && <div className={s.upload}><UploadOutlined /><div>อัปโหลดรูป</div></div>}
                      </Upload>
                    </Form.Item>
                  </section>

                  <div className={s.submit}>
                    <Button size="large" onClick={() => { form.resetFields(); setImageList([]) }}>ล้างข้อมูล</Button>
                    <Button type="primary" size="large" icon={<SendOutlined />} onClick={handleSubmit}>ส่งคำร้องแจ้งซ่อม</Button>
                  </div>
                </Form>
              ),
            },
            {
              key: 'status', label: 'รายการซ่อม',
              children: (
                <>
                  {filterBar}
                  <Table
                    className={s.table} dataSource={filteredRequests} columns={columns} rowKey="it_repair_request_id" scroll={{ x: 1180 }}
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    locale={{ emptyText: 'ไม่พบงานซ่อมตามเงื่อนไข' }}
                    onRow={(r) => ({ onClick: () => setDetailModal(r), style: { cursor: 'pointer' } })}
                  />
                </>
              ),
            },
            {
              key: 'kanban', label: 'Kanban',
              children: (
                <>
                  {filterBar}
                  <p className={s.hint}>บอร์ดแสดงเฉพาะงานที่ยังดำเนินการอยู่ งานที่ซ่อมเสร็จ ปฏิเสธ หรือซื้อทดแทน ดูได้ที่รายการซ่อม</p>
                  <RepairKanbanView
                    rows={filteredRequests}
                    onDetail={(row) => {
                      const full = requests.find(x => x.it_repair_request_id === row.it_repair_request_id)
                      if (full) setDetailModal(full)
                    }}
                  />
                </>
              ),
            },
          ]}
        />
      </main>

      {/* ── ค้นหาครุภัณฑ์ ── */}
      <Modal
        title="ค้นหาครุภัณฑ์คอมพิวเตอร์และอุปกรณ์ IT" open={assetModalOpen}
        onCancel={() => { setAssetModalOpen(false); setAssetSearch('') }}
        footer={null} width={1200} destroyOnHidden
      >
        <Input
          prefix={<SearchOutlined />} placeholder="เลขครุภัณฑ์ ชื่ออุปกรณ์ Serial Number หรือหน่วยงาน"
          value={assetSearch} onChange={e => setAssetSearch(e.target.value)} allowClear autoFocus size="large" style={{ marginBottom: 16 }}
        />
        <Table
          dataSource={assetResults} rowKey="noid" loading={assetLoading} size="small" scroll={{ x: 900 }}
          pagination={{ pageSize: 8, size: 'small' }}
          columns={[
            { title: 'เลขครุภัณฑ์', dataIndex: 'noid',        key: 'noid',        width: 140, render: (v: string) => <span className={s.no}>{v}</span> },
            { title: 'ชื่ออุปกรณ์',  dataIndex: 'names',       key: 'names' },
            { title: 'รุ่น',          dataIndex: 'models',      key: 'models',      width: 140 },
            { title: 'บริษัท',        dataIndex: 'companyname', key: 'companyname', width: 140 },
            { title: 'สถานที่',       dataIndex: 'locates',     key: 'locates',     width: 160 },
            { title: 'ปีงบ',          dataIndex: 'fy',          key: 'fy',          width: 70 },
            {
              title: 'ราคา/หน่วย', dataIndex: 'perunits', key: 'perunits', width: 120, align: 'right' as const,
              render: (v: number | null) => v != null ? v.toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '-',
            },
            {
              title: '', key: 'action', width: 80, align: 'center' as const,
              render: (_: unknown, record: EquipmentAsset) => <Button type="primary" size="small" onClick={() => handleSelectItAsset(record)}>เลือก</Button>,
            },
          ]}
        />
      </Modal>

      {/* ── รายละเอียดคำร้อง ── */}
      <Modal
        title={<span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>คำร้อง {repairNo(d?.it_repair_request_id)}{d && <StatusPill r={d} />}</span>}
        open={!!d} onCancel={() => setDetailModal(null)} width={900} destroyOnHidden
        footer={
          <Space>
            <Button onClick={() => setDetailModal(null)}>ปิด</Button>
            <Button type="primary" icon={<PrinterOutlined />} onClick={() => d && setPrintSlip(d)}>พิมพ์ใบส่งซ่อม</Button>
          </Space>
        }
      >
        {d && (
          <>
            <div className={s.problem}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <Pill tone={categoryTone(d.problem_category_name)}>{d.problem_category_name}</Pill>
                <Pill tone={priorityTone(d.priority_name)}>{d.priority_name}</Pill>
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{d.problem_description}</div>
            </div>
            <Descriptions column={{ xs: 1, md: 2, lg: 2, xl: 2, xxl: 2 }} size="small" bordered styles={{ label: { width: 130, fontWeight: 600, color: 'var(--app-text)' } }}>
              <Descriptions.Item label="ผู้แจ้ง">{d.created_by_name}</Descriptions.Item>
              <Descriptions.Item label="วันที่แจ้ง">{fmtThaiDateTime(d.created_at)}</Descriptions.Item>
              <Descriptions.Item label="หน่วยงาน">{[d.major_name, d.submajor_name].filter(Boolean).join(' · ')}</Descriptions.Item>
              <Descriptions.Item label="สถานที่ติดตั้ง">{d.location || '-'}</Descriptions.Item>
              <Descriptions.Item label="อุปกรณ์">{[d.equipment_type_name, d.equipment_name].filter(Boolean).join(' · ')}</Descriptions.Item>
              <Descriptions.Item label="ยี่ห้อ/รุ่น">{d.brand || '-'}</Descriptions.Item>
              <Descriptions.Item label="เลขครุภัณฑ์">{d.equipment_number || '-'}</Descriptions.Item>
              <Descriptions.Item label="ช่างผู้รับงาน">{d.assigned_to_name || 'ยังไม่มีผู้รับงาน'}</Descriptions.Item>
            </Descriptions>
            <h3 className={s.h3}>ความคืบหน้า</h3>
            <Timeline items={timeline} />
            {(detailImagesLoading || detailImages.length > 0) && (
              <>
                <h3 className={s.h3} style={{ marginTop: 0 }}>ภาพถ่ายอาการ</h3>
                {detailImagesLoading ? <Spin size="small" /> : (
                  <AntImage.PreviewGroup>
                    <Space wrap>
                      {detailImages.map(img => (
                        <AntImage
                          key={img.it_repair_request_image_id} alt="ภาพถ่ายอาการ"
                          src={withBase(`/api/v1/it/repair-request-images/${img.it_repair_request_image_id}/file`)}
                          width={96} height={96} style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid var(--app-border-strong)' }}
                        />
                      ))}
                    </Space>
                  </AntImage.PreviewGroup>
                )}
              </>
            )}
          </>
        )}
      </Modal>

      {/* ── ใบส่งซ่อม ── */}
      <Modal
        title={`ใบส่งซ่อม ${repairNo(printSlip?.it_repair_request_id)}`} open={!!printSlip} onCancel={() => setPrintSlip(null)}
        footer={<Button onClick={() => setPrintSlip(null)}>ปิด</Button>}
        width="90%" style={{ top: 24, maxWidth: 1100 }} styles={{ body: { padding: 0, height: '80vh' } }} destroyOnHidden
      >
        <div style={{ width: '100%', height: '100%' }}>
          {printSlip && <RepairSlipPDFViewer data={toSlipData(printSlip, printPr)} />}
        </div>
      </Modal>
    </div>
  )
}

export default function Page() {
  const isDark = useThemeMode().mode === 'dark'
  return (
    <AppThemeProvider colorPrimary={PRIMARY}>
      <ConfigProvider
        theme={{
          // ขอบช่องกรอกเข้มพอให้เห็นบนพื้นขาว (≥ 3:1)
          token: { colorBorder: isDark ? '#64748b' : '#7c8aa0', colorText: isDark ? '#e2e8f0' : '#1e293b' },
          components: {
            Pagination: isDark ? { itemActiveColor: '#5eead4', itemActiveColorHover: '#99f6e4' } : {},
            Table: { headerBg: isDark ? '#12433f' : '#00564a', headerColor: isDark ? '#ccfbf1' : '#ffffff', headerSplitColor: 'transparent', borderColor: 'var(--app-border-strong)' },
          },
        }}
      >
        <PageContent />
      </ConfigProvider>
    </AppThemeProvider>
  )
}
