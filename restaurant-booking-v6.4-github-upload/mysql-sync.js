'use strict';
// ตัวเชื่อม MySQL/MariaDB (XAMPP) แบบ synchronous ที่หน้าตาเหมือน node:sqlite
// (db.prepare(sql).get/all/run, db.exec) → โค้ดเดิมของระบบใช้ต่อได้ทันที
const path = require('path');
const { Worker, MessageChannel, receiveMessageOnPort } = require('worker_threads');

const TIMEOUT_MS = Number(process.env.DB_QUERY_TIMEOUT_MS || 30000);

// แปลงสำนวน SQLite ที่โค้ดเดิมใช้ให้เป็น MySQL/MariaDB
function translate(sql) {
  return sql
    .replace(/\bINSERT\s+OR\s+IGNORE\b/gi, 'INSERT IGNORE')
    .replace(/^\s*BEGIN(\s+IMMEDIATE|\s+DEFERRED|\s+EXCLUSIVE)?\s*;?\s*$/i, 'START TRANSACTION')
    .replace(/\bdate\s*\(([^()]*)\)/gi, 'LEFT($1,10)')
    .replace(/\s+ESCAPE\s+'\\'/gi, '')
    .replace(/ON\s+CONFLICT\s*\([^)]*\)\s*DO\s+UPDATE\s+SET/gi, 'ON DUPLICATE KEY UPDATE')
    .replace(/\bexcluded\.(\w+)/gi, 'VALUES($1)');
}

class SyncMySQL {
  constructor(config) {
    this.flag = new Int32Array(new SharedArrayBuffer(4));
    const { port1, port2 } = new MessageChannel();
    this.port = port1;
    this.worker = new Worker(path.join(__dirname, 'mysql-worker.js'), {
      workerData: { config, sab: this.flag.buffer, port: port2 }, transferList: [port2],
    });
    this.worker.unref();
    this.worker.on('error', (e) => { console.error('[mysql worker]', e); });
    this.call({ type: 'connect' }, 15000);
  }

  call(msg, timeout = TIMEOUT_MS) {
    Atomics.store(this.flag, 0, 0);
    this.port.postMessage(msg);
    if (Atomics.wait(this.flag, 0, 0, timeout) === 'timed-out') throw new Error('MySQL ไม่ตอบสนอง (timeout) กรุณาตรวจสอบว่าเปิด MySQL ใน XAMPP Control Panel แล้ว');
    const m = receiveMessageOnPort(this.port);
    const r = m && m.message;
    if (!r) throw new Error('MySQL: ไม่ได้รับผลลัพธ์');
    if (!r.ok) {
      const e = r.error;
      let msgText = e.sqlMessage || e.message;
      if (e.errno === 1062) msgText = 'UNIQUE constraint failed: ' + msgText;
      else if (e.errno === 4025 || e.errno === 3819) msgText = 'CHECK constraint failed: ' + msgText;
      else if (e.errno === 1451 || e.errno === 1452) msgText = 'FOREIGN KEY constraint failed: ' + msgText;
      const err = new Error(msgText); err.code = e.code; err.errno = e.errno; throw err;
    }
    return r;
  }

  query(sql, values = []) { return this.call({ type: 'query', sql: translate(sql), values }); }
  exec(sql) { this.query(sql, []); }
  prepare(sql) {
    const self = this;
    return {
      get: (...p) => self.query(sql, p).rows?.[0],
      all: (...p) => self.query(sql, p).rows || [],
      run: (...p) => { const r = self.query(sql, p); return { changes: r.changes || 0, lastInsertRowid: r.insertId || 0 }; },
    };
  }
}

module.exports = { SyncMySQL, translate };
