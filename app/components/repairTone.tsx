'use client'
// ชุดสีของงานแจ้งซ่อม IT — แยกค่าโหมดสว่าง/มืด ให้ตัวหนังสืออ่านชัด (≥ 4.5:1) ทั้งสองโหมด
// fg = ตัวหนังสือ · bg = พื้นป้าย · bd = เส้นขอบ · solid = พื้นทึบที่ใช้กับตัวหนังสือขาว
import React from 'react'
import { useThemeMode } from './ThemeProvider'

export type ToneName = 'amber' | 'cyan' | 'violet' | 'orange' | 'teal' | 'blue' | 'green' | 'red' | 'pink' | 'slate'
export interface Tone { fg: string; bg: string; bd: string; solid: string }

const LIGHT: Record<ToneName, Tone> = {
  amber:  { fg: '#92400e', bg: '#fef3c7', bd: '#f59e0b', solid: '#b45309' },
  cyan:   { fg: '#155e75', bg: '#cffafe', bd: '#06b6d4', solid: '#0e7490' },
  violet: { fg: '#5b21b6', bg: '#ede9fe', bd: '#8b5cf6', solid: '#6d28d9' },
  orange: { fg: '#9a3412', bg: '#ffedd5', bd: '#f97316', solid: '#c2410c' },
  teal:   { fg: '#115e59', bg: '#ccfbf1', bd: '#14b8a6', solid: '#0f766e' },
  blue:   { fg: '#1e40af', bg: '#dbeafe', bd: '#3b82f6', solid: '#1d4ed8' },
  green:  { fg: '#166534', bg: '#dcfce7', bd: '#22c55e', solid: '#15803d' },
  red:    { fg: '#991b1b', bg: '#fee2e2', bd: '#ef4444', solid: '#b91c1c' },
  pink:   { fg: '#9d174d', bg: '#fce7f3', bd: '#ec4899', solid: '#be185d' },
  slate:  { fg: '#334155', bg: '#e2e8f0', bd: '#94a3b8', solid: '#475569' },
}
const DARK: Record<ToneName, Tone> = {
  amber:  { fg: '#fcd34d', bg: '#453a1f', bd: '#b7791f', solid: '#b45309' },
  cyan:   { fg: '#67e8f9', bg: '#164050', bd: '#0e8ba5', solid: '#0e7490' },
  violet: { fg: '#d0bfff', bg: '#372f63', bd: '#7c5ce0', solid: '#6d28d9' },
  orange: { fg: '#fdba74', bg: '#4a2e1c', bd: '#c2621b', solid: '#c2410c' },
  teal:   { fg: '#5eead4', bg: '#12433f', bd: '#14877b', solid: '#0f766e' },
  blue:   { fg: '#a5c8ff', bg: '#1e3a66', bd: '#3b74d6', solid: '#1d4ed8' },
  green:  { fg: '#86efac', bg: '#17432b', bd: '#20924a', solid: '#15803d' },
  red:    { fg: '#fca5a5', bg: '#4d2328', bd: '#d14343', solid: '#b91c1c' },
  pink:   { fg: '#f9a8d4', bg: '#4b2140', bd: '#c93b81', solid: '#be185d' },
  slate:  { fg: '#cbd5e1', bg: '#334155', bd: '#64748b', solid: '#475569' },
}

/** คืนฟังก์ชันหยิบสีตามโหมดปัจจุบัน */
export const useTone = () => {
  const set = useThemeMode().mode === 'dark' ? DARK : LIGHT
  return (n: ToneName) => set[n]
}

/** ป้ายสถานะ/หมวดหมู่ */
export const Pill = ({ tone, icon, children }: { tone: ToneName; icon?: React.ReactNode; children: React.ReactNode }) => {
  const c = useTone()(tone)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 9px', borderRadius: 999, fontSize: 13, fontWeight: 600, lineHeight: 1.5, color: c.fg, background: c.bg, border: `1px solid ${c.bd}` }}>
      {icon}{children}
    </span>
  )
}

// ชื่อจากตาราง it_priority_levels (ปกติ/ปานกลาง/เร่งด่วน/วิกฤต) + ชื่อเดิมที่อาจค้างในงานเก่า
const PRIORITY: Record<string, ToneName> = { 'วิกฤต': 'red', 'ด่วนมาก': 'red', 'เร่งด่วน': 'orange', 'ด่วน': 'orange', 'ปานกลาง': 'blue' }
export const priorityTone = (name?: string | null): ToneName => PRIORITY[name?.trim() ?? ''] ?? 'slate'

// ตาราง it_problem_category
export const categoryTone = (name?: string | null): ToneName => {
  const n = name ?? ''
  if (n.startsWith('ฮาร์ดแวร์')) return 'red'
  if (n.startsWith('ซอฟต์แวร์')) return 'blue'
  if (n.startsWith('เครือข่าย')) return 'teal'
  if (n.startsWith('อุปกรณ์ต่อพ่วง')) return 'violet'
  return 'slate'
}
