# คู่มือขึ้น GitHub + Render + Railway (v6.4)

## สิ่งที่อยู่ในชุดนี้
- Source code ของระบบ v6.4
- `render.yaml` สำหรับสร้าง Web Service บน Render
- `/healthz` สำหรับ health check
- `.gitignore` ป้องกันไฟล์ลับ ฐานข้อมูล และ node_modules

**ไม่ได้รวม** `.env`, `node_modules`, `data/booking.db` และไฟล์สลิป/ข้อมูลลูกค้า
ให้เก็บ RAR ต้นฉบับไว้เป็น backup ส่วนตัว ห้ามอัปโหลด `.env` หรือฐานข้อมูลขึ้น GitHub

## 1) อัปโหลดขึ้น GitHub
1. สร้าง Repository แบบ Private ชื่อ `restaurant-booking-v64`
2. แตก ZIP นี้
3. เข้าโฟลเดอร์ `restaurant-booking-v6.4-github-ready`
4. อัปโหลด “เนื้อหาข้างในโฟลเดอร์” ไปที่ Root ของ Repository (ต้องเห็น `package.json`, `server.js`, `render.yaml` ที่หน้าแรก)
5. ตรวจสอบว่าไม่มี `.env`, `data/`, `node_modules/` หรือไฟล์ `.db` ก่อน commit/push

หรือใช้ Git ใน Terminal จากโฟลเดอร์นี้:
```bash
git init
git add .
git status
git commit -m "Prepare restaurant booking v6.4 for hosting"
git branch -M main
git remote add origin https://github.com/USERNAME/restaurant-booking-v64.git
git push -u origin main
```
แทน `USERNAME` ด้วยชื่อบัญชี GitHub ของคุณ

## 2) สร้างฐานข้อมูล MySQL บน Railway
1. สมัคร/เข้าสู่ระบบ https://railway.com/
2. สร้าง Project แล้วเพิ่ม MySQL service
3. เปิดหน้า MySQL > Variables/Connect และคัดลอกค่าการเชื่อมต่อ TCP Proxy ที่ Railway แสดงให้ (host, port, username, password, database)
4. ห้ามโพสต์ค่าพวกนี้ในแชตหรือ GitHub

## 3) สร้าง Web Service บน Render
1. สมัคร/เข้าสู่ระบบ https://dashboard.render.com/
2. เชื่อมบัญชี GitHub และอนุญาต Repository `restaurant-booking-v64`
3. เลือก New > Blueprint แล้วเลือก Repository
4. Render จะอ่าน `render.yaml` และสร้าง Web Service
5. กรอกค่าที่ Render ขอ: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `PROMPTPAY_ID`, `APP_URL`
   - DB_* ใช้ค่าจาก Railway TCP Proxy (ไม่ใช่ private hostname หาก Render อยู่นอก Railway)
   - `APP_URL` ใส่ URL https ของ Render หลังสร้างบริการแล้ว เช่น `https://ชื่อบริการ.onrender.com`
   - `ADMIN_PASSWORD` ถูกสร้างแบบสุ่มโดย Render ใน Environment; จดเก็บใน password manager และเปลี่ยนได้
6. `DB_AUTO_CREATE=0` ตั้งไว้แล้ว เพราะบัญชีฐานข้อมูลแอปอาจไม่มีสิทธิ์ CREATE DATABASE; ต้องเลือก database ที่ Railway สร้างไว้แล้ว
7. กด Deploy และรอ Health Check ผ่าน

## 4) ตั้งค่าก่อนเปิดให้ลูกค้า
- ตรวจสอบ `PAYMENT_MODE=slip` และ `PROMPTPAY_ID` เป็น PromptPay ของร้านจริง
- ตั้ง SMTP variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) เพื่อให้ลิงก์รีเซ็ตรหัสผ่านส่งอีเมลได้
- ถ้าจะใช้ตรวจสลิปอัตโนมัติ ให้ตั้ง `EASYSLIP_API_KEY` และ `SLIP_RECEIVER_NAME` ตามผู้ให้บริการจริง
- อย่าเปิด `PAYMENT_MODE=live` จนกว่าจะเชื่อม Payment Gateway และตรวจสอบ webhook signature ครบถ้วน

## 5) ย้ายข้อมูลเดิมจาก SQLite (ถ้าต้องการ)
ไฟล์ `data/booking.db` ถูกตัดออกจาก GitHub ZIP เพื่อความปลอดภัยและขนาดไฟล์ ให้เก็บจาก RAR ต้นฉบับไว้ในเครื่องส่วนตัว
การย้ายต้องทำจากเครื่องที่มีไฟล์ SQLite โดยตั้ง `.env` ชั่วคราวให้ชี้ไปยัง Railway MySQL (ใช้ค่า DB_* ของ Railway และ `DB_AUTO_CREATE=0`) แล้วรัน:
```bash
npm ci
npm run migrate -- "C:/path/to/booking.db"
```
**คำเตือน:** สคริปต์ migration ในโปรเจกต์มีการล้างข้อมูลในตารางปลายทางก่อนนำเข้าเมื่อฐานข้อมูลมีข้อมูลเดิม และอาจต้องตรวจสอบความเข้ากันได้ของ schema/ข้อมูลก่อนใช้งานจริง อย่ารันกับฐานข้อมูลที่มีข้อมูลลูกค้าอยู่แล้วโดยไม่มี backup และการทดสอบบนฐานข้อมูลว่างก่อน
หลังย้ายเสร็จให้ลบ `.env` ชั่วคราวอย่างปลอดภัย

## 6) ตรวจสอบ
- เปิด `https://ชื่อบริการ.onrender.com/healthz` ต้องตอบ JSON `{"status":"ok"}`
- เปิดหน้าเว็บหลัก
- ทดสอบสมัครสมาชิก, เข้าสู่ระบบ, จองโต๊ะ, แนบสลิป, อนุมัติสลิป, สั่งอาหาร, รับออเดอร์ในครัว และสิทธิ์แอดมิน/พนักงาน
- ทำธุรกรรมทดสอบก่อนรับลูกค้าจริง

## ข้อจำกัดที่ต้องทราบ
- Render Disk เก็บไฟล์สลิปถาวรได้ แต่ไฟล์ฐานข้อมูลหลักของแอปอยู่ใน MySQL บน Railway
- การเพิ่ม Render Disk ต้องใช้แผนที่รองรับ disk (ในไฟล์นี้กำหนด Starter)
- ยังไม่ได้ Deploy หรือเชื่อมบัญชี GitHub/Railway/Render ให้คุณ เพราะต้องให้เจ้าของบัญชีกดอนุญาตและกรอก secret เอง
