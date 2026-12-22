'use client'
// ส่วนที่หน้า Smart Hospital dashboard และ edit ใช้ร่วมกัน: ระดับผลประเมิน, ชั้นแฟ้ม 4 ด้าน, การอ่านคะแนนจาก localStorage
import React, { useMemo, useSyncExternalStore } from 'react'
import { Tooltip } from 'antd'
import s from '@/app/components/board/board.module.css'
import { STORAGE_KEY, dimensionTotals, loadDimensions, type AssessItem, type Dimension } from './data'

export const TARGET = 80

export type Level = 'excellent' | 'good' | 'fair' | 'poor'
export const LEVEL: Record<Level, { label: string; color: string }> = {
  excellent: { label: 'ดีเยี่ยม', color: '#16a34a' },
  good: { label: 'ดี', color: '#65a30d' },
  fair: { label: 'พอใช้', color: '#d97706' },
  poor: { label: 'ต้องปรับปรุง', color: '#dc2626' },
}
export const levelOf = (pct: number): Level => (pct >= 80 ? 'excellent' : pct >= 60 ? 'good' : pct >= 40 ? 'fair' : 'poor')
export const itemPct = (i: AssessItem) => (i.maxScore > 0 ? Math.round((i.earnedScore / i.maxScore) * 100) : 0)
export const reqGap = (i: AssessItem) => Math.max(0, i.requiredMax - i.requiredEarned)
export const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

// อ่าน localStorage แบบไม่ต้อง setState ใน effect — ฝั่ง server ได้ null (แสดง skeleton) · อัปเดตเมื่อแท็บอื่นบันทึก
const subscribe = (cb: () => void) => { window.addEventListener('storage', cb); return () => window.removeEventListener('storage', cb) }
const snapshot = () => localStorage.getItem(STORAGE_KEY) ?? ''
const serverSnapshot = () => null
/** คะแนนที่บันทึกไว้ (null = ยังอยู่ฝั่ง server/กำลัง hydrate) · version ใช้บังคับอ่านใหม่ */
export function useSavedDimensions(version = 0): Dimension[] | null {
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  return useMemo(() => (raw === null ? null : loadDimensions()), [raw, version]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** ชั้นแฟ้ม 4 ด้าน (ระดับสี = ร้อยละ · เส้นประ = เป้าหมาย) */
export function ScoreShelf({ dims, active, onToggle }: { dims: Dimension[]; active: string | null; onToggle: (k: string) => void }) {
  const totals = dims.map(dimensionTotals)
  return (
    <div>
      <div className={s.shelf} role="group" aria-label="ร้อยละรายด้าน (กดเพื่อเลือกด้าน)">
        {dims.map((d, i) => (
          <Tooltip key={d.key} title={`ด้าน ${d.no} ${d.name} ${num(totals[i].earned)}/${num(totals[i].max)} คะแนน`}>
            <button
              type="button" className={s.spine} aria-pressed={active === d.key}
              aria-label={`ด้าน ${d.no} ${d.short} ร้อยละ ${totals[i].pct}`}
              onClick={() => onToggle(d.key)} style={{ ['--spine-color' as string]: d.color }}
            >
              <span className={s.spinePct}>{totals[i].pct}%</span>
              <span className={s.spineBody} style={{ height: 168, width: 58, maxWidth: 58 }}>
                <span className={s.spineFill} style={{ height: `${totals[i].pct}%`, background: d.color }} />
                <span className={s.spineTarget} style={{ bottom: `${TARGET}%` }} aria-hidden />
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {d.no}. {d.short}
              </span>
            </button>
          </Tooltip>
        ))}
      </div>
      <div className={s.shelfLegend}>เส้นประ = เป้าหมาย {TARGET}%</div>
    </div>
  )
}

/** ธีม antd ของหน้า Smart Hospital (สีหลัก + แถบตัวเลือกสีหลัก) */
export const boardTheme = (dark: boolean) => ({
  token: { colorPrimary: '#006a5a', borderRadius: 8 },
  components: {
    Segmented: {
      itemSelectedBg: '#006a5a', itemSelectedColor: '#ffffff',
      trackBg: dark ? '#0b1324' : '#dfe7ee', itemColor: dark ? '#cbd5e1' : '#334155',
      itemHoverColor: dark ? '#ffffff' : '#0f172a', trackPadding: 3,
    },
  },
})
