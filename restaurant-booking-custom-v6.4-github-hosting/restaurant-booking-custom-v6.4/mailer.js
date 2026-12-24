'use strict';
// ส่งอีเมลผ่าน SMTP (ตั้งค่า SMTP_* ใน .env) — ถ้าไม่ได้ตั้งค่า จะพิมพ์ลิงก์ลง console แทน (เหมาะกับการทดสอบในเครื่อง)
const SMTP_HOST = process.env.SMTP_HOST || '';
const enabled = !!SMTP_HOST;
let transporter = null;

function getTransport() {
  if (transporter) return transporter;
  const nodemailer = require('nodemailer');
  const port = Number(process.env.SMTP_PORT || 587);
  transporter = nodemailer.createTransport({
    host: SMTP_HOST, port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === '1' : port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
  });
  return transporter;
}

async function sendMail({ to, subject, text, html }) {
  if (!enabled) { console.log(`[mail:console] to=${to} | ${subject}\n${text}`); return { delivered: false }; }
  await getTransport().sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@localhost', to, subject, text, html });
  return { delivered: true };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function resetEmail({ name, link, minutes }) {
  const text = `สวัสดีคุณ ${name}\n\nเราได้รับคำขอรีเซ็ตรหัสผ่านของบัญชีนี้ กดลิงก์ด้านล่างเพื่อตั้งรหัสผ่านใหม่ (ลิงก์ใช้ได้ครั้งเดียว ภายใน ${minutes} นาที)\n\n${link}\n\nหากคุณไม่ได้เป็นผู้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้งานได้ตามปกติ`;
  const html = `<div style="font-family:sans-serif;max-width:480px"><p>สวัสดีคุณ ${esc(name)}</p>
<p>เราได้รับคำขอรีเซ็ตรหัสผ่านของบัญชีนี้ กดปุ่มด้านล่างเพื่อตั้งรหัสผ่านใหม่ (ใช้ได้ครั้งเดียว ภายใน ${minutes} นาที)</p>
<p><a href="${esc(link)}" style="background:#1b2a5c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">ตั้งรหัสผ่านใหม่</a></p>
<p style="color:#666;font-size:13px">หรือคัดลอกลิงก์: ${esc(link)}<br>หากคุณไม่ได้เป็นผู้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้งานได้ตามปกติ</p></div>`;
  return { subject: 'รีเซ็ตรหัสผ่าน — จองโต๊ะร้านอาหาร', text, html };
}

module.exports = { enabled, sendMail, resetEmail };
