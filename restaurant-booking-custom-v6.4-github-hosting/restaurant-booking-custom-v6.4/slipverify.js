'use strict';
// ตรวจสลิปโอนเงินอัตโนมัติผ่าน EasySlip (https://document.easyslip.com/en/v1/verify/bank/image)
// ตั้งค่าใน .env: EASYSLIP_API_KEY, SLIP_RECEIVER_NAME (ชื่อบัญชีผู้รับตามที่ขึ้นในสลิป)
const API_KEY = process.env.EASYSLIP_API_KEY || '';
const API_URL = process.env.EASYSLIP_URL || 'https://api.easyslip.com/v1/verify';
const AUTO = API_KEY && process.env.SLIP_AUTO_VERIFY !== 'off';
const RECEIVER_NAME = (process.env.SLIP_RECEIVER_NAME || '').replace(/\s+/g, '').toLowerCase();
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

class VerifyError extends Error {
  constructor(code, retry = false) { super(code); this.code = code; this.retry = retry; }
}

// เรียก API ตรวจสลิป คืนค่า { transRef, amount, date(ms), receiver }
async function verify(buf, ext) {
  const form = new FormData();
  form.append('file', new Blob([buf], { type: MIME[ext] || 'application/octet-stream' }), `slip.${ext}`);
  let res;
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { Authorization: `Bearer ${API_KEY}` }, body: form, signal: AbortSignal.timeout(20000) });
  } catch (e) { throw new VerifyError('network_error', true); }
  const body = await res.json().catch(() => ({}));
  if (res.status === 200 && body.data) {
    const d = body.data;
    return { transRef: String(d.transRef || ''), amount: Number(d.amount && d.amount.amount), date: Date.parse(d.date), receiver: d.receiver || {} };
  }
  const code = String(body.message || `http_${res.status}`);
  // ลองใหม่ภายหลังได้: สลิปธนาคารกรุงเทพที่เพิ่งโอน, โควตา/เซิร์ฟเวอร์ขัดข้อง
  throw new VerifyError(code, code === 'slip_pending' || res.status >= 500 || res.status === 429);
}

// ตรวจว่าผู้รับคือร้านจริง: ตรงเลขท้ายพร้อมเพย์ หรือตรงชื่อบัญชี (คืน true/false; ถ้าไม่มีข้อมูลพอก็ false)
function receiverMatches(receiver, promptpayId) {
  const acct = receiver.account || {};
  const strings = [];
  (function walk(v) { if (typeof v === 'string') strings.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); })([acct.proxy, acct.bank]);
  const pp = String(promptpayId || '').replace(/\D/g, '');
  for (const s of strings) {
    const shown = s.replace(/[^0-9]/g, '');
    if (pp && shown.length >= 3 && pp.endsWith(shown.slice(-4))) return true;
  }
  if (RECEIVER_NAME) {
    const names = Object.values(acct.name || {}).filter((x) => typeof x === 'string').map((x) => x.replace(/\s+/g, '').toLowerCase());
    if (names.some((n) => n.includes(RECEIVER_NAME) || RECEIVER_NAME.includes(n))) return true;
  }
  return false;
}

module.exports = { enabled: !!AUTO, verify, receiverMatches, VerifyError };
