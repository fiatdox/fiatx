'use client'
// ธีมและชิ้นส่วนรูปแบบเส้นบาง (คู่กับ clean.module.css) — ใช้กับหน้าขอรหัสผู้ใช้งานระบบ และหน้าจัดการงานซ่อม
import React from 'react'
import { ConfigProvider } from 'antd'
import { AppThemeProvider, useThemeMode } from './ThemeProvider'
import { useTone, type ToneName } from './repairTone'
import m from './clean.module.css'

/** ป้ายพื้นสีอ่อน ไม่มีเส้นขอบ */
export const SoftPill = ({ tone, children }: { tone: ToneName; children: React.ReactNode }) => {
  const c = useTone()(tone)
  return <span className={m.pill} style={{ color: c.fg, background: c.bg }}>{children}</span>
}

/** ช่องตัวเลขในแถบสรุป — มี onClick = ปุ่มกรอง */
export function Stat({ tone, label, value, sub, on, onClick }: { tone: ToneName; label: string; value: React.ReactNode; sub?: string; on?: boolean; onClick?: () => void }) {
  const body = <><span className={m.statLabel}><i className={m.dot} style={{ ['--t' as string]: useTone()(tone).bd }} />{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</>
  return onClick
    ? <button type="button" className={`${m.stat} ${on ? m.statOn : ''}`} aria-pressed={!!on} onClick={onClick}>{body}</button>
    : <div className={m.stat}>{body}</div>
}

/** ธีมเส้นบาง — เส้นบาง สีอ่อน ปุ่มไม่มีเงา (ครอบทั้งหน้ารวม Drawer/Modal) */
export function CleanTheme({ children }: { children: React.ReactNode }) {
  const dark = useThemeMode().mode === 'dark'
  const ink = dark ? '#f1f5f9' : '#0f172a', ink2 = dark ? '#b6c2d1' : '#475569', line = dark ? '#2f3e54' : '#e2e8f0'
  return (
    <AppThemeProvider colorPrimary={dark ? '#0f766e' : '#00695a'}>
      <ConfigProvider modal={{ className: m.drawer }} theme={{
        token: {
          colorText: ink, colorTextDescription: ink2, colorTextPlaceholder: dark ? '#a3b1c4' : '#5b6b80',
          colorBorder: dark ? '#64748b' : '#a9b6c6', colorBorderSecondary: line, colorSplit: line, controlHeight: 38,
          ...(dark ? { colorLink: '#5eead4', colorLinkHover: '#99f6e4', colorErrorText: '#fca5a5' } : { colorErrorText: '#b91c1c' }),
        },
        components: {
          Button: { primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none', fontWeight: 600, ...(dark ? { colorError: '#fca5a5', colorErrorHover: '#fecaca', dangerColor: '#450a0a', colorPrimary: '#0f766e', colorPrimaryHover: '#0b7f75', colorPrimaryActive: '#115e59' } : { colorError: '#b91c1c', colorErrorHover: '#991b1b' }) },
          Tag: { fontSizeSM: 13, fontSizeIcon: 12 },
          Breadcrumb: { itemColor: ink2, linkColor: ink2, separatorColor: ink2 },
          Table: { headerBg: dark ? '#26354a' : '#f4f7fa', headerColor: ink2, headerSplitColor: 'transparent', borderColor: line, rowHoverBg: dark ? '#24354a' : '#f6faf9', headerBorderRadius: 0, cellPaddingBlock: 14 },
          Pagination: dark ? { itemActiveColor: '#5eead4', itemActiveColorHover: '#99f6e4' } : {},
        },
      }}>
        {children}
      </ConfigProvider>
    </AppThemeProvider>
  )
}
