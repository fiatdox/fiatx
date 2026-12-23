'use client'
// หน้าโฮม — "ทำบ่อย" (เมนูที่ปักหมุด ★) + "เมนูทั้งหมด" แยกแท็บตามกลุ่ม
// รายการเมนูและการกรองตามสิทธิ์อยู่ที่ page.tsx · ที่ปักหมุดจำไว้ในเบราว์เซอร์ (localStorage) แยกแต่ละเครื่อง
import React, { useState, useSyncExternalStore } from 'react'
import { ConfigProvider, Segmented } from 'antd'
import { useThemeMode } from '@/app/components/ThemeProvider'
import { StarFilled, StarOutlined } from '@ant-design/icons'
import s from './home.module.css'

export interface Shortcut {
  key: string          // route ปลายทาง (หรือ USER_REQUEST_KEY / MY_HIS_SESSION_KEY = เปิดหน้าต่างในหน้านี้)
  icon: React.ReactNode
  label: string
  desc?: string        // คำอธิบายบรรทัดเดียวใต้ชื่อเมนู
  color: string
  roles?: string[]     // สิทธิ์เฉพาะของไทล์นี้ — ไม่ระบุ = ยึดตาม menuAccess
  supervisor?: boolean // ต้องถูกแต่งตั้งเป็นหัวหน้าหน่วย (ถามจาก backend)
}

export interface ShortcutGroup {
  key: string
  title: string
  hint: string
  items: Shortcut[]
}

// ── ปักหมุด (localStorage) ──
const PIN_KEY = 'home-pinned-v1'
const PIN_EVENT = 'home-pinned-change'
const MAX_PINS = 8
/** ไม่ใช่ route — เปิดหน้าต่างเคลียร์ session HOSxP ของตัวเอง */
export const MY_HIS_SESSION_KEY = 'my-his-session'
/** ค่าเริ่มต้นเมื่อยังไม่เคยปักหมุด — งานที่ใช้บ่อยที่สุด */
const DEFAULT_PINS = ['/hr/leave', '/information-technology/maintenance', '/accounting/salary', '/general/vehicle/request', MY_HIS_SESSION_KEY]

const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  window.addEventListener(PIN_EVENT, cb)
  return () => { window.removeEventListener('storage', cb); window.removeEventListener(PIN_EVENT, cb) }
}
const snapshot = () => localStorage.getItem(PIN_KEY)
const serverSnapshot = () => null
const parsePins = (raw: string | null): string[] => {
  if (raw === null) return DEFAULT_PINS
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : DEFAULT_PINS
  } catch {
    return DEFAULT_PINS
  }
}
const writePins = (pins: string[]) => {
  localStorage.setItem(PIN_KEY, JSON.stringify(pins))
  window.dispatchEvent(new Event(PIN_EVENT))
}

const NO_KEYS: string[] = []

/** locked = เมนูที่ปักไว้ให้เสมอตามหน้าที่ (แสดงก่อน เลิกปักไม่ได้ นับรวมใน MAX_PINS)
 *  preview = ADMIN กำลังดูแบบผู้ใช้คนอื่น: กดเข้าเมนู/ปักหมุดไม่ได้ และไม่แสดง "ทำบ่อย" (หมุดจำไว้ในเครื่องของเจ้าตัว ไม่รู้ว่าปักอะไรไว้) */
export function HomeMenu({ groups, onOpen, preview = false, locked = NO_KEYS }: { groups: ShortcutGroup[]; onOpen: (s: Shortcut) => void; preview?: boolean; locked?: string[] }) {
  const saved = parsePins(useSyncExternalStore(subscribe, snapshot, serverSnapshot))
  const [tab, setTab] = useState<string | null>(null)
  const dark = useThemeMode().mode === 'dark'

  const all = new Map(groups.flatMap(g => g.items.map(i => [i.key, i] as const)))
  const forced = locked.filter(k => all.has(k))
  const room = MAX_PINS - forced.length
  // ที่ผู้ใช้ปักเอง (เฉพาะเมนูที่ยังเห็นอยู่) — เกินที่ว่างแสดงอันล่าสุด
  const own = saved.filter(k => all.has(k) && !forced.includes(k)).slice(-room)
  const pins = [...forced, ...own]
  const quick = pins.map(k => all.get(k)).filter((x): x is Shortcut => !!x)
  const active = groups.find(g => g.key === tab) ?? groups[0]
  if (!active) return <div className={s.secHint} style={{ padding: 16 }}>ไม่มีเมนูที่ใช้ได้</div>

  const togglePin = (key: string) => {
    if (forced.includes(key)) return
    if (own.includes(key)) writePins(own.filter(k => k !== key))
    else writePins([...own, key].slice(-room))
  }

  return (
    <>
      {!preview && <section className={s.sec} aria-labelledby="home-quick">
        <div className={s.secHead}>
          <h2 id="home-quick" className={s.secTitle}>ทำบ่อย</h2>
          <span className={s.secHint}>กด ☆ ที่เมนูด้านล่างเพื่อปักหมุดไว้ตรงนี้ (สูงสุด {MAX_PINS} เมนู)</span>
        </div>
        {quick.length > 0 ? (
          <div className={s.quick}>
            {quick.map(a => (
              <button key={a.key} type="button" className={s.q} style={{ ['--c' as string]: a.color }} onClick={() => onOpen(a)}>
                <span className={s.qIcon} aria-hidden>{a.icon}</span>
                <span style={{ minWidth: 0 }}>
                  <span className={s.qLabel}>{a.label}</span>
                  {a.desc && <span className={s.qDesc}>{a.desc}</span>}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className={s.secHint} style={{ padding: '18px 16px', border: '1px dashed var(--app-border)', borderRadius: 14 }}>
            ยังไม่ได้ปักหมุดเมนู กด ☆ หลังชื่อเมนูด้านล่างเพื่อเพิ่มเมนูที่ใช้บ่อย
          </div>
        )}
      </section>}

      <section className={s.sec} aria-labelledby="home-all">
        <div className={s.secHead}>
          <h2 id="home-all" className={s.secTitle}>เมนูทั้งหมด</h2>
          <span className={s.secHint}>{active.hint}</span>
        </div>
        {groups.length > 1 && (
          <div style={{ marginBottom: 12, overflowX: 'auto' }}>
            <ConfigProvider theme={{ components: { Segmented: {
              itemSelectedBg: '#006a5a', itemSelectedColor: '#ffffff', trackPadding: 3,
              trackBg: dark ? '#0b1324' : '#dfe7ee', itemColor: dark ? '#cbd5e1' : '#334155', itemHoverColor: dark ? '#ffffff' : '#0f172a',
            } } }}>
              <Segmented
                value={active.key}
                onChange={v => setTab(String(v))}
                options={groups.map(g => ({ value: g.key, label: `${g.title} ${g.items.length}` }))}
              />
            </ConfigProvider>
          </div>
        )}
        <div className={s.list} role="list">
          {active.items.map(a => {
            const pinned = pins.includes(a.key)
            const isForced = forced.includes(a.key)
            return (
              <div key={a.key} className={s.item} role="listitem" style={{ ['--c' as string]: a.color }}>
                <button type="button" className={s.itemMain} disabled={preview} onClick={() => onOpen(a)}>
                  <span className={s.itemIcon} aria-hidden>{a.icon}</span>
                  <span className={s.itemText}>
                    <span className={s.itemLabel}>{a.label}</span>
                    {a.desc && <span className={s.itemDesc}>{a.desc}</span>}
                  </span>
                </button>
                {!preview && <button
                  type="button" className={`${s.star} ${pinned ? s.starOn : ''}`}
                  aria-pressed={pinned} disabled={isForced}
                  aria-label={isForced ? `${a.label} ปักหมุดไว้ให้หัวหน้าเสมอ` : pinned ? `เลิกปักหมุด ${a.label}` : `ปักหมุด ${a.label} ไว้ที่ทำบ่อย`}
                  title={isForced ? 'ปักหมุดไว้ให้หัวหน้าเสมอ' : pinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้ที่ทำบ่อย'}
                  onClick={() => togglePin(a.key)}
                >
                  {pinned ? <StarFilled /> : <StarOutlined />}
                </button>}
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}
