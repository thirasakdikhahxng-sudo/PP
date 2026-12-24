# คู่มือนำขึ้นออนไลน์ — Restaurant Booking Custom v6.4

## สถาปัตยกรรมที่เตรียมไว้
- GitHub: เก็บซอร์สโค้ด (ห้ามอัปโหลด `.env`, `node_modules`, ข้อมูลฐานข้อมูล หรือไฟล์สลิป)
- Render Web Service: รัน Node.js / Express และให้ URL HTTPS
- Railway MySQL: ฐานข้อมูล MySQL ที่เข้ากับโค้ดปัจจุบัน โดยเปิด TCP Proxy เพื่อให้ Render เชื่อมต่อได้
- Render Persistent Disk ที่ `/var/data`: เก็บไฟล์สลิปให้ไม่หายเมื่อ deploy ใหม่

> โปรเจกต์นี้ใช้ MySQL ผ่าน `mysql2` อยู่แล้ว ไม่ใช่ SQLite บนเซิร์ฟเวอร์ และไม่สามารถใช้ GitHub Pages เป็นโฮสต์ระบบเต็มรูปแบบได้

## 1) เตรียม GitHub
1. สร้าง Repository ใหม่แบบ **Private** บน https://github.com/new
2. แตก ZIP นี้ แล้วเปิด Terminal ในโฟลเดอร์ที่มี `package.json`
3. ตรวจว่า `.env` และ `node_modules/` ไม่ถูกเพิ่มเข้า Git (มี `.gitignore` กันไว้แล้ว)
4. ใช้คำสั่ง:

```bash
git init
git add .
git status
git commit -m "Prepare restaurant booking v6.4 for hosting"
git branch -M main
git remote add origin https://github.com/ชื่อบัญชี/ชื่อ-repository.git
git push -u origin main
```

ตรวจ `git status` ก่อน commit ทุกครั้ง ต้องไม่มี `.env`, `data/booking.db`, `data/slips/` หรือ `node_modules/` ในรายการไฟล์ที่จะ commit

## 2) สร้างฐานข้อมูล MySQL บน Railway
1. สมัคร/เข้าสู่ระบบ https://railway.com แล้วสร้าง Project
2. กด **New → Database → MySQL** และรอให้ฐานข้อมูลพร้อม
3. เปิดหน้า MySQL → **Settings → Networking → TCP Proxy → Enable Public Networking**
4. คัดลอกค่าการเชื่อมต่อจาก Variables/Connect: Host, Port, User, Password และ Database
5. เก็บรหัสผ่านไว้เป็นความลับ ห้ามใส่ใน GitHub หรือส่งในแชต

Render กับ Railway เป็นคนละแพลตฟอร์ม จึงต้องใช้ค่า TCP Proxy (host/port ภายนอก) ไม่ใช่ private hostname ของ Railway

## 3) สร้าง Render Web Service
1. สมัคร/เข้าสู่ระบบ https://dashboard.render.com
2. เลือก **New → Blueprint** แล้วเชื่อม GitHub Repository ที่สร้างไว้
3. เลือก Repository และ Branch `main` จากนั้นให้ Render อ่าน `render.yaml`
4. Blueprint เตรียมค่า Build=`npm ci`, Start=`npm start`, Health Check=`/healthz`, Region Singapore และ Persistent Disk `/var/data` ไว้แล้ว
5. กรอก Environment Variables ที่ Render ขอ:

| Key | ค่า |
|---|---|
| `DB_HOST` | Railway TCP Proxy Host |
| `DB_PORT` | Railway TCP Proxy Port (อาจไม่ใช่ 3306) |
| `DB_USER` | Railway MySQL User |
| `DB_PASSWORD` | Railway MySQL Password |
| `DB_NAME` | Railway MySQL Database Name |
| `ADMIN_EMAIL` | อีเมลผู้ดูแลระบบที่ใช้งานจริง |
| `ADMIN_PASSWORD` | รหัสผ่านผู้ดูแลระบบใหม่ที่เดายาก (อย่างน้อย 12 ตัวอักษร) |
| `PROMPTPAY_ID` | PromptPay ของร้าน (ตรวจให้ถูกก่อนเปิดรับเงินจริง) |
| `APP_URL` | URL HTTPS ที่ Render สร้างให้ เช่น `https://ชื่อบริการ.onrender.com` |

ค่า `NODE_ENV`, `NODE_VERSION`, `DATA_DIR`, `PAYMENT_MODE`, `DB_AUTO_CREATE` และค่าอื่นที่ระบุใน Blueprint จะถูกตั้งให้อัตโนมัติ

6. กด Deploy แล้วตรวจ Deploy Logs ว่าเชื่อม MySQL สำเร็จ
7. เปิด `https://ชื่อบริการ.onrender.com/healthz` ต้องได้ JSON `{ "ok": true, ... }` แล้วเปิด URL หลักเพื่อทดสอบหน้าเว็บ

## 4) ย้ายข้อมูลเดิมจาก SQLite (ถ้าต้องการเก็บข้อมูลใน `data/booking.db`)
ไฟล์ `data/booking.db` ที่อยู่ใน ZIP เป็นข้อมูลส่วนตัว ห้าม push ขึ้น GitHub

1. ให้ Render/ Railway MySQL ถูกสร้างและเชื่อมต่อได้ก่อน
2. บนเครื่อง Windows เปิด PowerShell ในโฟลเดอร์โปรเจกต์และติดตั้งแพ็กเกจด้วย `npm ci`
3. สร้าง `.env` ในเครื่องจาก `.env.example` แล้วใส่ค่า Railway TCP Proxy และ `ADMIN_PASSWORD` ให้ตรงกับฐานข้อมูลออนไลน์ พร้อมกำหนด `DB_AUTO_CREATE=0`
4. สำรองฐานข้อมูลปลายทางก่อนทุกครั้ง จากนั้นรัน:

```bash
npm run migrate
```

5. ตรวจจำนวนผู้ใช้ ร้านอาหาร การจอง และรายการอาหารในฐานข้อมูลปลายทางก่อนเปิดให้ลูกค้าใช้จริง

**คำเตือน:** สคริปต์ migrate จะลบข้อมูลในตารางปลายทางก่อนนำเข้าข้อมูล SQLite หากมีข้อมูลใช้งานอยู่แล้ว ห้ามใช้ `--force` โดยไม่สำรองและตรวจสอบก่อน

## 5) ค่าความปลอดภัยก่อนเปิดให้ลูกค้า
- เปลี่ยนรหัสผ่านแอดมินทันที และอย่าใช้ `admin1234`
- ใช้บัญชี MySQL สำหรับแอปโดยเฉพาะ ไม่ใช้ root หากผู้ให้บริการมีตัวเลือก
- ตั้ง `APP_URL` เป็น HTTPS URL จริง เพื่อให้ลิงก์รีเซ็ตรหัสผ่านถูกต้อง
- ตั้ง SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) ก่อนเปิดใช้ลืมรหัสผ่านทางอีเมล
- `PAYMENT_MODE=slip` คือให้ลูกค้าแนบสลิปและให้พนักงานตรวจสอบ ไม่ใช่การตัดเงิน/ยืนยันเงินเข้าธนาคารอัตโนมัติ
- หากใช้ EasySlip ให้ตั้ง `EASYSLIP_API_KEY` และ `SLIP_RECEIVER_NAME` ใน Render Environment Variables เท่านั้น
- ทดสอบจองโต๊ะ สั่งอาหาร อัปโหลดสลิป อนุมัติ/ปฏิเสธ รับเงินสด สิทธิ์พนักงาน และอีเมลรีเซ็ตรหัสผ่านด้วยบัญชีทดสอบก่อน
- ตั้งค่าการสำรองข้อมูล MySQL ใน Railway และทดสอบกู้คืนข้อมูล

## 6) การอัปเดตเว็บไซต์
แก้โค้ดในเครื่อง → `git add .` → `git commit` → `git push` ไป Branch `main`; Render จะ deploy อัตโนมัติเมื่อ push สำเร็จ

## หมายเหตุสำคัญ
- Render Free ไม่มี Persistent Disk; Blueprint นี้ใช้ Starter เพื่อให้ไฟล์สลิปใน `/var/data` คงอยู่ข้าม deploy/restart
- Render Free Web Service อาจ sleep เมื่อไม่มี traffic; Starter เหมาะกับบริการที่ต้องพร้อมใช้งานมากกว่า
- การเปิดเว็บออนไลน์ยังไม่เท่ากับระบบพร้อมรับเงินจริง ต้องตรวจยอด/ผู้รับเงินและทดสอบ flow ชำระเงินจริงกับผู้ให้บริการก่อน
