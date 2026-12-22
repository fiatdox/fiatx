'use client'
// รายการคำขอ + การ์ดกรองสถานะ + ลิ้นชักรายละเอียด — ใช้ร่วมกันสามหน้า (ผู้ขอ / หัวหน้า / ผู้จัดทำ)
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Drawer, Input, Skeleton, Table } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import s from './med.module.css'
import { StatusPill, Tile } from './statUI'
import { STATUS, api, type StatRequest, type StatStatus } from './statShared'

type Filter = StatStatus | 'all'

export function useRequests(scope: 'mine' | 'assigned' | 'all') {
  const [rows, setRows] = useState<StatRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(() => api<StatRequest[]>(`?scope=${scope}`)
    .then(x => { setRows(x); setError(null) }, e => setError((e as Error).message))
    .finally(() => setLoading(false)), [scope])
  useEffect(() => { void load() }, [load])
  return { rows, error, loading, load, reload: () => { setLoading(true); return load() } }
}

export function RequestList({ data, statuses, initial, columns, emptyText, drawerTitle, renderDetail, actionLabel }: {
  data: ReturnType<typeof useRequests>
  statuses: StatStatus[]
  initial: Filter
  columns: ColumnsType<StatRequest>
  emptyText: string
  drawerTitle: string
  /** close = ปิดลิ้นชัก (เรียกหลังทำรายการสำเร็จ) */
  renderDetail: (r: StatRequest, close: () => void) => React.ReactNode
  actionLabel: (r: StatRequest) => string
}) {
  const [filter, setFilter] = useState<Filter>(initial)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<StatRequest | null>(null)
  const [detail, setDetail] = useState<StatRequest | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const openId = open?.id

  useEffect(() => {
    if (!openId) return
    let alive = true
    api<StatRequest>(`/${openId}`).then(x => { if (alive) { setDetail(x); setDetailError(null) } }, e => { if (alive) setDetailError((e as Error).message) })
    return () => { alive = false }
  }, [openId])
  const close = () => { setOpen(null); setDetail(null); setDetailError(null) }

  const rows = data.rows ?? []
  const q = search.trim().toLowerCase()
  const shown = rows.filter(r => (filter === 'all' || r.status === filter)
    && (!q || [r.request_no, r.requester_name, r.requester_department, r.purpose_category_name, r.purpose_detail, r.data_detail].some(v => (v ?? '').toLowerCase().includes(q))))
  const current = detail && detail.id === openId ? detail : null

  return (
    <>
      <div className={s.tiles}>
        {statuses.map(k => <Tile key={k} tone={STATUS[k].tone} label={STATUS[k].label} value={data.rows ? rows.filter(r => r.status === k).length : '–'} on={filter === k} onClick={() => setFilter(filter === k ? 'all' : k)} />)}
        <Tile tone="teal" label="ทั้งหมด" value={data.rows ? rows.length : '–'} on={filter === 'all'} onClick={() => setFilter('all')} />
      </div>
      <div className={s.toolbar}>
        <Input className={s.search} size="large" allowClear prefix={<SearchOutlined />} placeholder="ค้นหาเลขที่ ผู้ขอ หรือข้อมูลที่ขอ" aria-label="ค้นหาคำขอ" value={search} onChange={e => setSearch(e.target.value)} />
        <Button size="large" icon={<ReloadOutlined />} loading={data.loading} onClick={() => void data.reload()}>โหลดใหม่</Button>
        <span className={s.found}>{filter === 'all' ? 'ทั้งหมด' : STATUS[filter].label} {shown.length} คำขอ</span>
      </div>
      {data.error && <Alert type="error" showIcon title={data.error} style={{ marginBottom: 14 }} />}
      <Table
        className={s.table} rowKey="id" loading={data.loading} dataSource={shown} scroll={{ x: 1080 }}
        columns={[
          ...columns,
          { title: 'สถานะ', dataIndex: 'status', width: 150, render: (v: StatStatus) => <StatusPill status={v} /> },
          { title: '', key: 'action', width: 140, align: 'center', render: (_, r) => <Button type="primary" aria-label={`${actionLabel(r)} ${r.request_no}`} onClick={e => { e.stopPropagation(); setOpen(r) }}>{actionLabel(r)}</Button> },
        ]}
        onRow={r => ({ onClick: () => setOpen(r), style: { cursor: 'pointer' } })}
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
        locale={{ emptyText: <p className={s.empty}>{q || filter !== 'all' ? 'ไม่พบคำขอตามเงื่อนไข' : emptyText}</p> }}
      />
      <Drawer
        rootClassName={s.drawer} size={720} open={!!open} onClose={close}
        title={<span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>{drawerTitle} {open?.request_no}{(current ?? open) && <StatusPill status={(current ?? open)!.status} />}</span>}
      >
        {detailError ? <Alert type="error" showIcon title={detailError} /> : !current ? <Skeleton active paragraph={{ rows: 10 }} /> : <div key={current.id}>{renderDetail(current, close)}</div>}
      </Drawer>
    </>
  )
}
