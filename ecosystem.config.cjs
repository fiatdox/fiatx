// PM2 — frontend (Next.js) · ต้อง npm run build ให้เสร็จก่อนทุกครั้ง
//   เริ่ม / ใช้ค่าใหม่ : pm2 startOrRestart ecosystem.config.cjs --update-env
//   ดู log           : pm2 logs exp-web
//
// ค่าตั้งและรหัสลับอยู่ใน .env (Next โหลดเองจาก cwd) — ห้ามใส่ในไฟล์นี้ เพราะไฟล์นี้อยู่ใน git
// ค่า NEXT_PUBLIC_* ฝังตอน build แก้แล้วต้อง build ใหม่ แค่ restart ไม่พอ
// eslint-disable-next-line @typescript-eslint/no-require-imports -- PM2 อ่านไฟล์นี้แบบ CommonJS
const { join } = require('node:path')

module.exports = {
  apps: [
    {
      name: 'exp-web',
      cwd: __dirname,
      // เรียกไฟล์ของ Next ตรงๆ ไม่ผ่าน npm: บน Windows PM2 รัน npm.cmd ไม่ได้ และสั่งหยุดแล้วโปรเซสลูกอาจค้างพอร์ต
      script: join(__dirname, 'node_modules', 'next', 'dist', 'bin', 'next'),
      args: 'start --port=5555',
      exec_mode: 'fork',
      instances: 1,

      watch: false,
      autorestart: true,
      exp_backoff_restart_delay: 200, // ล้มซ้ำๆ จะเว้นช่วงนานขึ้นเอง
      max_memory_restart: '1G',
      windowsHide: true,
      env: { NODE_ENV: 'production' },

      out_file: join(__dirname, 'logs', 'pm2-out.log'),
      error_file: join(__dirname, 'logs', 'pm2-error.log'),
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
}
