// รูปบุคลากร — URL สำหรับแสดง และย่อภาพที่เลือกก่อนอัปโหลด (backend รับไม่เกิน 1 MB)

/** URL รูปของบุคลากร · v = photo_updated_at ใช้กันแคชเก่าหลังเปลี่ยนรูป — ไม่มีรูปคืน undefined */
export const staffPhotoUrl = (id: number, v?: string | null) =>
  v ? `/api/v1/users/${id}/photo?v=${encodeURIComponent(v)}` : undefined

const MAX_SIDE = 800
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'
export const PHOTO_MAX_INPUT_MB = 15

/** ย่อไฟล์ภาพเป็น JPEG ด้านยาวไม่เกิน 800px — คืน data URL หรือโยน Error พร้อมข้อความภาษาไทย */
export async function fileToPhotoDataUrl(file: File): Promise<string> {
  if (!PHOTO_ACCEPT.split(',').includes(file.type)) throw new Error('รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP')
  if (file.size > PHOTO_MAX_INPUT_MB * 1024 * 1024) throw new Error(`ไฟล์ใหญ่เกิน ${PHOTO_MAX_INPUT_MB} MB`)
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('เปิดไฟล์รูปไม่ได้'))
      el.src = url
    })
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('เบราว์เซอร์ไม่รองรับการย่อรูป')
    ctx.fillStyle = '#fff' // PNG โปร่งใส → พื้นขาว (JPEG ไม่มีความโปร่งใส)
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    URL.revokeObjectURL(url)
  }
}
