'use strict';
// ฐานข้อมูล: MySQL / MariaDB ของ XAMPP (ค่าเริ่มต้น: 127.0.0.1:3306 ผู้ใช้ root รหัสผ่านว่าง)
// ตั้งค่าได้ในไฟล์ .env → DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
const { SyncMySQL } = require('./mysql-sync');
const L = require('./lib');

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'restaurant_booking',
  createDatabase: process.env.DB_AUTO_CREATE !== '0',
};

let db;
try { db = new SyncMySQL(dbConfig); }
catch (e) {
  console.error(`\n[ฐานข้อมูล] เชื่อมต่อ MySQL ไม่ได้ (${dbConfig.host}:${dbConfig.port} user=${dbConfig.user})\n  → ${e.message}\n  → เปิด XAMPP Control Panel แล้วกด Start ที่ MySQL ก่อน และตรวจค่า DB_* ในไฟล์ .env\n`);
  process.exit(1);
}

// เวลาแบบ ISO-8601 UTC (เช่น 2026-01-31T03:04:05.123Z) ให้เหมือนข้อมูลเดิมที่เก็บเป็นข้อความ
const TS = "VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z'))";
const ENG = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
const PK = 'INT NOT NULL AUTO_INCREMENT PRIMARY KEY';
const SLIP_COLS = `
  slip_file VARCHAR(80) NOT NULL DEFAULT '',
  slip_hash VARCHAR(64) NOT NULL DEFAULT '',
  slip_status VARCHAR(12) NOT NULL DEFAULT 'none',
  slip_uploaded_at VARCHAR(30) NULL,
  slip_reviewed_by INT NULL,
  slip_reviewed_at VARCHAR(30) NULL,
  slip_reject_reason VARCHAR(300) NOT NULL DEFAULT '',`;

const DDL = [
`CREATE TABLE IF NOT EXISTS users (
  id ${PK},
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(300) NOT NULL,
  role VARCHAR(10) NOT NULL DEFAULT 'customer',
  created_at ${TS},
  note VARCHAR(1000) NOT NULL DEFAULT '',
  blocked TINYINT NOT NULL DEFAULT 0,
  updated_at VARCHAR(30) NULL,
  CONSTRAINT ck_users_role CHECK (role IN ('customer','admin'))
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS sessions (
  token_hash VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id INT NOT NULL,
  expires_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS password_resets (
  token_hash VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id INT NOT NULL,
  expires_at VARCHAR(30) NOT NULL,
  created_at ${TS},
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS restaurants (
  id ${PK},
  name VARCHAR(120) NOT NULL,
  description VARCHAR(1000) NOT NULL DEFAULT '',
  address VARCHAR(300) NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  open_time VARCHAR(5) NOT NULL DEFAULT '10:00',
  close_time VARCHAR(5) NOT NULL DEFAULT '22:00',
  slot_minutes INT NOT NULL DEFAULT 120,
  emoji VARCHAR(16) NOT NULL DEFAULT '🍽️',
  image_url VARCHAR(500) NOT NULL DEFAULT '',
  promptpay_id VARCHAR(20) NOT NULL DEFAULT '',
  refund_full_hours INT NOT NULL DEFAULT 24,
  refund_half_hours INT NOT NULL DEFAULT 6,
  active TINYINT NOT NULL DEFAULT 1
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS menu_items (
  id ${PK},
  restaurant_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  price DOUBLE NOT NULL DEFAULT 0,
  description VARCHAR(500) NOT NULL DEFAULT '',
  emoji VARCHAR(16) NOT NULL DEFAULT '🍲',
  image_url VARCHAR(500) NOT NULL DEFAULT '',
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS promotions (
  id ${PK},
  restaurant_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  valid_until VARCHAR(10) NOT NULL DEFAULT '',
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS dining_tables (
  id ${PK},
  restaurant_id INT NOT NULL,
  label VARCHAR(20) NOT NULL,
  type VARCHAR(10) NOT NULL DEFAULT 'normal',
  seats INT NOT NULL,
  price DOUBLE NOT NULL DEFAULT 0,
  service_fee DOUBLE NOT NULL DEFAULT 0,
  x DOUBLE NOT NULL DEFAULT 20, y DOUBLE NOT NULL DEFAULT 20,
  w DOUBLE NOT NULL DEFAULT 70, h DOUBLE NOT NULL DEFAULT 70,
  shape VARCHAR(10) NOT NULL DEFAULT 'rect',
  image_url VARCHAR(500) NOT NULL DEFAULT '',
  description VARCHAR(500) NOT NULL DEFAULT '',
  perks VARCHAR(2000) NOT NULL DEFAULT '[]',
  status VARCHAR(12) NOT NULL DEFAULT 'active',
  UNIQUE KEY ux_table_label (restaurant_id, label),
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
  CONSTRAINT ck_table_type CHECK (type IN ('normal','vip')),
  CONSTRAINT ck_table_seats CHECK (seats > 0),
  CONSTRAINT ck_table_shape CHECK (shape IN ('rect','round')),
  CONSTRAINT ck_table_status CHECK (status IN ('active','maintenance','inactive'))
) ${ENG}`,
// slot_key: แทน partial unique index ของ SQLite — กันจองซ้ำ (โต๊ะ+วัน+เวลาเริ่ม) เฉพาะรายการที่ยังใช้งานอยู่
`CREATE TABLE IF NOT EXISTS bookings (
  id ${PK},
  code VARCHAR(30) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  restaurant_id INT NOT NULL,
  table_id INT NOT NULL,
  table_type VARCHAR(10) NOT NULL,
  party_size INT NOT NULL,
  date VARCHAR(10) NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  status VARCHAR(20) NOT NULL,
  amount DOUBLE NOT NULL,
  expires_at VARCHAR(30) NULL,
  created_at ${TS},
  cancelled_at VARCHAR(30) NULL,
  cancel_reason VARCHAR(300) NULL,
  slot_key VARCHAR(60) GENERATED ALWAYS AS (IF(status IN ('pending_payment','confirmed'), CONCAT(table_id,'|',date,'|',start_time), NULL)) STORED,
  UNIQUE KEY ux_booking_active_slot (slot_key),
  KEY ix_booking_lookup (table_id, date, status),
  KEY ix_booking_user (user_id, id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
  FOREIGN KEY (table_id) REFERENCES dining_tables(id),
  CONSTRAINT ck_booking_status CHECK (status IN ('pending_payment','confirmed','expired','cancelled'))
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS payments (
  id ${PK},
  booking_id INT NOT NULL,
  method VARCHAR(20) NOT NULL,
  bank VARCHAR(60) NOT NULL DEFAULT '',
  amount DOUBLE NOT NULL,
  reference VARCHAR(40) NOT NULL UNIQUE,
  status VARCHAR(12) NOT NULL DEFAULT 'pending',
  gateway_txn VARCHAR(100) NOT NULL DEFAULT '',
  paid_at VARCHAR(30) NULL,
  receipt_no VARCHAR(40) NULL,
  refund_amount DOUBLE NOT NULL DEFAULT 0,
  refund_status VARCHAR(12) NOT NULL DEFAULT 'none',
  refunded_at VARCHAR(30) NULL,
  created_at ${TS},${SLIP_COLS}
  KEY ix_payment_booking (booking_id),
  KEY ix_payment_slip_hash (slip_hash),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT ck_payment_method CHECK (method IN ('promptpay','mobile_banking')),
  CONSTRAINT ck_payment_status CHECK (status IN ('pending','paid','failed','expired','cancelled')),
  CONSTRAINT ck_payment_refund CHECK (refund_status IN ('none','pending','refunded')),
  CONSTRAINT ck_payment_slip CHECK (slip_status IN ('none','submitted','approved','rejected'))
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS food_orders (
  id ${PK},
  booking_id INT NOT NULL,
  restaurant_id INT NOT NULL,
  created_by INT NULL,
  source VARCHAR(10) NOT NULL DEFAULT 'customer',
  status VARCHAR(12) NOT NULL DEFAULT 'submitted',
  note VARCHAR(500) NOT NULL DEFAULT '',
  created_at ${TS},
  updated_at ${TS},
  KEY ix_food_orders_booking (booking_id, id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT ck_food_order_source CHECK (source IN ('customer','staff')),
  CONSTRAINT ck_food_order_status CHECK (status IN ('draft','submitted','preparing','served','cancelled'))
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS food_order_items (
  id ${PK},
  order_id INT NOT NULL,
  menu_item_id INT NOT NULL,
  item_name VARCHAR(120) NOT NULL,
  unit_price DOUBLE NOT NULL,
  quantity INT NOT NULL,
  note VARCHAR(200) NOT NULL DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES food_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (menu_item_id) REFERENCES menu_items(id),
  CONSTRAINT ck_food_item_qty CHECK (quantity > 0)
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS booking_cash_receipts (
  id ${PK},
  booking_id INT NOT NULL UNIQUE,
  amount DOUBLE NOT NULL,
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  received_by INT NULL,
  refund_amount DOUBLE NOT NULL DEFAULT 0,
  refund_status VARCHAR(12) NOT NULL DEFAULT 'none',
  refunded_at VARCHAR(30) NULL,
  paid_at ${TS},
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (received_by) REFERENCES users(id),
  CONSTRAINT ck_cash_amount CHECK (amount > 0),
  CONSTRAINT ck_cash_refund CHECK (refund_status IN ('none','pending','refunded'))
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS staff_members (
  user_id INT NOT NULL PRIMARY KEY,
  permissions VARCHAR(500) NOT NULL DEFAULT '["orders","kitchen","booking_cash","food_cash"]',
  active TINYINT NOT NULL DEFAULT 1,
  created_at ${TS},
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT ck_staff_active CHECK (active IN (0,1))
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS food_payments (
  id ${PK},
  booking_id INT NOT NULL,
  amount DOUBLE NOT NULL,
  method VARCHAR(20) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'pending',
  reference VARCHAR(40) NOT NULL UNIQUE,
  receipt_no VARCHAR(40) NULL,
  paid_at VARCHAR(30) NULL,
  created_at ${TS},${SLIP_COLS}
  KEY ix_food_payments_booking (booking_id, id),
  KEY ix_food_payment_slip_hash (slip_hash),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT ck_fp_method CHECK (method IN ('promptpay','cash','mobile_banking')),
  CONSTRAINT ck_fp_status CHECK (status IN ('pending','paid','failed')),
  CONSTRAINT ck_fp_slip CHECK (slip_status IN ('none','submitted','approved','rejected'))
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS notifications (
  id ${PK},
  user_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  body VARCHAR(1000) NOT NULL DEFAULT '',
  is_read TINYINT NOT NULL DEFAULT 0,
  created_at ${TS},
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS audit_logs (
  id ${PK},
  admin_id INT NULL,
  admin_name VARCHAR(120) NOT NULL DEFAULT '',
  action VARCHAR(80) NOT NULL,
  target_user_id INT NULL,
  target_name VARCHAR(120) NOT NULL DEFAULT '',
  detail VARCHAR(1000) NOT NULL DEFAULT '',
  created_at ${TS},
  KEY ix_audit_target (target_user_id, id),
  FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS ingredients (
  id ${PK},
  restaurant_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  unit VARCHAR(30) NOT NULL DEFAULT 'หน่วย',
  stock DOUBLE NOT NULL DEFAULT 0,
  min_stock DOUBLE NOT NULL DEFAULT 0,
  cost_per_unit DOUBLE NOT NULL DEFAULT 0,
  updated_at ${TS},
  UNIQUE KEY ux_ingredient_name (restaurant_id, name),
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
  CONSTRAINT ck_ing_stock CHECK (stock >= 0), CONSTRAINT ck_ing_min CHECK (min_stock >= 0), CONSTRAINT ck_ing_cost CHECK (cost_per_unit >= 0)
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS menu_recipes (
  id ${PK},
  menu_item_id INT NOT NULL,
  ingredient_id INT NOT NULL,
  quantity DOUBLE NOT NULL,
  UNIQUE KEY ux_recipe (menu_item_id, ingredient_id),
  FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE,
  CONSTRAINT ck_recipe_qty CHECK (quantity > 0)
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS stock_movements (
  id ${PK},
  ingredient_id INT NOT NULL,
  user_id INT NULL,
  movement VARCHAR(10) NOT NULL,
  quantity DOUBLE NOT NULL,
  note VARCHAR(300) NOT NULL DEFAULT '',
  created_at ${TS},
  KEY ix_stock_movements_ingredient (ingredient_id, id),
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_move_type CHECK (movement IN ('in','out','adjust')),
  CONSTRAINT ck_move_qty CHECK (quantity > 0)
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS restaurant_expenses (
  id ${PK},
  restaurant_id INT NOT NULL,
  category VARCHAR(80) NOT NULL,
  description VARCHAR(300) NOT NULL DEFAULT '',
  amount DOUBLE NOT NULL,
  expense_date VARCHAR(10) NOT NULL,
  created_by INT NULL,
  created_at ${TS},
  KEY ix_expenses_restaurant_date (restaurant_id, expense_date),
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT ck_expense_amount CHECK (amount > 0)
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS slip_verifications (
  trans_ref VARCHAR(100) NOT NULL PRIMARY KEY,
  kind VARCHAR(10) NOT NULL,
  payment_id INT NOT NULL,
  created_at ${TS}
) ${ENG}`,
`CREATE TABLE IF NOT EXISTS schema_migrations (version INT NOT NULL PRIMARY KEY, applied_at ${TS}) ${ENG}`,
];
for (const stmt of DDL) db.exec(stmt);

// ---------- ข้อมูลตั้งต้น ----------
function seed() {
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
    if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
      throw new Error('Production ต้องกำหนด ADMIN_PASSWORD ที่คาดเดายากก่อนสร้างบัญชีผู้ดูแลระบบ');
    }
    const pw = process.env.ADMIN_PASSWORD || 'admin1234';
    db.prepare("INSERT INTO users (name,phone,email,password_hash,role) VALUES (?,?,?,?,'admin')")
      .run('ผู้ดูแลระบบ', '0800000000', process.env.ADMIN_EMAIL || 'admin@example.com', L.hashPassword(pw));
    if (!process.env.ADMIN_PASSWORD) console.warn('[seed] สร้างแอดมิน admin@example.com / admin1234 — กรุณาเปลี่ยนรหัสผ่านก่อนใช้งานจริง (ตั้ง ADMIN_PASSWORD)');
  }
  if (db.prepare('SELECT COUNT(*) c FROM restaurants').get().c > 0) return;

  const insR = db.prepare(`INSERT INTO restaurants
    (name,description,address,phone,open_time,close_time,slot_minutes,emoji,promptpay_id,refund_full_hours,refund_half_hours)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const insT = db.prepare(`INSERT INTO dining_tables
    (restaurant_id,label,type,seats,price,service_fee,x,y,w,h,shape,description,perks) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insM = db.prepare('INSERT INTO menu_items (restaurant_id,name,price,description,emoji) VALUES (?,?,?,?,?)');
  const insP = db.prepare('INSERT INTO promotions (restaurant_id,title,description,valid_until) VALUES (?,?,?,?)');
  const pp = process.env.PROMPTPAY_ID || '0812345678';

  const r1 = Number(insR.run('ครัวบ้านสวน', 'อาหารไทยรสจัดจ้านในบรรยากาศสวนร่มรื่น เหมาะกับครอบครัวและงานเลี้ยงสังสรรค์',
    '123 ถ.มิตรภาพ ต.ในเมือง อ.เมือง จ.ขอนแก่น', '043-000-111', '10:00', '22:00', 120, '🌿', pp, 24, 6).lastInsertRowid);
  const r2 = Number(insR.run('Sakura Dining', 'ร้านอาหารญี่ปุ่นสไตล์โอมากาเสะ ซูชิและเทปันยากิสดใหม่ทุกวัน',
    '45 ถ.กลางเมือง ต.ในเมือง อ.เมือง จ.ขอนแก่น', '043-000-222', '11:00', '23:00', 120, '🍣', pp, 24, 6).lastInsertRowid);

  const normal = (rid, seatsList, prefix) => seatsList.forEach((s, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const shape = s <= 2 ? 'round' : 'rect';
    const w = shape === 'round' ? 64 : 60 + s * 8, h = shape === 'round' ? 64 : 64;
    insT.run(rid, `${prefix}${i + 1}`, 'normal', s, s <= 2 ? 100 : s <= 4 ? 150 : 250, 0,
      30 + col * 150, 40 + row * 140, w, h, shape, `โต๊ะสำหรับ ${s} ที่นั่ง`, '[]');
  });
  normal(r1, [2, 2, 4, 4, 4, 6, 6, 8], 'A');
  normal(r2, [2, 2, 2, 4, 4, 6], 'B');

  const vip = (rid, list, prefix) => list.forEach(([s, price, fee, name, perks], i) => {
    insT.run(rid, `${prefix}${i + 1}`, 'vip', s, price, fee, 30 + i * 200, 90, 170, 160, 'rect', name, JSON.stringify(perks));
  });
  const perks = ['ห้องส่วนตัว', 'โซฟาหนังนุ่ม', 'พนักงานบริการส่วนตัว', 'เครื่องดื่มต้อนรับ'];
  vip(r1, [[6, 800, 80, 'ห้อง VIP สวนไผ่ (6 ที่นั่ง)', perks], [10, 1500, 150, 'ห้อง VIP ศาลาไทย (10 ที่นั่ง)', perks],
    [16, 2500, 250, 'ห้อง VIP ริมน้ำ (16 ที่นั่ง) พร้อมคาราโอเกะ', [...perks, 'ระบบเสียงคาราโอเกะ']]], 'V');
  vip(r2, [[4, 1000, 100, 'ห้อง VIP เทปันยากิ (4 ที่นั่ง)', perks], [8, 2000, 200, 'ห้อง VIP ทาทามิ (8 ที่นั่ง)', [...perks, 'เชฟส่วนตัวหน้าโต๊ะ']]], 'V');

  [['ต้มยำกุ้งน้ำข้น', 220, 'กุ้งแม่น้ำตัวโต น้ำซุปเข้มข้น', '🍤'], ['ลาบหมูทอด', 120, 'ลาบสูตรอีสาน หอมข้าวคั่ว', '🥗'],
    ['ปลากะพงทอดน้ำปลา', 380, 'ปลากะพงสดทอดกรอบ', '🐟'], ['ส้มตำปูปลาร้า', 80, 'เผ็ดจัดจ้าน', '🥭']]
    .forEach(([n, p, d, e]) => insM.run(r1, n, p, d, e));
  [['ซูชิเซ็ตพรีเมียม', 590, 'ปลาสดนำเข้า 12 คำ', '🍣'], ['เทปันยากิเนื้อวากิว', 890, 'ย่างสดหน้าโต๊ะ', '🥩'],
    ['ราเมนทงคตสึ', 220, 'น้ำซุปกระดูกหมูเคี่ยว 12 ชม.', '🍜']].forEach(([n, p, d, e]) => insM.run(r2, n, p, d, e));

  const until = L.addDays(L.bangkokToday(), 60);
  insP.run(r1, 'มาครบ 6 คน ฟรีน้ำเปล่าทั้งโต๊ะ', 'สำหรับการจองโต๊ะตั้งแต่ 6 ที่นั่งขึ้นไป', until);
  insP.run(r1, 'วันธรรมดาลด 10% ค่าอาหาร', 'จันทร์–พฤหัสบดี แสดงหมายเลขการจองที่ร้าน', until);
  insP.run(r2, 'เซ็ตซูชิคู่รัก ลด 15%', 'ทุกวันพุธ เมื่อจองโต๊ะ 2 ที่นั่ง', until);
}
seed();


db.exec('INSERT IGNORE INTO schema_migrations(version) VALUES (7)');

module.exports = db;
