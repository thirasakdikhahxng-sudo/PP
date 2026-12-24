'use strict';
// Worker thread: ถือการเชื่อมต่อ MySQL/MariaDB (XAMPP) แล้วตอบกลับแบบ synchronous ผ่าน Atomics
// (ดู mysql-sync.js) เพื่อให้โค้ดเดิมที่เรียก db.prepare(...).get()/all()/run() ทำงานต่อได้โดยไม่ต้องแก้ทั้งระบบเป็น async
const { workerData } = require('worker_threads');
const mysql = require('mysql2/promise');

const { config, sab, port } = workerData;
const flag = new Int32Array(sab);
let conn = null;
let inTx = false;

const SESSION_SQL = "SET SESSION sql_mode='STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION,PIPES_AS_CONCAT', time_zone='+00:00'";

async function connect() {
  if (conn) { try { conn.destroy(); } catch (_) { /* ignore */ } conn = null; }
  const base = {
    host: config.host, port: config.port, user: config.user, password: config.password,
    charset: 'utf8mb4', dateStrings: true, decimalNumbers: true, timezone: 'Z', enableKeepAlive: true,
  };
  if (config.createDatabase) {
    const tmp = await mysql.createConnection(base);
    await tmp.query(`CREATE DATABASE IF NOT EXISTS \`${config.database.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await tmp.end();
  }
  conn = await mysql.createConnection({ ...base, database: config.database });
  await conn.query(SESSION_SQL);
  inTx = false;
}

const isConnLost = (e) => e && (e.fatal || ['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT'].includes(e.code));

async function run(sql, values) {
  const [res] = await conn.query({ sql, values });
  if (Array.isArray(res)) return { rows: res };
  return { changes: res.affectedRows, insertId: res.insertId };
}

async function handle(msg) {
  if (msg.type === 'connect') { await connect(); return {}; }
  const sql = msg.sql;
  if (/^\s*(START TRANSACTION|BEGIN)/i.test(sql)) inTx = true;
  else if (/^\s*(COMMIT|ROLLBACK)/i.test(sql)) inTx = false;
  try {
    return await run(sql, msg.values);
  } catch (e) {
    if (isConnLost(e)) {
      const wasInTx = inTx;
      await connect();                    // เชื่อมต่อใหม่ (เช่น MySQL ตัดการเชื่อมต่อที่ว่างนาน)
      if (wasInTx) throw e;               // อยู่กลางทรานแซกชัน → ห้ามรันซ้ำ ให้ผู้เรียกล้มเหลวแล้วลองใหม่เอง
      return await run(sql, msg.values);
    }
    throw e;
  }
}

port.on('message', async (msg) => {
  let out;
  try { out = { ok: true, ...(await handle(msg)) }; }
  catch (e) { out = { ok: false, error: { message: e.message, sqlMessage: e.sqlMessage || '', code: e.code || '', errno: e.errno || 0 } }; }
  port.postMessage(out);
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
});
