'use strict';
// ย้ายข้อมูลเดิมจาก SQLite (data/booking.db) เข้า MySQL ของ XAMPP
// วิธีใช้: เปิด MySQL ใน XAMPP → npm run migrate   (ถ้าไฟล์อยู่ที่อื่น: node migrate-sqlite-to-mysql.js path\to\booking.db)
// ใส่ --force เพื่อย้ายทับเมื่อ MySQL มีข้อมูลผู้ใช้แล้ว (ข้อมูลเดิมใน MySQL จะถูกลบ)
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const args = process.argv.slice(2);
const force = args.includes('--force');
const src = args.find((a) => !a.startsWith('--')) || path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), process.env.DB_FILE || 'booking.db');
if (!fs.existsSync(src)) { console.error('ไม่พบไฟล์ SQLite: ' + src); process.exit(1); }

process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'unused-migration-seed';
const my = require('./db'); // สร้างตารางทั้งหมดใน MySQL (และข้อมูลตัวอย่างถ้าฐานข้อมูลว่าง)
const lite = new DatabaseSync(src, { readOnly: true });

// ลำดับตาราง: ตารางแม่ก่อนตารางลูก
const TABLES = ['users', 'sessions', 'restaurants', 'menu_items', 'promotions', 'dining_tables', 'bookings', 'payments',
  'booking_cash_receipts', 'food_orders', 'food_order_items', 'food_payments', 'staff_members', 'notifications', 'audit_logs',
  'ingredients', 'menu_recipes', 'stock_movements', 'restaurant_expenses'];
const SKIP_COLS = { bookings: ['slot_key'] };

// ฐานข้อมูลใหม่จะมีแอดมินตั้งต้น 1 คนที่ระบบสร้างให้เอง ถือว่าว่าง; ถ้ามีผู้ใช้/การจองจริงแล้วต้องใส่ --force
const existing = my.prepare('SELECT COUNT(*) c FROM users').get().c + my.prepare('SELECT COUNT(*) c FROM bookings').get().c;
if (existing > 1 && !force) {
  console.error('MySQL มีข้อมูลใช้งานอยู่แล้ว — ถ้าต้องการย้ายทับ (ข้อมูลใน MySQL จะถูกลบ) ให้รัน: npm run migrate -- --force');
  process.exit(1);
}

my.exec('SET FOREIGN_KEY_CHECKS=0');
for (const t of [...TABLES].reverse()) my.exec(`DELETE FROM \`${t}\``);

const liteTables = new Set(lite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name));
let total = 0;
for (const t of TABLES) {
  if (!liteTables.has(t)) { console.log(`- ${t}: (ไม่มีในไฟล์เดิม ข้าม)`); continue; }
  const srcCols = lite.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
  const dstCols = new Set(my.prepare('SELECT COLUMN_NAME c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?').all(t).map((r) => r.c));
  const cols = srcCols.filter((c) => dstCols.has(c) && !(SKIP_COLS[t] || []).includes(c));
  const rows = lite.prepare(`SELECT ${cols.map((c) => `"${c}"`).join(',')} FROM ${t}`).all();
  if (rows.length) {
    const ins = my.prepare(`INSERT INTO \`${t}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
    for (const r of rows) ins.run(...cols.map((c) => (typeof r[c] === 'bigint' ? Number(r[c]) : r[c])));
  }
  console.log(`✓ ${t}: ${rows.length} แถว`);
  total += rows.length;
}
my.exec('SET FOREIGN_KEY_CHECKS=1');
console.log(`\nย้ายข้อมูลเสร็จ รวม ${total} แถว — เริ่มระบบด้วย npm start ได้เลย (ไฟล์ SQLite เดิมไม่ถูกแก้ไข เก็บไว้เป็นข้อมูลสำรอง)`);
process.exit(0);
