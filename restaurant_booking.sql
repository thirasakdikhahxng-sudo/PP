-- Restaurant Booking v6.2 — schema + ข้อมูลเดิมจาก booking.db
-- นำเข้าผ่าน phpMyAdmin > Import (ไม่ต้องสร้างฐานข้อมูลก่อน)
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;
CREATE DATABASE IF NOT EXISTS `restaurant_booking` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `restaurant_booking`;

CREATE TABLE IF NOT EXISTS users (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(300) NOT NULL,
  role VARCHAR(10) NOT NULL DEFAULT 'customer',
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  note VARCHAR(1000) NOT NULL DEFAULT '',
  blocked TINYINT NOT NULL DEFAULT 0,
  updated_at VARCHAR(30) NULL,
  CONSTRAINT ck_users_role CHECK (role IN ('customer','admin'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id INT NOT NULL,
  expires_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS restaurants (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS menu_items (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  restaurant_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  price DOUBLE NOT NULL DEFAULT 0,
  description VARCHAR(500) NOT NULL DEFAULT '',
  emoji VARCHAR(16) NOT NULL DEFAULT '🍲',
  image_url VARCHAR(500) NOT NULL DEFAULT '',
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promotions (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  restaurant_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  valid_until VARCHAR(10) NOT NULL DEFAULT '',
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dining_tables (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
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
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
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
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  slip_file VARCHAR(80) NOT NULL DEFAULT '',
  slip_hash VARCHAR(64) NOT NULL DEFAULT '',
  slip_status VARCHAR(12) NOT NULL DEFAULT 'none',
  slip_uploaded_at VARCHAR(30) NULL,
  slip_reviewed_by INT NULL,
  slip_reviewed_at VARCHAR(30) NULL,
  slip_reject_reason VARCHAR(300) NOT NULL DEFAULT '',
  KEY ix_payment_booking (booking_id),
  KEY ix_payment_slip_hash (slip_hash),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT ck_payment_method CHECK (method IN ('promptpay','mobile_banking')),
  CONSTRAINT ck_payment_status CHECK (status IN ('pending','paid','failed','expired','cancelled')),
  CONSTRAINT ck_payment_refund CHECK (refund_status IN ('none','pending','refunded')),
  CONSTRAINT ck_payment_slip CHECK (slip_status IN ('none','submitted','approved','rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_orders (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  restaurant_id INT NOT NULL,
  created_by INT NULL,
  source VARCHAR(10) NOT NULL DEFAULT 'customer',
  status VARCHAR(12) NOT NULL DEFAULT 'submitted',
  note VARCHAR(500) NOT NULL DEFAULT '',
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  updated_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  KEY ix_food_orders_booking (booking_id, id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT ck_food_order_source CHECK (source IN ('customer','staff')),
  CONSTRAINT ck_food_order_status CHECK (status IN ('draft','submitted','preparing','served','cancelled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_order_items (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  menu_item_id INT NOT NULL,
  item_name VARCHAR(120) NOT NULL,
  unit_price DOUBLE NOT NULL,
  quantity INT NOT NULL,
  note VARCHAR(200) NOT NULL DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES food_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (menu_item_id) REFERENCES menu_items(id),
  CONSTRAINT ck_food_item_qty CHECK (quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_cash_receipts (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL UNIQUE,
  amount DOUBLE NOT NULL,
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  received_by INT NULL,
  refund_amount DOUBLE NOT NULL DEFAULT 0,
  refund_status VARCHAR(12) NOT NULL DEFAULT 'none',
  refunded_at VARCHAR(30) NULL,
  paid_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (received_by) REFERENCES users(id),
  CONSTRAINT ck_cash_amount CHECK (amount > 0),
  CONSTRAINT ck_cash_refund CHECK (refund_status IN ('none','pending','refunded'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff_members (
  user_id INT NOT NULL PRIMARY KEY,
  permissions VARCHAR(500) NOT NULL DEFAULT '["orders","kitchen","booking_cash","food_cash"]',
  active TINYINT NOT NULL DEFAULT 1,
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT ck_staff_active CHECK (active IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_payments (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  amount DOUBLE NOT NULL,
  method VARCHAR(20) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'pending',
  reference VARCHAR(40) NOT NULL UNIQUE,
  receipt_no VARCHAR(40) NULL,
  paid_at VARCHAR(30) NULL,
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  slip_file VARCHAR(80) NOT NULL DEFAULT '',
  slip_hash VARCHAR(64) NOT NULL DEFAULT '',
  slip_status VARCHAR(12) NOT NULL DEFAULT 'none',
  slip_uploaded_at VARCHAR(30) NULL,
  slip_reviewed_by INT NULL,
  slip_reviewed_at VARCHAR(30) NULL,
  slip_reject_reason VARCHAR(300) NOT NULL DEFAULT '',
  KEY ix_food_payments_booking (booking_id, id),
  KEY ix_food_payment_slip_hash (slip_hash),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT ck_fp_method CHECK (method IN ('promptpay','cash','mobile_banking')),
  CONSTRAINT ck_fp_status CHECK (status IN ('pending','paid','failed')),
  CONSTRAINT ck_fp_slip CHECK (slip_status IN ('none','submitted','approved','rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  body VARCHAR(1000) NOT NULL DEFAULT '',
  is_read TINYINT NOT NULL DEFAULT 0,
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  admin_id INT NULL,
  admin_name VARCHAR(120) NOT NULL DEFAULT '',
  action VARCHAR(80) NOT NULL,
  target_user_id INT NULL,
  target_name VARCHAR(120) NOT NULL DEFAULT '',
  detail VARCHAR(1000) NOT NULL DEFAULT '',
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  KEY ix_audit_target (target_user_id, id),
  FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ingredients (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  restaurant_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  unit VARCHAR(30) NOT NULL DEFAULT 'หน่วย',
  stock DOUBLE NOT NULL DEFAULT 0,
  min_stock DOUBLE NOT NULL DEFAULT 0,
  cost_per_unit DOUBLE NOT NULL DEFAULT 0,
  updated_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  UNIQUE KEY ux_ingredient_name (restaurant_id, name),
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
  CONSTRAINT ck_ing_stock CHECK (stock >= 0), CONSTRAINT ck_ing_min CHECK (min_stock >= 0), CONSTRAINT ck_ing_cost CHECK (cost_per_unit >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS menu_recipes (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  menu_item_id INT NOT NULL,
  ingredient_id INT NOT NULL,
  quantity DOUBLE NOT NULL,
  UNIQUE KEY ux_recipe (menu_item_id, ingredient_id),
  FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE,
  CONSTRAINT ck_recipe_qty CHECK (quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_movements (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ingredient_id INT NOT NULL,
  user_id INT NULL,
  movement VARCHAR(10) NOT NULL,
  quantity DOUBLE NOT NULL,
  note VARCHAR(300) NOT NULL DEFAULT '',
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  KEY ix_stock_movements_ingredient (ingredient_id, id),
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_move_type CHECK (movement IN ('in','out','adjust')),
  CONSTRAINT ck_move_qty CHECK (quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS restaurant_expenses (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  restaurant_id INT NOT NULL,
  category VARCHAR(80) NOT NULL,
  description VARCHAR(300) NOT NULL DEFAULT '',
  amount DOUBLE NOT NULL,
  expense_date VARCHAR(10) NOT NULL,
  created_by INT NULL,
  created_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z')),
  KEY ix_expenses_restaurant_date (restaurant_id, expense_date),
  FOREIGN KEY (restaurant_id) REFERENCES restaurants(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT ck_expense_amount CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schema_migrations (version INT NOT NULL PRIMARY KEY, applied_at VARCHAR(30) NOT NULL DEFAULT (CONCAT(DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%dT%H:%i:%s.'),LPAD(FLOOR(MICROSECOND(UTC_TIMESTAMP(3))/1000),3,'0'),'Z'))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `users` (`id`,`name`,`phone`,`email`,`password_hash`,`role`,`created_at`,`note`,`blocked`,`updated_at`) VALUES
(1,'ผู้ดูแลระบบ','0800000000','admin@example.com','53c9cb2bb48fadffbad5813b4b86847d:29523e00f2d084b36bba0c670025357a42530c2dc42a47bd8326b2b8b010d57d5847ad4b5c220998c71917280c5af847ab8959930e711653fb25c076be00cd7c','admin','2026-11-12T08:25:16.874Z','',0,NULL),
(2,'Phat 04','0165879546','solex4295@gmail.com','779eccca822588ec7f0e508c22d12781:0b9236f959998710ddfa2c90d986a562097e5aac6f41d34ef96f2ad22afe7967b3d02b80ca7188cc37e081c6a8c75e3f8f02c3f1d258bca779b0f3cc1f34da8c','customer','2026-11-12T08:25:54.692Z','',0,NULL);

INSERT INTO `sessions` (`token_hash`,`user_id`,`expires_at`) VALUES
('54276887379282422ec08541952db351bc906d27ec6bb6c38d2a26da9dcbaaf0',1,'2026-11-19T08:25:45.895Z'),
('04e132ff64763be5c2dbd12fd88fc95732a1238577ae0b74069387ec3f6806da',2,'2026-11-19T08:25:54.707Z');

INSERT INTO `restaurants` (`id`,`name`,`description`,`address`,`phone`,`open_time`,`close_time`,`slot_minutes`,`emoji`,`image_url`,`promptpay_id`,`refund_full_hours`,`refund_half_hours`,`active`) VALUES
(1,'ครัวบ้านสวน','อาหารไทยรสจัดจ้านในบรรยากาศสวนร่มรื่น เหมาะกับครอบครัวและงานเลี้ยงสังสรรค์','123 ถ.มิตรภาพ ต.ในเมือง อ.เมือง จ.ขอนแก่น','043-000-111','10:00','22:00',120,'🌿','','0812345678',24,6,1),
(2,'Sakura Dining','ร้านอาหารญี่ปุ่นสไตล์โอมากาเสะ ซูชิและเทปันยากิสดใหม่ทุกวัน','45 ถ.กลางเมือง ต.ในเมือง อ.เมือง จ.ขอนแก่น','043-000-222','11:00','23:00',120,'🍣','','0812345678',24,6,1);

INSERT INTO `menu_items` (`id`,`restaurant_id`,`name`,`price`,`description`,`emoji`,`image_url`) VALUES
(1,1,'ต้มยำกุ้งน้ำข้น',220,'กุ้งแม่น้ำตัวโต น้ำซุปเข้มข้น','🍤',''),
(2,1,'ลาบหมูทอด',120,'ลาบสูตรอีสาน หอมข้าวคั่ว','🥗',''),
(3,1,'ปลากะพงทอดน้ำปลา',380,'ปลากะพงสดทอดกรอบ','🐟',''),
(4,1,'ส้มตำปูปลาร้า',80,'เผ็ดจัดจ้าน','🥭',''),
(5,2,'ซูชิเซ็ตพรีเมียม',590,'ปลาสดนำเข้า 12 คำ','🍣',''),
(6,2,'เทปันยากิเนื้อวากิว',890,'ย่างสดหน้าโต๊ะ','🥩',''),
(7,2,'ราเมนทงคตสึ',220,'น้ำซุปกระดูกหมูเคี่ยว 12 ชม.','🍜','');

INSERT INTO `promotions` (`id`,`restaurant_id`,`title`,`description`,`valid_until`) VALUES
(1,1,'มาครบ 6 คน ฟรีน้ำเปล่าทั้งโต๊ะ','สำหรับการจองโต๊ะตั้งแต่ 6 ที่นั่งขึ้นไป','2027-01-11'),
(2,1,'วันธรรมดาลด 10% ค่าอาหาร','จันทร์–พฤหัสบดี แสดงหมายเลขการจองที่ร้าน','2027-01-11'),
(3,2,'เซ็ตซูชิคู่รัก ลด 15%','ทุกวันพุธ เมื่อจองโต๊ะ 2 ที่นั่ง','2027-01-11');

INSERT INTO `dining_tables` (`id`,`restaurant_id`,`label`,`type`,`seats`,`price`,`service_fee`,`x`,`y`,`w`,`h`,`shape`,`image_url`,`description`,`perks`,`status`) VALUES
(1,1,'A1','normal',2,100,0,30,40,64,64,'round','','โต๊ะสำหรับ 2 ที่นั่ง','[]','active'),
(2,1,'A2','normal',2,100,0,180,40,64,64,'round','','โต๊ะสำหรับ 2 ที่นั่ง','[]','active'),
(3,1,'A3','normal',4,150,0,330,40,92,64,'rect','','โต๊ะสำหรับ 4 ที่นั่ง','[]','active'),
(4,1,'A4','normal',4,150,0,480,40,92,64,'rect','','โต๊ะสำหรับ 4 ที่นั่ง','[]','active'),
(5,1,'A5','normal',4,150,0,30,180,92,64,'rect','','โต๊ะสำหรับ 4 ที่นั่ง','[]','active'),
(6,1,'A6','normal',6,250,0,180,180,108,64,'rect','','โต๊ะสำหรับ 6 ที่นั่ง','[]','active'),
(7,1,'A7','normal',6,250,0,330,180,108,64,'rect','','โต๊ะสำหรับ 6 ที่นั่ง','[]','active'),
(8,1,'A8','normal',8,250,0,480,180,124,64,'rect','','โต๊ะสำหรับ 8 ที่นั่ง','[]','active'),
(9,2,'B1','normal',2,100,0,30,40,64,64,'round','','โต๊ะสำหรับ 2 ที่นั่ง','[]','active'),
(10,2,'B2','normal',2,100,0,180,40,64,64,'round','','โต๊ะสำหรับ 2 ที่นั่ง','[]','active'),
(11,2,'B3','normal',2,100,0,330,40,64,64,'round','','โต๊ะสำหรับ 2 ที่นั่ง','[]','active'),
(12,2,'B4','normal',4,150,0,480,40,92,64,'rect','','โต๊ะสำหรับ 4 ที่นั่ง','[]','active'),
(13,2,'B5','normal',4,150,0,30,180,92,64,'rect','','โต๊ะสำหรับ 4 ที่นั่ง','[]','active'),
(14,2,'B6','normal',6,250,0,180,180,108,64,'rect','','โต๊ะสำหรับ 6 ที่นั่ง','[]','active'),
(15,1,'V1','vip',6,800,80,30,90,170,160,'rect','','ห้อง VIP สวนไผ่ (6 ที่นั่ง)','["ห้องส่วนตัว","โซฟาหนังนุ่ม","พนักงานบริการส่วนตัว","เครื่องดื่มต้อนรับ"]','active'),
(16,1,'V2','vip',10,1500,150,230,90,170,160,'rect','','ห้อง VIP ศาลาไทย (10 ที่นั่ง)','["ห้องส่วนตัว","โซฟาหนังนุ่ม","พนักงานบริการส่วนตัว","เครื่องดื่มต้อนรับ"]','active'),
(17,1,'V3','vip',16,2500,250,430,90,170,160,'rect','','ห้อง VIP ริมน้ำ (16 ที่นั่ง) พร้อมคาราโอเกะ','["ห้องส่วนตัว","โซฟาหนังนุ่ม","พนักงานบริการส่วนตัว","เครื่องดื่มต้อนรับ","ระบบเสียงคาราโอเกะ"]','active'),
(18,2,'V1','vip',4,1000,100,30,90,170,160,'rect','','ห้อง VIP เทปันยากิ (4 ที่นั่ง)','["ห้องส่วนตัว","โซฟาหนังนุ่ม","พนักงานบริการส่วนตัว","เครื่องดื่มต้อนรับ"]','active'),
(19,2,'V2','vip',8,2000,200,230,90,170,160,'rect','','ห้อง VIP ทาทามิ (8 ที่นั่ง)','["ห้องส่วนตัว","โซฟาหนังนุ่ม","พนักงานบริการส่วนตัว","เครื่องดื่มต้อนรับ","เชฟส่วนตัวหน้าโต๊ะ"]','active');

INSERT INTO `bookings` (`id`,`code`,`user_id`,`restaurant_id`,`table_id`,`table_type`,`party_size`,`date`,`start_time`,`end_time`,`status`,`amount`,`expires_at`,`created_at`,`cancelled_at`,`cancel_reason`) VALUES
(1,'VIP-261112-F263',1,1,16,'vip',2,'2026-11-12','16:00','18:00','confirmed',1650,NULL,'2026-11-12T08:26:08.908Z',NULL,NULL),
(2,'BK-261112-C795',2,1,1,'normal',2,'2026-11-12','20:00','22:00','expired',100,'2026-11-12T08:37:13.656Z','2026-11-12T08:27:13.655Z',NULL,'หมดเวลาชำระเงิน');

INSERT INTO `payments` (`id`,`booking_id`,`method`,`bank`,`amount`,`reference`,`status`,`gateway_txn`,`paid_at`,`receipt_no`,`refund_amount`,`refund_status`,`refunded_at`,`created_at`) VALUES
(1,1,'mobile_banking','กสิกรไทย (K PLUS)',1650,'PAY91743229AF','paid','MOCK-TXN','2026-11-12T08:26:12.105Z','RC26111200001',0,'none',NULL,'2026-11-12T08:26:11.032Z'),
(2,2,'mobile_banking','กสิกรไทย (K PLUS)',100,'PAYC07F729139','expired','',NULL,NULL,0,'none',NULL,'2026-11-12T08:27:16.455Z');

INSERT INTO `food_orders` (`id`,`booking_id`,`restaurant_id`,`created_by`,`source`,`status`,`note`,`created_at`,`updated_at`) VALUES
(1,1,1,1,'customer','served','','2026-11-12T08:26:40.672Z','2026-11-12T08:28:02.999Z');

INSERT INTO `food_order_items` (`id`,`order_id`,`menu_item_id`,`item_name`,`unit_price`,`quantity`,`note`) VALUES
(1,1,1,'ต้มยำกุ้งน้ำข้น',220,1,'');

INSERT INTO `notifications` (`id`,`user_id`,`title`,`body`,`is_read`,`created_at`) VALUES
(1,1,'จองโต๊ะสำเร็จ','หมายเลขการจอง VIP-261112-F263 วันที่ 2026-11-12 เวลา 16:00–18:00',1,'2026-11-12T08:26:12.105Z'),
(2,2,'การจองหมดเวลาชำระเงิน','หมายเลข BK-261112-C795 ถูกยกเลิกเนื่องจากไม่ได้ชำระเงินภายในเวลาที่กำหนด',0,'2026-11-12T08:37:17.655Z');

INSERT IGNORE INTO schema_migrations(version) VALUES (7);
SET FOREIGN_KEY_CHECKS=1;
