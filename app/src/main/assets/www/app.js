/* Parlour Diary: all app logic. Runs inside the Android WebView (window.Android bridge)
 * and also in a normal browser for testing (falls back to localStorage). */
'use strict';

/* =====================================================================
 * Helpers
 * ===================================================================*/
const NATIVE = typeof window.Android !== 'undefined';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = v => { const n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
const round2 = n => Math.round(n * 100) / 100;
const money = n => '₹' + round2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pad = n => String(n).padStart(2, '0');
const DAY = 86400000;

const locale = () => (db && db.settings.lang === 'hi') ? 'hi-IN' : 'en-IN';
const dayKey = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
const fmtDate = ts => new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDateShort = ts => new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
const fmtTime = ts => new Date(ts).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
const fmtWeekday = ts => new Date(ts).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
const inputDate = ts => dayKey(ts);
const inputTime = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const parseDateTime = (d, t) => {
  const [y, m, dd] = (d || dayKey(Date.now())).split('-').map(Number);
  const [hh, mm] = (t || '00:00').split(':').map(Number);
  return new Date(y, m - 1, dd, hh || 0, mm || 0).getTime();
};

function t(key, vars) {
  const lang = (db && db.settings.lang) || 'en';
  let s = (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}

/* =====================================================================
 * Data
 * ===================================================================*/
const STORE_KEY = 'parlourDiary';

function emptyDb() {
  return {
    v: 1,
    settings: { lang: 'en', shop: '', pin: '', big: false, lastBackup: 0, setupDone: false,
      lowNotify: true, dailyNotify: true, dailyHour: 10, notifAsked: false },
    services: [], products: [], packageTypes: [], expenseCats: [],
    customers: [], sales: [], expenses: [], appointments: [], custPackages: [], payments: [], stockLog: []
  };
}

function migrate(d) {
  const base = emptyDb();
  for (const k in base) if (d[k] === undefined) d[k] = base[k];
  d.settings = Object.assign(base.settings, d.settings || {});
  return d;
}

function seed(lang) {
  const S = SEEDS[lang] || SEEDS.en;
  db.services = S.services.map(([name, price, cat]) => ({ id: uid(), name, price, cat }));
  db.expenseCats = S.expenseCats.slice();
  db.packageTypes = S.packages.map(([name, sessions, price]) => ({ id: uid(), name, sessions, price }));
}

function loadDb() {
  let raw = '';
  try { raw = NATIVE ? Android.load() : (localStorage.getItem(STORE_KEY) || ''); } catch (e) { raw = ''; }
  if (raw) {
    try { return migrate(JSON.parse(raw)); } catch (e) { /* fall through to snapshots */ }
    if (NATIVE) {
      try {
        for (const name of JSON.parse(Android.listSnapshots())) {
          const s = Android.readSnapshot(name);
          if (s) return migrate(JSON.parse(s));
        }
      } catch (e) { /* ignore */ }
    }
  }
  return emptyDb();
}

let db = null;
let saveTimer = null;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 250); }
window.flushSave = function () {
  clearTimeout(saveTimer); saveTimer = null;
  const json = JSON.stringify(db);
  try {
    if (NATIVE) { if (!Android.save(json)) toast(t('saveFailed')); }
    else localStorage.setItem(STORE_KEY, json);
  } catch (e) { toast(t('saveFailed')); }
};

/* ---------- lookups ---------- */
const byId = (arr, id) => arr.find(x => x.id === id);
const customer = id => id ? byId(db.customers, id) : null;
const custName = s => { const c = customer(s.customerId); return c ? c.name : (s.custName || t('walkIn')); };

function customerStats(cid) {
  const sales = db.sales.filter(s => s.customerId === cid).sort((a, b) => b.ts - a.ts);
  const spent = sales.reduce((a, s) => a + s.total, 0);
  const billed = sales.reduce((a, s) => a + (s.total - s.paid), 0);
  const paidLater = db.payments.filter(p => p.customerId === cid).reduce((a, p) => a + p.amount, 0);
  return { sales, spent, visits: sales.length, last: sales[0] ? sales[0].ts : 0, due: round2(billed - paidLater) };
}
function totalDues() {
  return db.customers.reduce((a, c) => { const d = customerStats(c.id).due; return a + (d > 0 ? d : 0); }, 0);
}
function activePackages(cid) {
  return db.custPackages.filter(p => p.customerId === cid && p.used < p.sessions);
}
const lowStock = () => db.products.filter(p => p.stock <= (p.low || 0));

/* ---------- product profit & stock history ---------- */
const itemCost = i => i.cost != null ? i.cost : ((byId(db.products, i.refId) || {}).cost || 0);
const itemProfit = i => round2((i.price - itemCost(i)) * i.qty);
const saleProductProfit = s => s.items.filter(i => i.type === 'product').reduce((a, i) => a + itemProfit(i), 0);
function logStock(productId, type, qty, extra) {
  const p = byId(db.products, productId);
  const e = Object.assign({ id: uid(), ts: Date.now(), productId, productName: p ? p.name : '', type, qty: round2(qty) }, extra || {});
  db.stockLog.push(e);
  return e;
}
/** Every stock movement (sales + restocks + corrections), newest first, with the stock left after each one. */
function stockMoves(pid) {
  const out = [];
  for (const s of db.sales) for (const i of s.items) {
    if (i.type !== 'product' || (pid && i.refId !== pid)) continue;
    out.push({ ts: s.ts, pid: i.refId, kind: 'sale', qty: -i.qty, saleId: s.id, who: custName(s), price: i.price, profit: itemProfit(i) });
  }
  for (const l of db.stockLog) if (!pid || l.productId === pid)
    out.push({ ts: l.ts, pid: l.productId, kind: l.type, qty: l.qty, logId: l.id, cost: l.cost, note: l.note });
  out.sort((a, b) => b.ts - a.ts);
  const bal = {};
  for (const m of out) {
    if (!(m.pid in bal)) { const p = byId(db.products, m.pid); bal[m.pid] = p ? p.stock : 0; }
    m.after = bal[m.pid]; bal[m.pid] = round2(bal[m.pid] - m.qty);
  }
  return { moves: out, earlier: bal };
}

/** Money summary for a time range [a, b). */
function summary(a, b) {
  const sales = db.sales.filter(s => s.ts >= a && s.ts < b);
  const exps = db.expenses.filter(e => e.ts >= a && e.ts < b);
  const pays = db.payments.filter(p => p.ts >= a && p.ts < b);
  const income = sales.reduce((x, s) => x + s.total, 0);
  const expense = exps.reduce((x, e) => x + e.amount, 0);
  let cash = 0, upi = 0;
  for (const s of sales) { if (s.payMode === 'upi') upi += s.paid; else cash += s.paid; }
  for (const p of pays) { if (p.mode === 'upi') upi += p.amount; else cash += p.amount; }
  return {
    sales, exps, pays, income, expense, profit: income - expense, cash, upi,
    customers: sales.length,
    unpaid: sales.reduce((x, s) => x + (s.total - s.paid), 0)
  };
}

/* ---------- side effects of a sale (stock, packages) ---------- */
function applySale(s, sign) {
  for (const it of s.items) {
    if (it.type === 'product') {
      const p = byId(db.products, it.refId);
      if (p) p.stock = round2(p.stock - sign * it.qty);
    } else if (it.type === 'redeem') {
      const cp = byId(db.custPackages, it.pkgId);
      if (cp) cp.used += sign * it.qty;
    } else if (it.type === 'package') {
      if (sign > 0) {
        if (!byId(db.custPackages, it.pkgId)) {
          db.custPackages.push({
            id: it.pkgId, customerId: s.customerId, typeId: it.refId, name: it.name,
            sessions: it.sessions, used: it.usedBackup || 0, ts: s.ts
          });
        }
      } else {
        const i = db.custPackages.findIndex(p => p.id === it.pkgId);
        if (i >= 0) { it.usedBackup = db.custPackages[i].used; db.custPackages.splice(i, 1); }
      }
    }
  }
}

/* =====================================================================
 * UI state
 * ===================================================================*/
const ui = {
  view: 'home', params: {}, stack: [],
  sheetOpen: false,
  rep: { period: 'month', anchor: Date.now(), tip: null, table: false },
  expMonth: Date.now(),
  apptDay: startOfDay(Date.now()),
  custSearch: '', custDueOnly: false,
  locked: false, hiddenAt: 0
};
let bill = null;

const TOP_VIEWS = ['home', 'customers', 'appts', 'reports', 'more'];

function go(view, params, push = true) {
  if (push && ui.view !== view) ui.stack.push({ view: ui.view, params: ui.params });
  if (TOP_VIEWS.includes(view)) ui.stack = [];
  ui.view = view; ui.params = params || {};
  render();
  $('#view').scrollTop = 0;
}
function back() {
  if (ui.sheetOpen) { closeSheet(); return true; }
  if (ui.view === 'bill' && bill && bill.items.length && !bill.confirmLeave) {
    confirmBox(t('discardBill'), () => { bill = null; back(); }, t('discard'));
    return true;
  }
  const prev = ui.stack.pop();
  if (prev) { ui.view = prev.view; ui.params = prev.params; render(); return true; }
  if (ui.view !== 'home') { go('home', {}, false); return true; }
  return false;
}
window.appBack = () => { if (ui.locked) return false; return back(); };

/* =====================================================================
 * Toast, sheet, confirm
 * ===================================================================*/
let toastTimer = null;
function toast(msg, actionLabel, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + (actionLabel ? `<button id="toastAct">${esc(actionLabel)}</button>` : '');
  el.hidden = false;
  if (actionLabel) $('#toastAct').onclick = () => { el.hidden = true; action(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, actionLabel ? 6000 : 2600);
}
function openSheet(html) {
  $('#sheet').innerHTML = html;
  $('#sheetWrap').hidden = false;
  ui.sheetOpen = true;
  const f = $('#sheet [autofocus]');
  if (f) setTimeout(() => f.focus(), 120);
}
function closeSheet() {
  $('#sheetWrap').hidden = true;
  $('#sheet').innerHTML = '';
  ui.sheetOpen = false;
}
let confirmFn = null;
function confirmBox(msg, fn, okLabel) {
  confirmFn = fn;
  openSheet(`<h3>${esc(msg)}</h3>
    <div class="btn-row"><button class="btn" data-a="closeSheet">${t('cancel')}</button>
    <button class="btn primary" data-a="confirmOk">${esc(okLabel || t('yes'))}</button></div>`);
}

/* ---------- delete with undo ---------- */
function removeWithUndo(coll, id, label, onRemove, onRestore) {
  const arr = db[coll];
  const i = arr.findIndex(x => x.id === id);
  if (i < 0) return;
  const obj = arr[i];
  if (onRemove) onRemove(obj);
  arr.splice(i, 1);
  save(); closeSheet(); render();
  toast(label || t('deleted'), t('undo'), () => {
    arr.splice(Math.min(i, arr.length), 0, obj);
    if (onRestore) onRestore(obj);
    save(); render();
  });
}

/* =====================================================================
 * Native helpers (with browser fallbacks)
 * ===================================================================*/
const nativeCallbacks = {};
window.onNative = function (kind, value) {
  const cb = nativeCallbacks[kind];
  delete nativeCallbacks[kind];
  if (cb) cb(value);
};
function saveFile(name, mime, content, cb) {
  if (NATIVE) { nativeCallbacks.saveFile = cb; Android.saveFile(name, mime, content); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  cb && cb('ok');
}
function shareFile(name, mime, content, message) {
  if (NATIVE) Android.shareFile(name, mime, content, message || '');
  else saveFile(name, mime, content);
}
function openFile(cb) {
  if (NATIVE) { nativeCallbacks.openFile = cb; Android.openFile(); return; }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => { const f = inp.files[0]; if (!f) return cb(''); const r = new FileReader(); r.onload = () => cb(r.result); r.readAsText(f); };
  inp.click();
}
function scanBarcode(cb) {
  if (NATIVE && Android.scanBarcode) { nativeCallbacks.scan = cb; Android.scanBarcode(); return; }
  // Browser / fallback: type the code
  scanCb = cb;
  openSheet(`<h3>${t('typeBarcode')}</h3><input class="in" id="tbCode" autofocus inputmode="numeric">
    <button class="btn primary block mt" data-a="typedBarcode">${t('ok')}</button>`);
}
let scanCb = null;
function handleScan(code, onFound, onMissing) {
  if (!code) return;
  if (code === '!error') { toast(t('scanError')); return; }
  const p = db.products.find(x => x.barcode && x.barcode === code);
  if (p) onFound(p); else onMissing(code);
}
const productByBarcode = code => db.products.find(x => x.barcode && x.barcode === code);

/* ---------- phone notifications (low stock) ---------- */
const canNotify = () => NATIVE && typeof Android.notify === 'function';
const notifAllowed = () => canNotify() && Android.notificationsAllowed();
function hashId(str) { let h = 7; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h % 900) + 1; }
function syncDailyCheck() {
  if (canNotify()) Android.setDailyCheck(!!(db.settings.lowNotify && db.settings.dailyNotify), db.settings.dailyHour || 10);
}
function askNotifyPermission(force, cb) {
  if (!canNotify() || !db.settings.lowNotify || notifAllowed()) { cb && cb(); return; }
  if (!force && db.settings.notifAsked) return;
  db.settings.notifAsked = true; save();
  nativeCallbacks.notifPerm = r => { if (r !== 'granted' && force) Android.openNotificationSettings(); cb && cb(); };
  Android.requestNotificationPermission();
}
const stockSnapshot = ids => { const m = {}; for (const id of ids) { const p = byId(db.products, id); if (p) m[id] = p.stock; } return m; };
/** After stock changes, alert for products that just crossed their warning level or ran out. */
function alertLowStock(before) {
  if (!db.settings.lowNotify) return;
  for (const id in before) {
    const p = byId(db.products, id); if (!p) continue;
    const was = before[id], low = p.low || 0;
    let title = null, text = '';
    if (p.stock <= 0 && was > 0) { title = t('nOutTitle', { n: p.name }); text = t('nOutText'); }
    else if (p.stock <= low && was > low) { title = t('nLowTitle', { n: p.name }); text = t('nLowText', { s: p.stock }); }
    if (!title) continue;
    if (notifAllowed()) Android.notify(hashId(id), title, text);
    else toast(title + ': ' + text);
  }
}
window.openScreen = function (v) {
  if (v !== 'products' || !db.settings.setupDone) return;
  closeSheet(); bill = null;
  ui.stack = [{ view: 'more', params: {} }]; ui.view = 'products'; ui.params = {};
  render();
};
function openUrl(url) { if (NATIVE) Android.openUrl(url); else window.open(url, '_blank'); }
function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '0') d = d.slice(1);
  if (d.length === 10) d = '91' + d;
  return d;
}
function whatsapp(phone, text) {
  const n = waNumber(phone);
  openUrl('https://wa.me/' + n + '?text=' + encodeURIComponent(text));
}
function call(phone) { openUrl('tel:' + String(phone).replace(/[^\d+]/g, '')); }

/* =====================================================================
 * Rendering
 * ===================================================================*/
function setHeader(title, sub, showBack) {
  $('#title').textContent = title;
  $('#subtitle').textContent = sub || '';
  $('#backBtn').hidden = !showBack;
}

function renderNav() {
  const items = [['home', '🏠', t('navHome')], ['customers', '👩', t('navCustomers')],
    ['appts', '📅', t('navAppts')], ['reports', '📊', t('navReports')], ['more', '☰', t('navMore')]];
  const topOf = TOP_VIEWS.includes(ui.view) ? ui.view : (ui.stack[0] ? ui.stack[0].view : 'more');
  $('#nav').innerHTML = items.map(([v, ic, l]) =>
    `<button data-a="nav" data-v="${v}" class="${topOf === v ? 'on' : ''}"><span class="ic">${ic}</span>${esc(l)}</button>`).join('');
}

function render() {
  document.documentElement.classList.toggle('big', !!db.settings.big);
  document.documentElement.lang = db.settings.lang;
  const old = $('#billFoot'); if (old) old.remove();
  document.body.classList.remove('no-nav', 'has-footer');

  if (!db.settings.setupDone) { renderWelcome(); return; }
  const fn = VIEWS[ui.view] || VIEWS.home;
  fn();
  renderNav();
}

/* ---------- Welcome / first run ---------- */
function renderWelcome() {
  document.body.classList.add('no-nav');
  setHeader('Parlour Diary', '', false);
  const lang = db.settings.lang;
  $('#view').innerHTML = `<div class="welcome">
    <div class="logo">🌸</div>
    <h2>${t('welcome')}</h2>
    <p class="center muted">${t('welcomeSub')}</p>
    <div class="card">
      <label class="f"><span>${t('chooseLang')}</span>
        <div class="seg"><button data-a="setLang" data-v="en" class="${lang === 'en' ? 'on' : ''}">English</button>
        <button data-a="setLang" data-v="hi" class="${lang === 'hi' ? 'on' : ''}">हिंदी</button></div></label>
      <label class="f"><span>${t('shopName')}</span>
        <input class="in" id="wShop" placeholder="${t('shopNamePh')}" value="${esc(db.settings.shop)}"></label>
      <p class="small muted">${t('welcomeNote')}</p>
      <button class="btn primary block" data-a="finishSetup">${t('start')}</button>
    </div>
    <button class="btn block" data-a="restoreFile">${t('restoreExisting')}</button>
  </div>`;
}

/* ---------- Home ---------- */
function renderHome() {
  const now = Date.now(), a = startOfDay(now);
  const today = summary(a, a + DAY);
  const m0 = new Date(now); m0.setDate(1); m0.setHours(0, 0, 0, 0);
  const m1 = new Date(m0); m1.setMonth(m1.getMonth() + 1);
  const month = summary(m0.getTime(), m1.getTime());
  setHeader(db.settings.shop || 'Parlour Diary', fmtWeekday(now), false);

  const banners = [];
  const hasData = db.sales.length + db.expenses.length > 0;
  const lb = db.settings.lastBackup;
  if (hasData && (!lb || now - lb > 7 * DAY)) {
    banners.push(`<div class="banner warn"><span>☁️</span><div class="grow">${lb ? t('backupOld', { d: fmtDate(lb) }) : t('backupNever')}</div>
      <button class="btn small" data-a="quickBackup">${t('backupNow')}</button></div>`);
  }
  const low = lowStock();
  if (low.length) {
    banners.push(`<div class="banner bad tap" data-a="goto" data-v="products"><span>📦</span><div class="grow">${t('lowStockBanner', { n: low.length })}: ${low.slice(0, 3).map(p => esc(p.name)).join(', ')}</div></div>`);
  }

  const appts = db.appointments.filter(x => x.ts >= a && x.ts < a + DAY && !x.done).sort((x, y) => x.ts - y.ts);
  const recent = [
    ...today.sales.map(s => ({ ts: s.ts, html: saleRow(s) })),
    ...today.exps.map(e => ({ ts: e.ts, html: expenseRow(e) })),
    ...today.pays.map(p => ({ ts: p.ts, html: paymentRow(p) }))
  ].sort((x, y) => y.ts - x.ts);

  $('#view').innerHTML = `
    <div class="tiles">
      <div class="tile hero"><div class="lbl">${t('todayEarn')}</div><div class="val">${money(today.income)}</div></div>
      <div class="tile"><div class="lbl">${t('todayExp')}</div><div class="val">${money(today.expense)}</div></div>
      <div class="tile"><div class="lbl">${t('todayProfit')}</div><div class="val" style="color:${today.profit < 0 ? 'var(--bad)' : 'var(--good)'}">${money(today.profit)}</div></div>
    </div>
    <div class="card tap" data-a="nav" data-v="reports" style="padding:12px 14px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div><div class="small muted">${t('thisMonth')}</div>
        <div style="font-weight:700;margin-top:2px">${t('earned')} ${money(month.income)} · ${t('spent')} ${money(month.expense)}</div></div>
        <div style="text-align:right"><div class="small muted">${t('profit')}</div><div style="font-weight:700;color:${month.profit < 0 ? 'var(--bad)' : 'var(--good)'}">${money(month.profit)}</div></div>
      </div>
    </div>
    ${banners.join('')}
    <div class="big-actions">
      <button class="btn primary wide" data-a="newBill">＋ ${t('newBill')}</button>
      <button class="btn" data-a="addExpense">➖ ${t('addExpense')}</button>
      <button class="btn" data-a="addAppt">📅 ${t('addAppt')}</button>
    </div>
    ${appts.length ? `<div class="sec-title">${t('todayAppts')} <button class="btn small" data-a="nav" data-v="appts">${t('seeAll')}</button></div>
      <div class="card" style="padding:0 14px">${appts.map(apptRow).join('')}</div>` : ''}
    <div class="sec-title">${t('todayEntries')} <span class="small">${today.customers} ${t('bills')}</span></div>
    <div class="card" style="padding:0 14px">${recent.length ? recent.map(r => r.html).join('') : `<div class="empty">${t('noEntriesToday')}</div>`}</div>`;
}

function saleRow(s, showDate, itemsAsTitle) {
  const due = round2(s.total - s.paid);
  const names = s.items.map(i => i.name + (i.qty > 1 ? ' ×' + i.qty : '')).join(', ');
  return `<div class="row tap" data-a="viewSale" data-id="${s.id}">
    <div class="grow"><div class="name">${esc(itemsAsTitle ? names : custName(s))}</div>
    <div class="meta">${showDate ? fmtDateShort(s.ts) + ' · ' : ''}${fmtTime(s.ts)}${itemsAsTitle ? '' : ' · ' + esc(names)}</div></div>
    <div style="text-align:right"><div class="amt plus">+${money(s.total)}</div>
    ${due > 0 ? `<span class="badge due">${t('due')} ${money(due)}</span>` : `<span class="small muted">${s.payMode === 'upi' ? 'UPI' : t('cash')}</span>`}</div></div>`;
}
function expenseRow(e, showDate) {
  return `<div class="row tap" data-a="editExpense" data-id="${e.id}">
    <div class="grow"><div class="name">${esc(e.cat)}</div>
    <div class="meta">${showDate ? fmtDateShort(e.ts) + ' · ' : ''}${fmtTime(e.ts)}${e.note ? ' · ' + esc(e.note) : ''}</div></div>
    <div class="amt minus">−${money(e.amount)}</div></div>`;
}
function paymentRow(p) {
  const c = customer(p.customerId);
  return `<div class="row tap" data-a="viewPayment" data-id="${p.id}">
    <div class="grow"><div class="name">${esc(c ? c.name : '?')}</div>
    <div class="meta">${fmtTime(p.ts)} · ${t('duePaid')}</div></div>
    <div class="amt plus">${money(p.amount)}</div></div>`;
}
function apptRow(x) {
  return `<div class="row tap" data-a="viewAppt" data-id="${x.id}">
    <div style="min-width:64px;font-weight:700;color:var(--brand)">${fmtTime(x.ts)}</div>
    <div class="grow"><div class="name">${esc(x.name)}</div>
    <div class="meta">${esc(x.service || '')}${x.advance ? ' · ' + t('advance') + ' ' + money(x.advance) : ''}</div></div>
    ${x.done ? `<span class="badge ok">${t('done')}</span>` : ''}</div>`;
}

/* ---------- Bill (new sale) ---------- */
function newBill(opts = {}) {
  bill = {
    editingId: null, ts: null, customerId: opts.customerId || null,
    items: [], discount: 0, payMode: 'cash', pending: false, paidNow: '',
    tab: 'services', apptId: opts.apptId || null, search: ''
  };
  if (opts.advance) {
    bill.items.push({ key: uid(), type: 'adjust', name: t('advanceAdjust'), price: -opts.advance, qty: 1 });
  }
  go('bill');
}
function editBill(s) {
  bill = {
    editingId: s.id, ts: s.ts, customerId: s.customerId,
    items: s.items.map(i => Object.assign({ key: uid() }, i)),
    discount: s.discount || 0, payMode: s.payMode || 'cash',
    pending: s.paid < s.total, paidNow: s.paid < s.total ? String(s.paid || '') : '',
    tab: 'services', apptId: s.apptId || null, search: ''
  };
  closeSheet();
  go('bill');
}
const billSubtotal = () => bill.items.reduce((a, i) => a + i.price * i.qty, 0);
const billTotal = () => Math.max(0, round2(billSubtotal() - num(bill.discount)));

function renderBill() {
  if (!bill) { go('home', {}, false); return; }
  document.body.classList.add('no-nav', 'has-footer');
  setHeader(bill.editingId ? t('editBill') : t('newBill'), '', true);
  const c = customer(bill.customerId);
  const qtyOf = (type, id) => bill.items.filter(i => i.type === type && i.refId === id).reduce((a, i) => a + i.qty, 0);

  let body = '';
  const q = bill.search.trim().toLowerCase();
  if (bill.tab === 'services') {
    const list = db.services.filter(s => !q || s.name.toLowerCase().includes(q));
    const groups = {};
    for (const s of list) (groups[s.cat || t('other')] = groups[s.cat || t('other')] || []).push(s);
    body = Object.keys(groups).map(g => `<div class="grp-title">${esc(g)}</div><div class="grid">${groups[g].map(s => {
      const n = qtyOf('service', s.id);
      return `<button class="svc ${n ? 'sel' : ''}" data-a="addItem" data-t="service" data-id="${s.id}">
        ${n ? `<span class="q">${n}</span>` : ''}<span class="n">${esc(s.name)}</span><span class="p">${money(s.price)}</span></button>`;
    }).join('')}</div>`).join('') || `<div class="empty">${t('noServices')}</div>`;
  } else if (bill.tab === 'products') {
    const list = db.products.filter(p => !q || p.name.toLowerCase().includes(q) || (p.barcode || '').includes(q));
    body = `<button class="btn primary block" style="margin-bottom:10px;min-height:54px" data-a="scanToBill">📷 ${t('scanBarcode')}</button>` + (list.length ? `<div class="grid">${list.map(p => {
      const n = qtyOf('product', p.id);
      const left = round2(p.stock - n);
      return `<button class="svc ${n ? 'sel' : ''} ${left <= (p.low || 0) ? 'low' : ''}" data-a="addItem" data-t="product" data-id="${p.id}">
        ${n ? `<span class="q">${n}</span>` : ''}<span class="n">${esc(p.name)}</span>
        <span><span class="p">${money(p.price)}</span> <span class="small muted">· ${t('left')} ${left}</span></span></button>`;
    }).join('')}</div>` : `<div class="empty">${t('noProducts')}<br><br><button class="btn small" data-a="goto" data-v="products">${t('addProducts')}</button></div>`);
  } else if (bill.tab === 'packages') {
    const act = c ? activePackages(c.id) : [];
    body = (act.length ? `<div class="grp-title">${t('usePackage')}</div><div class="grid">${act.map(p => {
      const n = bill.items.filter(i => i.type === 'redeem' && i.pkgId === p.id).reduce((a, i) => a + i.qty, 0);
      return `<button class="svc ${n ? 'sel' : ''}" data-a="redeem" data-id="${p.id}">${n ? `<span class="q">${n}</span>` : ''}
        <span class="n">${esc(p.name)}</span><span class="small muted">${t('sessionsLeft', { n: p.sessions - p.used - n })}</span></button>`;
    }).join('')}</div>` : '') +
      `<div class="grp-title">${t('sellPackage')}</div>` +
      (db.packageTypes.length ? `<div class="grid">${db.packageTypes.map(p => `<button class="svc" data-a="addItem" data-t="package" data-id="${p.id}">
        <span class="n">${esc(p.name)}</span><span><span class="p">${money(p.price)}</span> <span class="small muted">· ${p.sessions} ${t('sessions')}</span></span></button>`).join('')}</div>`
        : `<div class="empty">${t('noPackages')}</div>`);
  }

  const cart = bill.items.length ? bill.items.map(i => `<div class="cart-item">
      <div class="grow"><div style="font-weight:600">${esc(i.name)}</div><div class="small muted">${money(i.price)}${i.qty > 1 ? ' × ' + i.qty : ''}</div></div>
      ${i.type === 'package' || i.type === 'adjust' ? '' : `<button class="qty-btn" data-a="qty" data-k="${i.key}" data-d="-1">−</button><b>${i.qty}</b><button class="qty-btn" data-a="qty" data-k="${i.key}" data-d="1">＋</button>`}
      <button class="qty-btn" data-a="qty" data-k="${i.key}" data-d="x" aria-label="${t('remove')}">✕</button>
      <div style="min-width:70px;text-align:right;font-weight:700">${money(i.price * i.qty)}</div></div>`).join('')
    : `<div class="empty" style="padding:10px">${t('tapToAdd')}</div>`;

  $('#view').innerHTML = `
    <button class="cust-pick" data-a="pickCustomer">
      <span style="font-size:1.5rem">👩</span>
      <div class="grow">${c ? `<div style="font-weight:700">${esc(c.name)}</div><div class="small muted">${esc(c.phone || '')}${(() => { const d = customerStats(c.id).due; return d > 0 ? ' · <span style="color:var(--bad)">' + t('oldDue') + ' ' + money(d) + '</span>' : ''; })()}</div>`
        : `<div style="font-weight:700">${t('walkIn')}</div><div class="small muted">${t('tapAddCustomer')}</div>`}</div>
      <span class="muted">›</span></button>
    <div class="tabs">
      <button data-a="billTab" data-v="services" class="${bill.tab === 'services' ? 'on' : ''}">💇 ${t('services')}</button>
      <button data-a="billTab" data-v="products" class="${bill.tab === 'products' ? 'on' : ''}">🧴 ${t('products')}</button>
      <button data-a="billTab" data-v="packages" class="${bill.tab === 'packages' ? 'on' : ''}">🎁 ${t('packages')}</button>
      <button data-a="customItem">✏️ ${t('otherItem')}</button>
    </div>
    <input class="in search" id="billSearch" placeholder="🔍 ${t('search')}" value="${esc(bill.search)}" data-in="billSearch">
    <div id="billBody">${body}</div>
    <div class="sec-title">${t('thisBill')}</div>
    <div class="card" style="padding:4px 14px">${cart}
      ${bill.items.length ? `<div class="cart-item"><div class="grow small muted">${t('discount')} (₹)</div>
        <input class="in" style="width:110px;min-height:40px;text-align:right" type="number" inputmode="decimal" min="0" value="${esc(bill.discount || '')}" placeholder="0" data-in="discount"></div>` : ''}
    </div>`;

  const foot = document.createElement('div');
  foot.id = 'billFoot';
  document.body.appendChild(foot);
  renderBillFoot();
}
function renderBillFoot() {
  const foot = $('#billFoot'); if (!foot) return;
  const total = billTotal();
  foot.innerHTML = `
    <div class="tot"><span class="muted">${t('total')}</span><b>${money(total)}</b></div>
    <div class="seg">
      <button data-a="payMode" data-v="cash" class="${!bill.pending && bill.payMode === 'cash' ? 'on' : ''}">💵 ${t('cash')}</button>
      <button data-a="payMode" data-v="upi" class="${!bill.pending && bill.payMode === 'upi' ? 'on' : ''}">📱 UPI</button>
      <button data-a="payMode" data-v="pending" class="${bill.pending ? 'on' : ''}">⏳ ${t('pending')}</button>
    </div>
    ${bill.pending ? `<input class="in" style="margin-bottom:8px" type="number" inputmode="decimal" placeholder="${t('paidNowPh')}" value="${esc(bill.paidNow)}" data-in="paidNow">` : ''}
    <button class="btn primary block" data-a="saveBill" ${bill.items.length ? '' : 'disabled style="opacity:.5"'}>✓ ${t('saveBill')}</button>`;
}

function addItem(type, id) {
  if (type === 'service') {
    const s = byId(db.services, id);
    const ex = bill.items.find(i => i.type === 'service' && i.refId === id);
    if (ex) ex.qty++; else bill.items.push({ key: uid(), type, refId: id, name: s.name, price: s.price, qty: 1 });
  } else if (type === 'product') {
    const p = byId(db.products, id);
    const ex = bill.items.find(i => i.type === 'product' && i.refId === id);
    if (ex) ex.qty++; else bill.items.push({ key: uid(), type, refId: id, name: p.name, price: p.price, cost: p.cost || 0, qty: 1 });
    const left = p.stock - bill.items.filter(i => i.type === 'product' && i.refId === id).reduce((a, i) => a + i.qty, 0);
    if (left < 0) toast(t('stockNegative', { n: p.name }));
  } else if (type === 'package') {
    if (!bill.customerId) { toast(t('needCustomerPkg')); pickCustomerSheet(); return; }
    const p = byId(db.packageTypes, id);
    bill.items.push({ key: uid(), type, refId: id, name: p.name, price: p.price, qty: 1, sessions: p.sessions, pkgId: uid() });
  }
  renderBill();
}

function saveBill() {
  if (!bill.items.length) return;
  const prodIds = new Set(bill.items.filter(i => i.type === 'product').map(i => i.refId));
  if (bill.editingId) { const o = byId(db.sales, bill.editingId); if (o) o.items.forEach(i => { if (i.type === 'product') prodIds.add(i.refId); }); }
  const stockBefore = stockSnapshot(prodIds);
  const total = billTotal();
  const hasPkg = bill.items.some(i => i.type === 'package' || i.type === 'redeem');
  let paid = total;
  if (bill.pending) {
    if (!bill.customerId) { toast(t('needCustomerDue')); pickCustomerSheet(); return; }
    paid = Math.min(total, Math.max(0, num(bill.paidNow)));
  }
  if (hasPkg && !bill.customerId) { toast(t('needCustomerPkg')); pickCustomerSheet(); return; }

  const sale = {
    id: bill.editingId || uid(), ts: bill.ts || Date.now(), customerId: bill.customerId,
    items: bill.items.map(({ key, ...rest }) => rest),
    discount: num(bill.discount), total, paid: round2(paid), payMode: bill.payMode, apptId: bill.apptId
  };
  if (bill.editingId) {
    const i = db.sales.findIndex(s => s.id === bill.editingId);
    if (i >= 0) {
      const old = db.sales[i];
      applySale(old, -1);
      // keep package usage when re-saving an edited bill
      for (const it of sale.items) if (it.type === 'package') {
        const o = old.items.find(x => x.pkgId === it.pkgId); if (o) it.usedBackup = o.usedBackup;
      }
      db.sales[i] = sale;
    } else db.sales.push(sale);
  } else db.sales.push(sale);
  applySale(sale, +1);
  alertLowStock(stockBefore);
  if (bill.apptId) { const ap = byId(db.appointments, bill.apptId); if (ap) { ap.done = true; ap.saleId = sale.id; } }
  save();
  bill = null;
  ui.stack = [];
  ui.view = 'home';
  render();
  afterSaveSheet(sale);
}

function afterSaveSheet(sale) {
  const c = customer(sale.customerId);
  openSheet(`<div class="center" style="font-size:3rem">✅</div>
    <h3 class="center">${t('billSaved')} · ${money(sale.total)}</h3>
    ${sale.paid < sale.total ? `<p class="center"><span class="badge due">${t('due')} ${money(sale.total - sale.paid)}</span></p>` : ''}
    ${sale.items.some(i => i.type === 'product') ? `<p class="center" style="color:var(--good)">${t('profitOnProducts')}: <b>${money(saleProductProfit(sale))}</b></p>` : ''}
    <div class="btn-row" style="flex-direction:column">
      ${c && c.phone ? `<button class="btn wa block" data-a="sendReceipt" data-id="${sale.id}">💬 ${t('sendReceiptWa')}</button>` : ''}
      <button class="btn primary block" data-a="newBillFromSheet">＋ ${t('nextCustomer')}</button>
      <button class="btn block" data-a="closeSheet">${t('close')}</button>
    </div>`);
}

function receiptText(s) {
  const c = customer(s.customerId);
  const lines = [`*${db.settings.shop || 'Parlour'}*`, `${fmtDate(s.ts)} ${fmtTime(s.ts)}`, ''];
  if (c) lines.push(`${t('customer')}: ${c.name}`);
  for (const i of s.items) lines.push(`• ${i.name}${i.qty > 1 ? ' ×' + i.qty : ''} — ${money(i.price * i.qty)}`);
  if (s.discount) lines.push(`${t('discount')}: −${money(s.discount)}`);
  lines.push('', `*${t('total')}: ${money(s.total)}*`);
  if (s.paid < s.total) lines.push(`${t('paid')}: ${money(s.paid)}`, `${t('due')}: ${money(s.total - s.paid)}`);
  if (c) for (const p of activePackages(c.id)) lines.push(`🎁 ${p.name}: ${t('sessionsLeft', { n: p.sessions - p.used })}`);
  lines.push('', t('thankYou'));
  return lines.join('\n');
}

function viewSaleSheet(id) {
  const s = byId(db.sales, id); if (!s) return;
  const c = customer(s.customerId);
  openSheet(`<h3>${esc(custName(s))}</h3>
    <div class="small muted" style="margin:-8px 0 10px">${fmtDate(s.ts)} · ${fmtTime(s.ts)}</div>
    <div class="card" style="padding:4px 14px">
      ${s.items.map(i => `<div class="row"><div class="grow">${esc(i.name)}${i.qty > 1 ? ' × ' + i.qty : ''}
        ${i.type === 'product' ? `<div class="small" style="color:${itemProfit(i) < 0 ? 'var(--bad)' : 'var(--good)'}">${t('cost')} ${money(itemCost(i))} → ${t('sell')} ${money(i.price)} · ${t('profit')} ${money(itemProfit(i))}</div>` : ''}</div>
        <div class="amt">${money(i.price * i.qty)}</div></div>`).join('')}
      ${s.discount ? `<div class="row"><div class="grow muted">${t('discount')}</div><div class="amt">−${money(s.discount)}</div></div>` : ''}
      <div class="row"><div class="grow"><b>${t('total')}</b></div><div class="amt">${money(s.total)}</div></div>
      <div class="row"><div class="grow muted">${t('paid')} (${s.payMode === 'upi' ? 'UPI' : t('cash')})</div><div class="amt">${money(s.paid)}</div></div>
      ${s.items.some(i => i.type === 'product') ? `<div class="row"><div class="grow" style="color:var(--good)"><b>${t('profitOnProducts')}</b>${s.discount ? ` <span class="small muted">(${t('beforeDiscount')})</span>` : ''}</div><div class="amt" style="color:var(--good)">${money(saleProductProfit(s))}</div></div>` : ''}
    </div>
    <div class="btn-row">
      ${c && c.phone ? `<button class="btn wa" data-a="sendReceipt" data-id="${s.id}">💬 ${t('receipt')}</button>` : ''}
      <button class="btn" data-a="editSale" data-id="${s.id}">✏️ ${t('edit')}</button>
      <button class="btn danger" data-a="deleteSale" data-id="${s.id}">🗑 ${t('delete')}</button>
    </div>`);
}

/* ---------- customer picker ---------- */
function pickCustomerSheet() {
  openSheet(`<h3>${t('chooseCustomer')}</h3>
    <input class="in search" id="pcSearch" placeholder="🔍 ${t('searchNamePhone')}" data-in="pcSearch" autofocus>
    <div id="pcList" class="card" style="padding:0 14px;max-height:38vh;overflow:auto"></div>
    <div class="sec-title" style="margin-top:6px">${t('newCustomer')}</div>
    <div class="two-col"><input class="in" id="pcName" placeholder="${t('name')}"><input class="in" id="pcPhone" type="tel" inputmode="tel" placeholder="${t('phone')}"></div>
    <div class="btn-row mt"><button class="btn" data-a="pickWalkIn">${t('walkIn')}</button>
    <button class="btn primary" data-a="pickNewCustomer">＋ ${t('addAndSelect')}</button></div>`);
  fillPickList('');
}
function fillPickList(q) {
  q = q.trim().toLowerCase();
  const list = db.customers.filter(c => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q))
    .map(c => ({ c, last: customerStats(c.id).last })).sort((a, b) => b.last - a.last).slice(0, 40);
  const el = $('#pcList'); if (!el) return;
  el.innerHTML = list.length ? list.map(({ c }) => `<div class="row tap" data-a="pickCust" data-id="${c.id}">
    <div class="grow"><div class="name">${esc(c.name)}</div><div class="meta">${esc(c.phone || '')}</div></div><span class="muted">›</span></div>`).join('')
    : `<div class="empty">${t('noCustomersYet')}</div>`;
  const n = $('#pcName'); if (n && q && !/^\d+$/.test(q)) n.value = q;
  const p = $('#pcPhone'); if (p && /^\d+$/.test(q)) p.value = q;
}

/* ---------- Customers ---------- */
function renderCustomers() {
  setHeader(t('navCustomers'), t('customersCount', { n: db.customers.length }), false);
  const q = ui.custSearch.trim().toLowerCase();
  let list = db.customers.map(c => Object.assign({ c }, customerStats(c.id)))
    .filter(x => !q || x.c.name.toLowerCase().includes(q) || (x.c.phone || '').includes(q));
  if (ui.custDueOnly) list = list.filter(x => x.due > 0);
  list.sort((a, b) => (b.last || b.c.createdAt || 0) - (a.last || a.c.createdAt || 0));
  const dues = totalDues();
  $('#view').innerHTML = `
    ${dues > 0 ? `<div class="banner bad tap" data-a="toggleDueOnly"><span>⏳</span><div class="grow">${t('totalToCollect')}: <b>${money(dues)}</b></div><span class="badge due">${ui.custDueOnly ? t('showAll') : t('showDues')}</span></div>` : ''}
    <div style="display:flex;gap:8px;margin-bottom:10px">
      <input class="in" style="flex:1" placeholder="🔍 ${t('searchNamePhone')}" value="${esc(ui.custSearch)}" data-in="custSearch">
      <button class="btn primary" data-a="addCustomer">＋</button>
    </div>
    <div class="card" style="padding:0 14px" id="custList">${custListHtml(list)}</div>`;
}
function custListHtml(list) {
  return list.length ? list.map(x => `<div class="row tap" data-a="viewCustomer" data-id="${x.c.id}">
    <div class="grow"><div class="name">${esc(x.c.name)}</div>
    <div class="meta">${esc(x.c.phone || '')}${x.last ? ' · ' + t('lastVisit') + ' ' + fmtDateShort(x.last) : ''}</div></div>
    ${x.due > 0 ? `<span class="badge due">${money(x.due)}</span>` : ''}<span class="muted">›</span></div>`).join('')
    : `<div class="empty">${t('noCustomersYet')}</div>`;
}

function renderCustomer() {
  const c = customer(ui.params.id);
  if (!c) { back(); return; }
  const st = customerStats(c.id);
  const pk = db.custPackages.filter(p => p.customerId === c.id);
  const appts = db.appointments.filter(a => a.customerId === c.id && !a.done && a.ts >= startOfDay(Date.now()));
  const daysSince = st.last ? Math.floor((Date.now() - st.last) / DAY) : null;
  setHeader(c.name, c.phone || '', true);
  $('#view').innerHTML = `
    <div class="btn-row" style="margin-bottom:12px">
      <button class="btn primary" data-a="billForCustomer" data-id="${c.id}">＋ ${t('newBill')}</button>
      ${c.phone ? `<button class="btn" data-a="call" data-v="${esc(c.phone)}">📞</button>
      <button class="btn wa" data-a="waCustomer" data-id="${c.id}">💬</button>` : ''}
      <button class="btn" data-a="editCustomer" data-id="${c.id}">✏️</button>
    </div>
    <div class="tiles">
      <div class="tile"><div class="lbl">${t('totalSpent')}</div><div class="val">${money(st.spent)}</div></div>
      <div class="tile"><div class="lbl">${t('visits')}</div><div class="val">${st.visits}</div></div>
      <div class="tile"><div class="lbl">${t('lastVisit')}</div><div class="val" style="font-size:.95rem">${st.last ? fmtDateShort(st.last) : '—'}</div>
        ${daysSince != null ? `<div class="small muted">${daysSince === 0 ? t('today') : daysSince === 1 ? t('yesterday') : t('daysAgo', { n: daysSince })}</div>` : ''}</div>
    </div>
    ${st.due > 0 ? `<div class="card" style="border-color:#F0C9C5;background:var(--bad-soft)">
      <h2 style="color:var(--bad)">${t('pendingAmount')} <b>${money(st.due)}</b></h2>
      <div class="btn-row"><button class="btn good" data-a="receivePayment" data-id="${c.id}">✓ ${t('receivePayment')}</button>
      ${c.phone ? `<button class="btn" data-a="waDue" data-id="${c.id}">💬 ${t('remind')}</button>` : ''}</div></div>` : ''}
    ${c.notes ? `<div class="card"><h2>📝 ${t('notes')}</h2><div style="white-space:pre-wrap">${esc(c.notes)}</div></div>` : ''}
    ${pk.length ? `<div class="card"><h2>🎁 ${t('packages')}</h2>${pk.map(p => `<div class="row"><div class="grow"><div class="name">${esc(p.name)}</div>
      <div class="meta">${t('bought')} ${fmtDateShort(p.ts)}</div></div>
      <span class="badge ${p.used < p.sessions ? 'soft' : 'ok'}">${p.used < p.sessions ? t('sessionsLeft', { n: p.sessions - p.used }) : t('completed')}</span></div>`).join('')}</div>` : ''}
    ${appts.length ? `<div class="card"><h2>📅 ${t('upcoming')}</h2>${appts.map(apptRow).join('')}</div>` : ''}
    <div class="sec-title">${t('visitHistory')}</div>
    <div class="card" style="padding:0 14px">${st.sales.length ? st.sales.map(s => saleRow(s, true, true)).join('') : `<div class="empty">${t('noVisits')}</div>`}
      ${db.payments.filter(p => p.customerId === c.id).sort((a, b) => b.ts - a.ts).map(p => `<div class="row tap" data-a="viewPayment" data-id="${p.id}"><div class="grow"><div class="name">${t('duePaid')}</div><div class="meta">${fmtDate(p.ts)}</div></div><div class="amt plus">${money(p.amount)}</div></div>`).join('')}
    </div>
    <button class="btn danger block mt" data-a="deleteCustomer" data-id="${c.id}">🗑 ${t('deleteCustomer')}</button>`;
}

function customerForm(c) {
  c = c || {};
  openSheet(`<h3>${c.id ? t('editCustomer') : t('newCustomer')}</h3>
    <label class="f"><span>${t('name')} *</span><input class="in" id="cName" value="${esc(c.name)}" autofocus></label>
    <label class="f"><span>${t('phone')}</span><input class="in" id="cPhone" type="tel" inputmode="tel" value="${esc(c.phone)}"></label>
    <label class="f"><span>${t('notes')}</span><textarea class="in" id="cNotes" placeholder="${t('notesPh')}">${esc(c.notes)}</textarea></label>
    <button class="btn primary block" data-a="saveCustomer" data-id="${c.id || ''}">${t('save')}</button>`);
}

/* ---------- Appointments ---------- */
function renderAppts() {
  const d = ui.apptDay;
  const list = db.appointments.filter(x => x.ts >= d && x.ts < d + DAY).sort((a, b) => a.ts - b.ts);
  const upcoming = db.appointments.filter(x => x.ts >= d + DAY && !x.done).sort((a, b) => a.ts - b.ts).slice(0, 10);
  setHeader(t('navAppts'), '', false);
  const isToday = d === startOfDay(Date.now());
  $('#view').innerHTML = `
    <div class="period">
      <button class="nav-arrow" data-a="apptDay" data-d="-1">‹</button>
      <div class="lbl">${isToday ? t('today') + ' · ' : ''}${fmtWeekday(d)}</div>
      <button class="nav-arrow" data-a="apptDay" data-d="1">›</button>
    </div>
    ${!isToday ? `<button class="btn small block" style="margin-bottom:10px" data-a="apptDay" data-d="0">${t('goToday')}</button>` : ''}
    <button class="btn primary block" style="margin-bottom:12px" data-a="addAppt">＋ ${t('addAppt')}</button>
    <div class="card" style="padding:0 14px">${list.length ? list.map(apptRow).join('') : `<div class="empty">${t('noAppts')}</div>`}</div>
    ${upcoming.length ? `<div class="sec-title">${t('upcoming')}</div><div class="card" style="padding:0 14px">${upcoming.map(x => apptRow(x).replace('min-width:64px;', 'min-width:64px;font-size:.85rem;').replace(fmtTime(x.ts), fmtDateShort(x.ts) + '<br>' + fmtTime(x.ts))).join('')}</div>` : ''}`;
}

function apptForm(x) {
  x = x || {};
  const ts = x.ts || (() => { const n = new Date(); n.setMinutes(0, 0, 0); n.setHours(n.getHours() + 1);
    const d = new Date(ui.view === 'appts' ? ui.apptDay : Date.now()); d.setHours(n.getHours(), 0, 0, 0); return d.getTime(); })();
  openSheet(`<h3>${x.id ? t('editAppt') : t('addAppt')}</h3>
    <label class="f"><span>${t('name')} *</span><input class="in" id="aName" list="custNames" value="${esc(x.name)}" data-in="apptName" autofocus>
      <datalist id="custNames">${db.customers.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist></label>
    <label class="f"><span>${t('phone')}</span><input class="in" id="aPhone" type="tel" inputmode="tel" value="${esc(x.phone)}"></label>
    <div class="two-col">
      <label class="f"><span>${t('date')}</span><input class="in" id="aDate" type="date" value="${inputDate(ts)}"></label>
      <label class="f"><span>${t('time')}</span><input class="in" id="aTime" type="time" value="${inputTime(ts)}"></label>
    </div>
    <label class="f"><span>${t('service')}</span><input class="in" id="aService" list="svcNames" value="${esc(x.service)}">
      <datalist id="svcNames">${db.services.map(s => `<option value="${esc(s.name)}">`).join('')}</datalist></label>
    ${x.id ? '' : `<div class="two-col">
      <label class="f"><span>${t('advanceTaken')} (₹)</span><input class="in" id="aAdvance" type="number" inputmode="decimal" placeholder="0"></label>
      <label class="f"><span>${t('mode')}</span><select class="in" id="aAdvMode"><option value="cash">${t('cash')}</option><option value="upi">UPI</option></select></label>
    </div>`}
    <label class="f"><span>${t('notes')}</span><input class="in" id="aNote" value="${esc(x.note)}"></label>
    <button class="btn primary block" data-a="saveAppt" data-id="${x.id || ''}">${t('save')}</button>`);
}

function viewApptSheet(id) {
  const x = byId(db.appointments, id); if (!x) return;
  openSheet(`<h3>${esc(x.name)}</h3>
    <div class="card">
      <div><b>${fmtWeekday(x.ts)}</b> · ${fmtTime(x.ts)}</div>
      ${x.service ? `<div class="mt">💇 ${esc(x.service)}</div>` : ''}
      ${x.phone ? `<div class="mt">📞 ${esc(x.phone)}</div>` : ''}
      ${x.advance ? `<div class="mt">💰 ${t('advance')}: ${money(x.advance)}</div>` : ''}
      ${x.note ? `<div class="mt muted">${esc(x.note)}</div>` : ''}
    </div>
    <div class="btn-row" style="flex-direction:column">
      ${x.done ? `<span class="badge ok center" style="padding:10px">${t('done')} ✓</span>` : `<button class="btn primary block" data-a="startApptBill" data-id="${x.id}">✓ ${t('startBill')}</button>`}
      ${x.phone ? `<div class="btn-row"><button class="btn wa" data-a="waAppt" data-id="${x.id}">💬 ${t('sendReminder')}</button><button class="btn" data-a="call" data-v="${esc(x.phone)}">📞 ${t('call')}</button></div>` : ''}
      <div class="btn-row"><button class="btn" data-a="editAppt" data-id="${x.id}">✏️ ${t('edit')}</button>
      <button class="btn danger" data-a="deleteAppt" data-id="${x.id}">🗑 ${t('delete')}</button></div>
    </div>`);
}

/* ---------- Reports ---------- */
function repRange() {
  const r = ui.rep, d = new Date(r.anchor);
  let a, b, label, buckets = [];
  if (r.period === 'day') {
    a = startOfDay(r.anchor); b = a + DAY; label = fmtWeekday(a);
  } else if (r.period === 'week') {
    const s = new Date(startOfDay(r.anchor)); const wd = (s.getDay() + 6) % 7; s.setDate(s.getDate() - wd);
    a = s.getTime(); const e = new Date(s); e.setDate(e.getDate() + 7); b = e.getTime();
    label = fmtDateShort(a) + ' – ' + fmtDateShort(b - DAY);
    for (let i = 0; i < 7; i++) { const x = new Date(s); x.setDate(x.getDate() + i); const y = new Date(x); y.setDate(y.getDate() + 1);
      buckets.push({ a: x.getTime(), b: y.getTime(), label: x.toLocaleDateString(locale(), { weekday: 'narrow' }), full: fmtDateShort(x.getTime()) }); }
  } else if (r.period === 'month') {
    const s = new Date(d.getFullYear(), d.getMonth(), 1), e = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    a = s.getTime(); b = e.getTime();
    label = s.toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
    for (let x = new Date(s); x < e; x.setDate(x.getDate() + 1)) { const y = new Date(x); y.setDate(y.getDate() + 1);
      buckets.push({ a: x.getTime(), b: y.getTime(), label: String(x.getDate()), full: fmtDateShort(x.getTime()) }); }
  } else {
    const s = new Date(d.getFullYear(), 0, 1), e = new Date(d.getFullYear() + 1, 0, 1);
    a = s.getTime(); b = e.getTime(); label = String(d.getFullYear());
    for (let m = 0; m < 12; m++) { const x = new Date(d.getFullYear(), m, 1), y = new Date(d.getFullYear(), m + 1, 1);
      buckets.push({ a: x.getTime(), b: y.getTime(), label: x.toLocaleDateString(locale(), { month: 'narrow' }), full: x.toLocaleDateString(locale(), { month: 'long' }) }); }
  }
  return { a, b, label, buckets };
}

function barChart(buckets) {
  const W = 340, H = 150, L = 34, B = 18, T = 8;
  const vals = buckets.map(x => x.value);
  const max = Math.max(...vals, 0);
  if (max <= 0) return `<div class="empty">${t('noDataPeriod')}</div>`;
  const step = niceStep(max / 3);
  const top = Math.ceil(max / step) * step;
  const pw = W - L, ph = H - B - T, bw = pw / buckets.length, gap = Math.min(4, bw * .25);
  const y = v => T + ph - (v / top) * ph;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t('earningsChart')}">`;
  for (let v = 0; v <= top + 1e-9; v += step) {
    s += `<line class="grid-line" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/>`;
    s += `<text class="axis-txt" x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${shortMoney(v)}</text>`;
  }
  const every = buckets.length > 20 ? 5 : buckets.length > 12 ? 2 : 1;
  buckets.forEach((bk, i) => {
    const x = L + i * bw + gap / 2, w = Math.max(1, bw - gap), h = (bk.value / top) * ph, yy = T + ph - h;
    const r = Math.min(4, w / 2, h);
    if (h > 0) s += `<path class="bar ${ui.rep.tip === i ? 'on' : ''}" d="M${x},${T + ph} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + w - r} Q${x + w},${yy} ${x + w},${yy + r} V${T + ph} Z"/>`;
    s += `<rect class="hit" x="${L + i * bw}" y="${T}" width="${bw}" height="${ph + B}" data-a="barTip" data-i="${i}"/>`;
    if (i % every === 0 || buckets.length <= 12) s += `<text class="axis-txt" x="${L + i * bw + bw / 2}" y="${H - 4}" text-anchor="middle">${esc(bk.label)}</text>`;
  });
  s += '</svg>';
  const tip = ui.rep.tip != null && buckets[ui.rep.tip];
  return `<div class="chart">${s}<div class="chart-tip">${tip ? `<b>${esc(tip.full)}</b>: ${t('earned')} ${money(tip.value)} · ${t('spent')} ${money(tip.exp)}` : `<span class="muted small">${t('tapBar')}</span>`}</div></div>`;
}
function niceStep(x) {
  if (x <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
function shortMoney(v) {
  if (v >= 100000) return (v / 100000).toFixed(v % 100000 ? 1 : 0) + 'L';
  if (v >= 1000) return (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k';
  return String(Math.round(v));
}
function hbars(rows, cls) {
  if (!rows.length) return `<div class="empty">${t('noDataPeriod')}</div>`;
  const max = Math.max(...rows.map(r => r.value));
  return rows.map(r => `<div class="hbar ${cls || ''}"><div class="top"><span>${esc(r.name)}</span><span class="v">${money(r.value)}</span></div>
    <div class="track"><div class="fill" style="width:${max ? (r.value / max * 100).toFixed(1) : 0}%"></div></div>
    ${r.sub ? `<div class="sub">${esc(r.sub)}</div>` : ''}</div>`).join('');
}

function renderReports() {
  setHeader(t('navReports'), '', false);
  const r = repRange();
  const sm = summary(r.a, r.b);
  for (const bk of r.buckets) {
    const x = summary(bk.a, bk.b); bk.value = x.income; bk.exp = x.expense;
  }
  // top services & products
  const svc = {}, prod = {};
  for (const s of sm.sales) for (const i of s.items) {
    if (i.type === 'product') { const k = i.refId; prod[k] = prod[k] || { name: i.name, value: 0, qty: 0, profit: 0 }; prod[k].value += i.price * i.qty; prod[k].qty += i.qty;
      const pc = i.cost != null ? i.cost : ((byId(db.products, i.refId) || {}).cost || 0); prod[k].profit += (i.price - pc) * i.qty; }
    else if (i.type !== 'adjust') { const k = i.name; svc[k] = svc[k] || { name: i.name, value: 0, qty: 0 }; svc[k].value += i.price * i.qty; svc[k].qty += i.qty; }
  }
  const svcRows = Object.values(svc).sort((a, b) => b.value - a.value || b.qty - a.qty).slice(0, 10).map(x => Object.assign(x, { sub: t('timesDone', { n: x.qty }) }));
  const prodRows = Object.values(prod).sort((a, b) => b.value - a.value).map(x => Object.assign(x, { sub: t('unitsSold', { n: x.qty }) + ' · ' + t('profit') + ' ' + money(x.profit) }));
  const ec = {};
  for (const e of sm.exps) ec[e.cat] = (ec[e.cat] || 0) + e.amount;
  const expRows = Object.entries(ec).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  const per = ['day', 'week', 'month', 'year'];
  $('#view').innerHTML = `
    <div class="tabs">${per.map(p => `<button data-a="repPeriod" data-v="${p}" class="${ui.rep.period === p ? 'on' : ''}">${t('p_' + p)}</button>`).join('')}</div>
    <div class="period">
      <button class="nav-arrow" data-a="repNav" data-d="-1">‹</button>
      <div class="lbl">${esc(r.label)}</div>
      <button class="nav-arrow" data-a="repNav" data-d="1">›</button>
    </div>
    <div class="tiles">
      <div class="tile hero"><div class="lbl">${t('earnings')}</div><div class="val">${money(sm.income)}</div></div>
      <div class="tile"><div class="lbl">${t('expenses')}</div><div class="val">${money(sm.expense)}</div></div>
      <div class="tile"><div class="lbl">${t('profit')}</div><div class="val" style="color:${sm.profit < 0 ? 'var(--bad)' : 'var(--good)'}">${money(sm.profit)}</div></div>
    </div>
    <div class="tiles">
      <div class="tile"><div class="lbl">${t('bills')}</div><div class="val">${sm.customers}</div></div>
      <div class="tile"><div class="lbl">💵 ${t('cash')}</div><div class="val">${money(sm.cash)}</div></div>
      <div class="tile"><div class="lbl">📱 UPI</div><div class="val">${money(sm.upi)}</div></div>
    </div>
    ${sm.unpaid > 0 ? `<div class="banner bad"><span>⏳</span><div class="grow">${t('unpaidInPeriod')}: <b>${money(sm.unpaid)}</b></div></div>` : ''}
    ${r.buckets.length ? `<div class="card"><h2>${t('earningsChart')} <button class="btn small" data-a="repTable">${ui.rep.table ? t('showChart') : t('showTable')}</button></h2>
      ${ui.rep.table ? `<table class="data"><tr><th></th><th class="n">${t('earnings')}</th><th class="n">${t('expenses')}</th><th class="n">${t('profit')}</th></tr>
        ${r.buckets.filter(b => b.value || b.exp).map(b => `<tr><td>${esc(b.full)}</td><td class="n">${money(b.value)}</td><td class="n">${money(b.exp)}</td><td class="n">${money(b.value - b.exp)}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">${t('noDataPeriod')}</td></tr>`}</table>`
        : barChart(r.buckets)}</div>` : ''}
    <div class="card"><h2>💇 ${t('topServices')}</h2>${hbars(svcRows)}</div>
    <div class="card"><h2>🧴 ${t('productSales')}</h2>${hbars(prodRows)}</div>
    <div class="card"><h2>➖ ${t('whereMoneyWent')}</h2>${hbars(expRows, 'exp')}</div>
    <div class="card"><h2>📤 ${t('exportExcel')}</h2>
      <p class="small muted" style="margin-top:0">${t('exportNote')}</p>
      <div class="btn-row"><button class="btn" data-a="exportSales">${t('sales')}</button>
      <button class="btn" data-a="exportExpenses">${t('expenses')}</button>
      <button class="btn" data-a="exportCustomers">${t('navCustomers')}</button></div>
    </div>`;
}

/* ---------- CSV export ---------- */
function csv(rows) {
  return '﻿' + rows.map(r => r.map(v => {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n');
}
function exportCsv(kind) {
  const r = repRange();
  const tag = r.label.replace(/[^\wऀ-ॿ-]+/g, '-');
  let rows, name;
  if (kind === 'sales') {
    rows = [['Date', 'Time', 'Customer', 'Phone', 'Items', 'Discount', 'Total', 'Paid', 'Due', 'Mode']];
    for (const s of db.sales.filter(s => s.ts >= r.a && s.ts < r.b).sort((a, b) => a.ts - b.ts)) {
      const c = customer(s.customerId);
      rows.push([dayKey(s.ts), inputTime(s.ts), custName(s), c ? c.phone : '', s.items.map(i => i.name + (i.qty > 1 ? ' x' + i.qty : '')).join('; '),
        s.discount || 0, s.total, s.paid, round2(s.total - s.paid), s.paid < s.total ? 'Pending' : (s.payMode === 'upi' ? 'UPI' : 'Cash')]);
    }
    name = `sales-${tag}.csv`;
  } else if (kind === 'expenses') {
    rows = [['Date', 'Category', 'Amount', 'Note']];
    for (const e of db.expenses.filter(e => e.ts >= r.a && e.ts < r.b).sort((a, b) => a.ts - b.ts))
      rows.push([dayKey(e.ts), e.cat, e.amount, e.note || '']);
    name = `expenses-${tag}.csv`;
  } else {
    rows = [['Name', 'Phone', 'Visits', 'Total spent', 'Due', 'Last visit', 'Notes']];
    for (const c of db.customers) { const st = customerStats(c.id);
      rows.push([c.name, c.phone || '', st.visits, st.spent, st.due, st.last ? dayKey(st.last) : '', c.notes || '']); }
    name = 'customers.csv';
  }
  shareFile(name, 'text/csv', csv(rows), name);
}

/* ---------- More ---------- */
function renderMore() {
  setHeader(t('navMore'), '', false);
  const items = [
    ['services', '💇', t('servicesPrices'), t('servicesCount', { n: db.services.length })],
    ['products', '🧴', t('productsStock'), lowStock().length ? t('lowStockBanner', { n: lowStock().length }) : t('productsCount', { n: db.products.length })],
    ['expenses', '➖', t('allExpenses'), ''],
    ['packages', '🎁', t('packages'), t('packagesHint')],
    ['backup', '☁️', t('backupRestore'), db.settings.lastBackup ? t('lastBackup') + ': ' + fmtDate(db.settings.lastBackup) : t('neverBackedUp')],
    ['settings', '⚙️', t('settings'), t('settingsHint')],
    ['help', '❓', t('help'), '']
  ];
  $('#view').innerHTML = `<div class="card" style="padding:0 14px">${items.map(([v, ic, n, m]) => `<div class="row tap" data-a="goto" data-v="${v}">
    <span style="font-size:1.4rem;width:32px">${ic}</span><div class="grow"><div class="name">${esc(n)}</div>${m ? `<div class="meta">${esc(m)}</div>` : ''}</div><span class="muted">›</span></div>`).join('')}</div>
    <p class="center small muted">Parlour Diary v1.0 · ${t('dataOnPhone')}</p>`;
}

function renderServices() {
  setHeader(t('servicesPrices'), '', true);
  const groups = {};
  for (const s of db.services) (groups[s.cat || t('other')] = groups[s.cat || t('other')] || []).push(s);
  $('#view').innerHTML = `<button class="btn primary block" style="margin-bottom:12px" data-a="serviceForm">＋ ${t('addService')}</button>
    ${Object.keys(groups).map(g => `<div class="sec-title">${esc(g)}</div><div class="card" style="padding:0 14px">${groups[g].map(s => `<div class="row tap" data-a="serviceForm" data-id="${s.id}">
      <div class="grow"><div class="name">${esc(s.name)}</div></div><div class="amt">${money(s.price)}</div><span class="muted">›</span></div>`).join('')}</div>`).join('') || `<div class="empty">${t('noServices')}</div>`}`;
}
function serviceForm(id) {
  const s = id ? byId(db.services, id) : {};
  const cats = [...new Set(db.services.map(x => x.cat).filter(Boolean))];
  openSheet(`<h3>${id ? t('editService') : t('addService')}</h3>
    <label class="f"><span>${t('serviceName')} *</span><input class="in" id="sName" value="${esc(s.name)}" autofocus></label>
    <label class="f"><span>${t('price')} (₹) *</span><input class="in amount" id="sPrice" type="number" inputmode="decimal" value="${esc(s.price)}"></label>
    <label class="f"><span>${t('category')}</span><input class="in" id="sCat" list="catList" value="${esc(s.cat)}">
      <datalist id="catList">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
    <button class="btn primary block" data-a="saveService" data-id="${id || ''}">${t('save')}</button>
    ${id ? `<button class="btn danger block mt" data-a="deleteService" data-id="${id}">🗑 ${t('delete')}</button>` : ''}`);
}

function renderProducts() {
  setHeader(t('productsStock'), '', true);
  const list = db.products.slice().sort((a, b) => (a.stock <= (a.low || 0) ? 0 : 1) - (b.stock <= (b.low || 0) ? 0 : 1) || a.name.localeCompare(b.name));
  const stockValue = db.products.reduce((a, p) => a + Math.max(0, p.stock) * (p.cost || 0), 0);
  $('#view').innerHTML = `<div class="btn-row" style="margin-bottom:12px"><button class="btn primary" data-a="productForm">＋ ${t('addProduct')}</button>
    <button class="btn" data-a="scanProducts">📷 ${t('scanBarcode')}</button></div>
    ${db.products.length ? `<button class="btn block" style="margin-bottom:12px" data-a="goto" data-v="stockHistory">🕘 ${t('stockHistory')}: ${t('allProducts')}</button>` : ''}
    ${db.products.length ? `<div class="tiles two"><div class="tile"><div class="lbl">${t('productsCount', { n: db.products.length })}</div><div class="val">${db.products.reduce((a, p) => a + Math.max(0, p.stock), 0)} ${t('units')}</div></div>
      <div class="tile"><div class="lbl">${t('stockValue')}</div><div class="val">${money(stockValue)}</div></div></div>` : ''}
    <div class="card" style="padding:0 14px">${list.length ? list.map(p => `<div class="row">
      <div class="grow tap" data-a="viewProduct" data-id="${p.id}"><div class="name">${esc(p.name)}${p.barcode ? ' <span class="small muted">▮▯▮</span>' : ''}</div>
      <div class="meta">${t('cost')} ${money(p.cost || 0)} → ${t('sell')} ${money(p.price)} · ${t('profitPerPiece')} <b style="color:${p.price - (p.cost || 0) < 0 ? 'var(--bad)' : 'var(--good)'}">${money(p.price - (p.cost || 0))}</b></div></div>
      <span class="badge ${p.stock <= (p.low || 0) ? 'due' : 'ok'}">${p.stock} ${t('left')}</span>
      <button class="btn small" data-a="restock" data-id="${p.id}">＋ ${t('stock')}</button></div>`).join('') : `<div class="empty">${t('noProducts')}</div>`}</div>`;
}
function productForm(id, barcode) {
  const p = id ? byId(db.products, id) : { low: 2, barcode: barcode || '' };
  openSheet(`<h3>${id ? t('editProduct') : t('addProduct')}</h3>
    <label class="f"><span>${t('productName')} *</span><input class="in" id="pName" value="${esc(p.name)}" autofocus></label>
    <label class="f"><span>${t('barcode')}</span><div style="display:flex;gap:8px">
      <input class="in" id="pBarcode" value="${esc(p.barcode)}" placeholder="${t('barcodePh')}" inputmode="numeric">
      <button class="btn" data-a="scanIntoForm">📷</button></div></label>
    <div class="two-col">
      <label class="f"><span>${t('costPrice')} (₹)</span><input class="in" id="pCost" type="number" inputmode="decimal" value="${esc(p.cost)}" data-in="pMargin"></label>
      <label class="f"><span>${t('sellPrice')} (₹) *</span><input class="in" id="pPrice" type="number" inputmode="decimal" value="${esc(p.price)}" data-in="pMargin"></label>
    </div>
    <div id="pMargin" class="banner" style="background:var(--good-soft);color:var(--good);margin-top:-4px">${marginText(p.cost, p.price)}</div>
    <div class="two-col">
      <label class="f"><span>${t('inStock')}</span><input class="in" id="pStock" type="number" inputmode="decimal" value="${esc(p.stock == null ? '' : p.stock)}"></label>
      <label class="f"><span>${t('lowAlertAt')}</span><input class="in" id="pLow" type="number" inputmode="decimal" value="${esc(p.low)}"></label>
    </div>
    <button class="btn primary block" data-a="saveProduct" data-id="${id || ''}">${t('save')}</button>
    ${id ? `<button class="btn danger block mt" data-a="deleteProduct" data-id="${id}">🗑 ${t('delete')}</button>` : ''}`);
}
function marginText(cost, price) {
  cost = num(cost); price = num(price);
  if (!price) return t('marginHint');
  const m = price - cost;
  return `${t('profitPerPiece')}: <b>${money(m)}</b>${cost ? ` (${Math.round(m / cost * 100)}%)` : ''}`;
}
function moveRow(m, showName) {
  const p = byId(db.products, m.pid);
  const icon = { sale: '🛒', restock: '📦', adjust: '✏️', opening: '🆕' }[m.kind] || '•';
  const title = m.kind === 'sale' ? t('soldTo', { n: m.who }) : m.kind === 'restock' ? t('restocked') : m.kind === 'opening' ? t('openingStock') : t('stockCorrected');
  const meta = m.kind === 'sale' ? `${money(m.price)}${-m.qty > 1 ? ' × ' + (-m.qty) : ''} · <span style="color:${m.profit < 0 ? 'var(--bad)' : 'var(--good)'}">${t('profit')} ${money(m.profit)}</span>`
    : m.kind === 'restock' && m.cost ? t('paidAmt', { a: money(m.cost) }) : (m.note ? esc(m.note) : '');
  return `<div class="row tap" data-a="${m.kind === 'sale' ? 'viewSale' : 'viewStockLog'}" data-id="${m.saleId || m.logId}">
    <span style="font-size:1.2rem;width:26px">${icon}</span>
    <div class="grow"><div class="name">${showName && p ? esc(p.name) + ' · ' : ''}${esc(title)}</div>
    <div class="meta">${fmtDateShort(m.ts)} ${fmtTime(m.ts)}${meta ? ' · ' + meta : ''}</div></div>
    <div style="text-align:right"><div class="amt ${m.qty < 0 ? 'minus' : 'plus'}">${m.qty > 0 ? '+' : '−'}${Math.abs(m.qty)}</div>
    <div class="small muted">${t('leftAfter', { n: m.after })}</div></div></div>`;
}
function renderProduct() {
  const p = byId(db.products, ui.params.id);
  if (!p) { back(); return; }
  setHeader(p.name, p.barcode ? '▮▯▮ ' + p.barcode : '', true);
  const { moves, earlier } = stockMoves(p.id);
  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
  const month = moves.filter(m => m.kind === 'sale' && m.ts >= m0.getTime());
  const soldQty = month.reduce((a, m) => a - m.qty, 0), profit = month.reduce((a, m) => a + m.profit, 0);
  const hasOpening = moves.some(m => m.kind === 'opening');
  $('#view').innerHTML = `
    <div class="tiles">
      <div class="tile ${p.stock <= (p.low || 0) ? '' : 'hero'}" style="${p.stock <= (p.low || 0) ? 'background:var(--bad-soft);border-color:#F0C9C5' : ''}"><div class="lbl">${t('inStockLbl')}</div><div class="val">${p.stock}</div></div>
      <div class="tile"><div class="lbl">${t('soldThisMonth')}</div><div class="val">${soldQty}</div></div>
      <div class="tile"><div class="lbl">${t('profitThisMonth')}</div><div class="val" style="color:${profit < 0 ? 'var(--bad)' : 'var(--good)'}">${money(profit)}</div></div>
    </div>
    <div class="card small">${t('cost')} ${money(p.cost || 0)} → ${t('sell')} ${money(p.price)} · ${t('profitPerPiece')} <b style="color:var(--good)">${money(p.price - (p.cost || 0))}</b></div>
    <div class="btn-row" style="margin-bottom:4px"><button class="btn primary" data-a="restock" data-id="${p.id}">＋ ${t('addStock')}</button>
      <button class="btn" data-a="productForm" data-id="${p.id}">✏️ ${t('edit')}</button></div>
    <div class="sec-title">🕘 ${t('stockHistory')}</div>
    <div class="card" style="padding:0 14px">${moves.map(m => moveRow(m)).join('')}
      ${!hasOpening && (earlier[p.id] || !moves.length) ? `<div class="row"><span style="font-size:1.2rem;width:26px">📋</span><div class="grow"><div class="name">${t('startingStock')}</div></div><div class="amt">${moves.length ? earlier[p.id] : p.stock}</div></div>` : ''}
      ${!moves.length ? `<div class="empty">${t('noStockHistory')}</div>` : ''}</div>`;
}
function renderStockHistory() {
  setHeader(t('stockHistory'), t('allProducts'), true);
  const moves = stockMoves(null).moves.filter(m => byId(db.products, m.pid)).slice(0, 300);
  $('#view').innerHTML = `<div class="card" style="padding:0 14px">${moves.length ? moves.map(m => moveRow(m, true)).join('') : `<div class="empty">${t('noStockHistory')}</div>`}</div>`;
}
function viewStockLogSheet(id) {
  const l = byId(db.stockLog, id); if (!l) return;
  const title = l.type === 'restock' ? t('restocked') : l.type === 'opening' ? t('openingStock') : t('stockCorrected');
  openSheet(`<h3>${esc(l.productName)}: ${esc(title)}</h3>
    <div class="card"><div><b>${l.qty > 0 ? '+' : '−'}${Math.abs(l.qty)}</b> · ${fmtDate(l.ts)} ${fmtTime(l.ts)}</div>
      ${l.cost ? `<div class="mt">${t('paidAmt', { a: money(l.cost) })}${l.expenseId ? ' · ' + t('inExpenses') : ''}</div>` : ''}
      ${l.note ? `<div class="mt muted">${esc(l.note)}</div>` : ''}</div>
    <button class="btn danger block" data-a="deleteStockLog" data-id="${l.id}">🗑 ${t('delete')}</button>
    <p class="small muted">${t('deleteStockEntryNote')}</p>`);
}
function restockForm(id) {
  const p = byId(db.products, id);
  openSheet(`<h3>${t('addStock')}: ${esc(p.name)}</h3>
    <label class="f"><span>${t('qtyBought')} *</span><input class="in amount" id="rQty" type="number" inputmode="decimal" autofocus data-in="rQty" data-cost="${p.cost || 0}"></label>
    <label class="f"><span>${t('totalPaid')} (₹)</span><input class="in" id="rCost" type="number" inputmode="decimal"></label>
    <label class="check"><input type="checkbox" id="rExp" checked> ${t('addToExpenses')}</label>
    <button class="btn primary block" data-a="saveRestock" data-id="${id}">${t('save')}</button>`);
}

function renderExpensesView() {
  const d = new Date(ui.expMonth);
  const a = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), b = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  const list = db.expenses.filter(e => e.ts >= a && e.ts < b).sort((x, y) => y.ts - x.ts);
  const total = list.reduce((x, e) => x + e.amount, 0);
  setHeader(t('allExpenses'), '', true);
  $('#view').innerHTML = `<div class="period"><button class="nav-arrow" data-a="expMonth" data-d="-1">‹</button>
    <div class="lbl">${new Date(a).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</div>
    <button class="nav-arrow" data-a="expMonth" data-d="1">›</button></div>
    <div class="tiles two"><div class="tile"><div class="lbl">${t('total')}</div><div class="val">${money(total)}</div></div>
    <div class="tile"><div class="lbl">${t('entries')}</div><div class="val">${list.length}</div></div></div>
    <button class="btn primary block" style="margin-bottom:12px" data-a="addExpense">＋ ${t('addExpense')}</button>
    <div class="card" style="padding:0 14px">${list.length ? list.map(e => expenseRow(e, true)).join('') : `<div class="empty">${t('noExpenses')}</div>`}</div>`;
}
function expenseForm(id) {
  const e = id ? byId(db.expenses, id) : { cat: db.expenseCats[0] || '', ts: Date.now() };
  openSheet(`<h3>${id ? t('editExpense') : t('addExpense')}</h3>
    <label class="f"><span>${t('amount')} (₹) *</span><input class="in amount" id="eAmt" type="number" inputmode="decimal" value="${esc(e.amount)}" autofocus></label>
    <label class="f"><span>${t('category')}</span><div class="chips" id="eCats">${db.expenseCats.map(c => `<button class="chip ${c === e.cat ? 'on' : ''}" data-a="pickChip" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div></label>
    <div class="two-col">
      <label class="f"><span>${t('date')}</span><input class="in" id="eDate" type="date" value="${inputDate(e.ts)}"></label>
      <label class="f"><span>${t('note')}</span><input class="in" id="eNote" value="${esc(e.note)}"></label>
    </div>
    <button class="btn primary block" data-a="saveExpense" data-id="${id || ''}">${t('save')}</button>
    ${id ? `<button class="btn danger block mt" data-a="deleteExpense" data-id="${id}">🗑 ${t('delete')}</button>` : ''}`);
}

function renderPackages() {
  setHeader(t('packages'), '', true);
  const active = db.custPackages.filter(p => p.used < p.sessions);
  $('#view').innerHTML = `<p class="small muted">${t('packagesExplain')}</p>
    <button class="btn primary block" style="margin-bottom:12px" data-a="packageForm">＋ ${t('addPackage')}</button>
    <div class="card" style="padding:0 14px">${db.packageTypes.length ? db.packageTypes.map(p => `<div class="row tap" data-a="packageForm" data-id="${p.id}">
      <div class="grow"><div class="name">${esc(p.name)}</div><div class="meta">${p.sessions} ${t('sessions')}</div></div><div class="amt">${money(p.price)}</div><span class="muted">›</span></div>`).join('') : `<div class="empty">${t('noPackages')}</div>`}</div>
    <div class="sec-title">${t('activeCustPackages')}</div>
    <div class="card" style="padding:0 14px">${active.length ? active.map(p => { const c = customer(p.customerId); return `<div class="row tap" data-a="viewCustomer" data-id="${p.customerId}">
      <div class="grow"><div class="name">${esc(c ? c.name : '?')}</div><div class="meta">${esc(p.name)}</div></div><span class="badge soft">${t('sessionsLeft', { n: p.sessions - p.used })}</span></div>`; }).join('') : `<div class="empty">—</div>`}</div>`;
}
function packageForm(id) {
  const p = id ? byId(db.packageTypes, id) : { sessions: 5 };
  openSheet(`<h3>${id ? t('editPackage') : t('addPackage')}</h3>
    <label class="f"><span>${t('packageName')} *</span><input class="in" id="kName" value="${esc(p.name)}" placeholder="${t('packageNamePh')}" autofocus></label>
    <div class="two-col">
      <label class="f"><span>${t('sessions')} *</span><input class="in" id="kSessions" type="number" inputmode="numeric" value="${esc(p.sessions)}"></label>
      <label class="f"><span>${t('price')} (₹) *</span><input class="in" id="kPrice" type="number" inputmode="decimal" value="${esc(p.price)}"></label>
    </div>
    <button class="btn primary block" data-a="savePackage" data-id="${id || ''}">${t('save')}</button>
    ${id ? `<button class="btn danger block mt" data-a="deletePackage" data-id="${id}">🗑 ${t('delete')}</button>` : ''}`);
}

function renderBackup() {
  setHeader(t('backupRestore'), '', true);
  const snaps = NATIVE ? JSON.parse(Android.listSnapshots() || '[]') : [];
  $('#view').innerHTML = `
    <div class="card"><h2>☁️ ${t('backupNowTitle')}</h2>
      <p class="small" style="margin-top:0">${db.settings.lastBackup ? t('lastBackup') + ': <b>' + fmtDate(db.settings.lastBackup) + ' ' + fmtTime(db.settings.lastBackup) + '</b>' : t('neverBackedUp')}</p>
      <p class="small muted">${t('backupExplain')}</p>
      <button class="btn wa block" data-a="shareBackup">💬 ${t('shareBackup')}</button>
      <button class="btn block mt" data-a="saveBackup">💾 ${t('saveBackupFile')}</button>
    </div>
    <div class="card"><h2>♻️ ${t('restore')}</h2>
      <p class="small muted" style="margin-top:0">${t('restoreExplain')}</p>
      <button class="btn block" data-a="restoreFile">📂 ${t('restoreFromFile')}</button>
    </div>
    <div class="card"><h2>🗓 ${t('autoCopies')}</h2>
      <p class="small muted" style="margin-top:0">${t('autoCopiesExplain')}</p>
      ${snaps.length ? snaps.map(n => `<div class="row"><div class="grow">${esc(n.replace('diary-', '').replace('.json', ''))}</div><button class="btn small" data-a="restoreSnap" data-v="${esc(n)}">${t('restore')}</button></div>`).join('') : `<div class="empty">—</div>`}
    </div>
    <div class="card"><h2>🔒 ${t('googleBackup')}</h2><p class="small muted" style="margin:0">${t('googleBackupExplain')}</p></div>`;
}
function backupJson() { return JSON.stringify(db); }
function backupName() { return `parlour-diary-backup-${dayKey(Date.now())}.json`; }
function markBackedUp() { db.settings.lastBackup = Date.now(); save(); }

function restoreFrom(text) {
  if (!text) return;
  let d;
  try { d = JSON.parse(text); } catch (e) { toast(t('badBackup')); return; }
  if (!d || !Array.isArray(d.sales) || !d.settings) { toast(t('badBackup')); return; }
  confirmBox(t('restoreConfirm', { s: d.sales.length, c: (d.customers || []).length }), () => {
    flushSave();
    db = migrate(d);
    db.settings.setupDone = true;
    save(); flushSave();
    ui.stack = []; ui.view = 'home';
    closeSheet(); render();
    toast(t('restored'));
  }, t('restore'));
}

function renderSettings() {
  setHeader(t('settings'), '', true);
  const s = db.settings;
  $('#view').innerHTML = `
    <div class="card"><label class="f"><span>${t('language')}</span>
      <div class="seg"><button data-a="setLang" data-v="en" class="${s.lang === 'en' ? 'on' : ''}">English</button>
      <button data-a="setLang" data-v="hi" class="${s.lang === 'hi' ? 'on' : ''}">हिंदी</button></div></label>
      <label class="check"><input type="checkbox" data-a="toggleBig" ${s.big ? 'checked' : ''}> ${t('bigText')}</label>
    </div>
    <div class="card"><label class="f"><span>${t('shopName')}</span><input class="in" id="stShop" value="${esc(s.shop)}"></label>
      <button class="btn block" data-a="saveShop">${t('save')}</button></div>
    <div class="card"><h2>🔔 ${t('notifTitle')}</h2>
      ${canNotify() && s.lowNotify && !notifAllowed() ? `<div class="banner bad"><div class="grow">${t('notifBlocked')}</div><button class="btn small" data-a="allowNotif">${t('allow')}</button></div>` : ''}
      <label class="check"><input type="checkbox" data-a="toggleLowNotify" ${s.lowNotify ? 'checked' : ''}> ${t('notifInstant')}</label>
      <label class="check"><input type="checkbox" data-a="toggleDailyNotify" ${s.dailyNotify ? 'checked' : ''} ${s.lowNotify ? '' : 'disabled'}> ${t('notifDaily')}</label>
      <label class="f" style="margin-left:32px"><span>${t('at')}</span><select class="in" id="stHour" data-in="dailyHour" ${s.lowNotify && s.dailyNotify ? '' : 'disabled'}>
        ${[7, 8, 9, 10, 11, 12, 13, 17, 18, 19, 20, 21].map(h => `<option value="${h}" ${h === (s.dailyHour || 10) ? 'selected' : ''}>${new Date(2000, 0, 1, h).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })}</option>`).join('')}</select></label>
      <p class="small muted" style="margin-top:0">${t('notifHint')}</p>
      ${canNotify() ? `<button class="btn block" data-a="testNotif">${t('testNotif')}</button>` : ''}</div>
    <div class="card"><h2>🔐 ${t('pinLock')}</h2>
      <p class="small muted" style="margin-top:0">${s.pin ? t('pinOn') : t('pinOff')}</p>
      <div class="btn-row"><button class="btn" data-a="setPin">${s.pin ? t('changePin') : t('setPin')}</button>
      ${s.pin ? `<button class="btn danger" data-a="removePin">${t('removePin')}</button>` : ''}</div></div>
    <div class="card"><h2>➖ ${t('expenseCats')}</h2>
      <div class="chips" style="margin-bottom:10px">${db.expenseCats.map((c, i) => `<button class="chip" data-a="removeCat" data-i="${i}">${esc(c)} ✕</button>`).join('')}</div>
      <div style="display:flex;gap:8px"><input class="in" id="newCat" placeholder="${t('newCategory')}"><button class="btn" data-a="addCat">＋</button></div></div>`;
}

function renderHelp() {
  setHeader(t('help'), '', true);
  $('#view').innerHTML = `<div class="card help">${I18N[db.settings.lang].helpHtml || I18N.en.helpHtml}</div>`;
}

const VIEWS = {
  home: renderHome, bill: renderBill, customers: renderCustomers, customer: renderCustomer,
  appts: renderAppts, reports: renderReports, more: renderMore, services: renderServices,
  products: renderProducts, expenses: renderExpensesView, packages: renderPackages,
  backup: renderBackup, settings: renderSettings, help: renderHelp,
  product: renderProduct, stockHistory: renderStockHistory
};

/* =====================================================================
 * PIN lock
 * ===================================================================*/
let pinEntry = '', pinMode = null, pinFirst = '';
function showLock(mode) {
  pinMode = mode || 'unlock'; pinEntry = ''; pinFirst = '';
  ui.locked = pinMode === 'unlock';
  $('#lock').hidden = false;
  drawLock();
}
function drawLock(msg) {
  const title = pinMode === 'unlock' ? t('enterPin') : pinMode === 'set1' ? t('newPin') : t('confirmPin');
  $('#lock').innerHTML = `<div style="font-size:2.4rem">🌸</div><h2>${esc(msg || title)}</h2>
    <div class="dots" id="dots">${[0, 1, 2, 3].map(i => `<i class="${i < pinEntry.length ? 'f' : ''}"></i>`).join('')}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-a="pin" data-v="${n}">${n}</button>`).join('')}
      <button data-a="pin" data-v="c" style="font-size:1rem">${pinMode === 'unlock' ? '' : t('cancel')}</button>
      <button data-a="pin" data-v="0">0</button><button data-a="pin" data-v="b">⌫</button></div>`;
}
function pinKey(v) {
  if (v === 'b') { pinEntry = pinEntry.slice(0, -1); drawLock(); return; }
  if (v === 'c') { if (pinMode !== 'unlock') { $('#lock').hidden = true; } return; }
  if (pinEntry.length >= 4) return;
  pinEntry += v; drawLock();
  if (pinEntry.length < 4) return;
  setTimeout(() => {
    if (pinMode === 'unlock') {
      if (pinEntry === db.settings.pin) { ui.locked = false; $('#lock').hidden = true; }
      else { pinEntry = ''; drawLock(t('wrongPin')); $('#dots').classList.add('shake'); }
    } else if (pinMode === 'set1') { pinFirst = pinEntry; pinEntry = ''; pinMode = 'set2'; drawLock(); }
    else {
      if (pinEntry === pinFirst) { db.settings.pin = pinEntry; save(); $('#lock').hidden = true; render(); toast(t('pinSaved')); }
      else { pinEntry = ''; pinMode = 'set1'; drawLock(t('pinMismatch')); }
    }
  }, 120);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { ui.hiddenAt = Date.now(); flushSave(); }
  else if (db && db.settings.pin && !ui.locked && ui.hiddenAt && Date.now() - ui.hiddenAt > 60000) showLock('unlock');
});

/* =====================================================================
 * Actions (event delegation)
 * ===================================================================*/
const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };

const A = {
  back: () => back(),
  nav: d => go(d.v),
  goto: d => go(d.v),
  closeSheet: () => closeSheet(),
  confirmOk: () => { const f = confirmFn; confirmFn = null; closeSheet(); f && f(); },
  pin: d => pinKey(d.v),

  /* setup & settings */
  setLang: d => { if ($('#wShop')) db.settings.shop = val('wShop'); db.settings.lang = d.v; save(); render(); },
  finishSetup: () => {
    db.settings.shop = val('wShop');
    if (!db.services.length) seed(db.settings.lang);
    db.settings.setupDone = true; save(); render();
    toast(t('setupDone'));
  },
  toggleBig: () => { db.settings.big = !db.settings.big; save(); render(); },
  saveShop: () => { db.settings.shop = val('stShop'); save(); toast(t('saved')); },
  setPin: () => showLock('set1'),
  allowNotif: () => askNotifyPermission(true, render),
  toggleLowNotify: () => { db.settings.lowNotify = !db.settings.lowNotify; save(); syncDailyCheck(); if (db.settings.lowNotify) askNotifyPermission(true, render); render(); },
  toggleDailyNotify: () => { db.settings.dailyNotify = !db.settings.dailyNotify; save(); syncDailyCheck(); render(); },
  testNotif: () => askNotifyPermission(true, () => { if (notifAllowed()) Android.notify(999, t('nTestTitle'), t('nTestText')); render(); }),
  removePin: () => confirmBox(t('removePinQ'), () => { db.settings.pin = ''; save(); render(); }, t('removePin')),
  addCat: () => { const v = val('newCat'); if (v && !db.expenseCats.includes(v)) { db.expenseCats.push(v); save(); render(); } },
  removeCat: d => { const c = db.expenseCats[+d.i]; confirmBox(t('removeCatQ', { c }), () => { db.expenseCats.splice(+d.i, 1); save(); render(); }, t('remove')); },

  /* home */
  newBill: () => newBill(),
  newBillFromSheet: () => { closeSheet(); newBill(); },
  addExpense: () => expenseForm(),
  addAppt: () => apptForm(),
  quickBackup: () => go('backup'),

  /* bill */
  billTab: d => { bill.tab = d.v; renderBill(); },
  addItem: d => addItem(d.t, d.id),
  redeem: d => {
    const p = byId(db.custPackages, d.id);
    const used = bill.items.filter(i => i.type === 'redeem' && i.pkgId === p.id).reduce((a, i) => a + i.qty, 0);
    if (p.sessions - p.used - used <= 0) { toast(t('noSessionsLeft')); return; }
    const ex = bill.items.find(i => i.type === 'redeem' && i.pkgId === p.id);
    if (ex) ex.qty++; else bill.items.push({ key: uid(), type: 'redeem', pkgId: p.id, name: p.name + ' (' + t('fromPackage') + ')', price: 0, qty: 1 });
    renderBill();
  },
  qty: d => {
    const i = bill.items.findIndex(x => x.key === d.k); if (i < 0) return;
    if (d.d === 'x') bill.items.splice(i, 1);
    else { bill.items[i].qty += +d.d; if (bill.items[i].qty <= 0) bill.items.splice(i, 1); }
    renderBill();
  },
  customItem: () => openSheet(`<h3>${t('otherItem')}</h3>
    <label class="f"><span>${t('itemName')}</span><input class="in" id="ciName" autofocus placeholder="${t('itemNamePh')}"></label>
    <label class="f"><span>${t('price')} (₹)</span><input class="in amount" id="ciPrice" type="number" inputmode="decimal"></label>
    <label class="check"><input type="checkbox" id="ciSave"> ${t('saveAsService')}</label>
    <button class="btn primary block" data-a="addCustomItem">${t('add')}</button>`),
  addCustomItem: () => {
    const name = val('ciName'), price = num(val('ciPrice'));
    if (!name) { toast(t('enterName')); return; }
    if ($('#ciSave').checked) {
      const s = { id: uid(), name, price, cat: t('other') }; db.services.push(s); save();
      bill.items.push({ key: uid(), type: 'service', refId: s.id, name, price, qty: 1 });
    } else bill.items.push({ key: uid(), type: 'custom', name, price, qty: 1 });
    closeSheet(); renderBill();
  },
  payMode: d => {
    if (d.v === 'pending') bill.pending = true; else { bill.pending = false; bill.payMode = d.v; }
    renderBillFoot();
  },
  saveBill: () => saveBill(),
  pickCustomer: () => pickCustomerSheet(),
  pickCust: d => { bill.customerId = d.id; closeSheet(); renderBill(); },
  pickWalkIn: () => { bill.customerId = null; closeSheet(); renderBill(); },
  pickNewCustomer: () => {
    const name = val('pcName'), phone = val('pcPhone');
    if (!name) { toast(t('enterName')); $('#pcName').focus(); return; }
    const c = { id: uid(), name, phone, notes: '', createdAt: Date.now() };
    db.customers.push(c); save();
    bill.customerId = c.id; closeSheet(); renderBill();
  },
  viewSale: d => viewSaleSheet(d.id),
  editSale: d => editBill(byId(db.sales, d.id)),
  deleteSale: d => confirmBox(t('deleteBillQ'), () => removeWithUndo('sales', d.id, t('billDeleted'),
    s => applySale(s, -1), s => applySale(s, +1)), t('delete')),
  sendReceipt: d => { const s = byId(db.sales, d.id), c = customer(s.customerId); if (c && c.phone) whatsapp(c.phone, receiptText(s)); },

  /* customers */
  addCustomer: () => customerForm(),
  editCustomer: d => customerForm(customer(d.id)),
  saveCustomer: d => {
    const name = val('cName'); if (!name) { toast(t('enterName')); return; }
    if (d.id) { const c = customer(d.id); c.name = name; c.phone = val('cPhone'); c.notes = val('cNotes'); }
    else db.customers.push({ id: uid(), name, phone: val('cPhone'), notes: val('cNotes'), createdAt: Date.now() });
    save(); closeSheet(); render();
  },
  viewCustomer: d => { closeSheet(); go('customer', { id: d.id }); },
  deleteCustomer: d => confirmBox(t('deleteCustomerQ'), () => removeWithUndo('customers', d.id, t('deleted')), t('delete')),
  toggleDueOnly: () => { ui.custDueOnly = !ui.custDueOnly; render(); },
  billForCustomer: d => newBill({ customerId: d.id }),
  call: d => call(d.v),
  waCustomer: d => {
    const c = customer(d.id);
    openSheet(`<h3>💬 ${esc(c.name)}</h3><div class="btn-row" style="flex-direction:column">
      <button class="btn block" data-a="waMsg" data-id="${c.id}" data-v="visit">${t('msgVisit')}</button>
      <button class="btn block" data-a="waMsg" data-id="${c.id}" data-v="hello">${t('msgHello')}</button></div>`);
  },
  waMsg: d => {
    const c = customer(d.id); closeSheet();
    whatsapp(c.phone, d.v === 'visit' ? t('tplVisit', { name: c.name, shop: db.settings.shop || '' }) : t('tplHello', { name: c.name, shop: db.settings.shop || '' }));
  },
  waDue: d => { const c = customer(d.id); whatsapp(c.phone, t('tplDue', { name: c.name, shop: db.settings.shop || '', amt: money(customerStats(c.id).due) })); },
  receivePayment: d => {
    const due = customerStats(d.id).due;
    openSheet(`<h3>${t('receivePayment')}</h3>
      <label class="f"><span>${t('amount')} (₹)</span><input class="in amount" id="rpAmt" type="number" inputmode="decimal" value="${due}" autofocus></label>
      <div class="seg" id="rpMode"><button data-a="segPick" class="on" data-v="cash">💵 ${t('cash')}</button><button data-a="segPick" data-v="upi">📱 UPI</button></div>
      <button class="btn good block" data-a="savePayment" data-id="${d.id}">✓ ${t('save')}</button>`);
  },
  segPick: (d, el) => { $$('button', el.parentElement).forEach(b => b.classList.toggle('on', b === el)); },
  savePayment: d => {
    const amt = num(val('rpAmt')); if (amt <= 0) { toast(t('enterAmount')); return; }
    const mode = ($('#rpMode .on') || {}).dataset.v || 'cash';
    db.payments.push({ id: uid(), ts: Date.now(), customerId: d.id, amount: amt, mode });
    save(); closeSheet(); render(); toast(t('paymentSaved'));
  },
  viewPayment: d => {
    const p = byId(db.payments, d.id); const c = customer(p.customerId);
    openSheet(`<h3>${t('duePaid')}: ${money(p.amount)}</h3><p>${esc(c ? c.name : '')} · ${fmtDate(p.ts)} ${fmtTime(p.ts)} · ${p.mode === 'upi' ? 'UPI' : t('cash')}</p>
      <button class="btn danger block" data-a="deletePayment" data-id="${p.id}">🗑 ${t('delete')}</button>`);
  },
  deletePayment: d => removeWithUndo('payments', d.id),

  /* appointments */
  apptDay: d => { ui.apptDay = d.d === '0' ? startOfDay(Date.now()) : startOfDay(ui.apptDay + (+d.d) * DAY + DAY / 2); render(); },
  viewAppt: d => viewApptSheet(d.id),
  editAppt: d => apptForm(byId(db.appointments, d.id)),
  saveAppt: d => {
    const name = val('aName'); if (!name) { toast(t('enterName')); return; }
    const ts = parseDateTime(val('aDate'), val('aTime'));
    let phone = val('aPhone');
    let c = db.customers.find(x => x.name.toLowerCase() === name.toLowerCase() && (!phone || !x.phone || x.phone === phone));
    if (!c) { c = { id: uid(), name, phone, notes: '', createdAt: Date.now() }; db.customers.push(c); }
    else if (!c.phone && phone) c.phone = phone;
    if (!phone) phone = c.phone || '';
    if (d.id) {
      Object.assign(byId(db.appointments, d.id), { name, phone, ts, service: val('aService'), note: val('aNote'), customerId: c.id });
    } else {
      const adv = num(val('aAdvance'));
      const x = { id: uid(), name, phone, ts, service: val('aService'), note: val('aNote'), advance: adv, customerId: c.id, done: false };
      if (adv > 0) {
        const s = { id: uid(), ts: Date.now(), customerId: c.id, items: [{ type: 'advance', name: t('advance') + ': ' + (x.service || t('booking')), price: adv, qty: 1 }],
          discount: 0, total: adv, paid: adv, payMode: val('aAdvMode') || 'cash' };
        db.sales.push(s); x.advanceSaleId = s.id;
      }
      db.appointments.push(x);
    }
    save(); closeSheet(); render(); toast(t('saved'));
  },
  startApptBill: d => { const x = byId(db.appointments, d.id); closeSheet(); newBill({ customerId: x.customerId, apptId: x.id, advance: x.advance }); },
  waAppt: d => { const x = byId(db.appointments, d.id);
    whatsapp(x.phone, t('tplAppt', { name: x.name, shop: db.settings.shop || '', date: fmtWeekday(x.ts), time: fmtTime(x.ts), service: x.service || '' })); },
  deleteAppt: d => confirmBox(t('deleteApptQ'), () => removeWithUndo('appointments', d.id), t('delete')),

  /* reports */
  repPeriod: d => { ui.rep.period = d.v; ui.rep.tip = null; render(); },
  repNav: d => {
    const x = new Date(ui.rep.anchor), s = +d.d, p = ui.rep.period;
    if (p === 'day') x.setDate(x.getDate() + s); else if (p === 'week') x.setDate(x.getDate() + 7 * s);
    else if (p === 'month') { x.setDate(1); x.setMonth(x.getMonth() + s); } else x.setFullYear(x.getFullYear() + s);
    ui.rep.anchor = x.getTime(); ui.rep.tip = null; render();
  },
  repTable: () => { ui.rep.table = !ui.rep.table; render(); },
  barTip: d => { ui.rep.tip = ui.rep.tip === +d.i ? null : +d.i; render(); },
  exportSales: () => exportCsv('sales'),
  exportExpenses: () => exportCsv('expenses'),
  exportCustomers: () => exportCsv('customers'),

  /* services */
  serviceForm: d => serviceForm(d.id),
  saveService: d => {
    const name = val('sName'), price = num(val('sPrice'));
    if (!name) { toast(t('enterName')); return; }
    if (d.id) Object.assign(byId(db.services, d.id), { name, price, cat: val('sCat') });
    else db.services.push({ id: uid(), name, price, cat: val('sCat') });
    save(); closeSheet(); render();
  },
  deleteService: d => removeWithUndo('services', d.id),

  /* products */
  productForm: d => productForm(d.id),
  saveProduct: d => {
    const name = val('pName'); if (!name) { toast(t('enterName')); return; }
    const barcode = val('pBarcode');
    const dup = barcode && db.products.find(x => x.barcode === barcode && x.id !== d.id);
    if (dup) { toast(t('barcodeUsed', { n: dup.name })); return; }
    const o = { name, barcode, price: num(val('pPrice')), cost: num(val('pCost')), stock: num(val('pStock')), low: num(val('pLow')) };
    let id = d.id;
    if (id) {
      const p = byId(db.products, id), diff = round2(o.stock - p.stock);
      Object.assign(p, o);
      if (diff) logStock(id, 'adjust', diff, { note: t('changedInEdit') });
    } else {
      id = uid(); db.products.push(Object.assign({ id, createdAt: Date.now() }, o));
      if (o.stock) logStock(id, 'opening', o.stock);
      askNotifyPermission(false);
    }
    save(); closeSheet();
    if (ui.addScannedToBill && bill && ui.view === 'bill') { ui.addScannedToBill = false; addItem('product', id); toast(t('scanAdded', { n: name })); }
    else { ui.addScannedToBill = false; render(); }
  },
  deleteProduct: d => removeWithUndo('products', d.id),
  restock: d => restockForm(d.id),
  viewProduct: d => { closeSheet(); go('product', { id: d.id }); },
  viewStockLog: d => viewStockLogSheet(d.id),
  deleteStockLog: d => confirmBox(t('deleteStockEntryQ'), () => removeWithUndo('stockLog', d.id, t('deleted'),
    l => {
      const p = byId(db.products, l.productId); if (p) p.stock = round2(p.stock - l.qty);
      const i = l.expenseId ? db.expenses.findIndex(e => e.id === l.expenseId) : -1;
      l._expense = i >= 0 ? db.expenses.splice(i, 1)[0] : null;
    },
    l => {
      const p = byId(db.products, l.productId); if (p) p.stock = round2(p.stock + l.qty);
      if (l._expense) db.expenses.push(l._expense); delete l._expense;
    }), t('delete')),
  typedBarcode: () => { const v = val('tbCode'), cb = scanCb; scanCb = null; closeSheet(); cb && cb(v); },
  scanIntoForm: () => {
    const keep = { name: val('pName'), price: val('pPrice'), cost: val('pCost'), stock: val('pStock'), low: val('pLow'), id: ($('[data-a="saveProduct"]') || {}).dataset.id };
    const restore = code => {
      if (!$('#pName')) { productForm(keep.id || undefined); ['pName','pPrice','pCost','pStock','pLow'].forEach((k, i) => { $('#' + k).value = [keep.name, keep.price, keep.cost, keep.stock, keep.low][i]; }); }
      if (code && code !== '!error') $('#pBarcode').value = code; else if (code === '!error') toast(t('scanError'));
    };
    scanBarcode(restore);
  },
  scanToBill: () => scanBarcode(code => handleScan(code,
    p => { addItem('product', p.id); toast(t('scanAdded', { n: p.name }), t('scanNext'), A.scanToBill); },
    c => confirmBox(t('scanNotFound', { c }), () => { ui.addScannedToBill = true; productForm(undefined, c); }, t('addNew')))),
  scanProducts: () => scanBarcode(code => handleScan(code,
    p => openSheet(`<h3>${esc(p.name)}</h3><p>${t('inStockNow', { n: p.stock })} · ${t('sell')} ${money(p.price)}</p>
      <div class="btn-row"><button class="btn primary" data-a="restock" data-id="${p.id}">＋ ${t('addStock')}</button>
      <button class="btn" data-a="viewProduct" data-id="${p.id}">🕘 ${t('history')}</button></div>`),
    c => productForm(undefined, c))),
  saveRestock: d => {
    const p = byId(db.products, d.id), q = num(val('rQty')), cost = num(val('rCost'));
    if (q <= 0) { toast(t('enterQty')); return; }
    p.stock = round2(p.stock + q);
    if (cost > 0) p.cost = round2(cost / q);
    let expenseId = null;
    if (cost > 0 && $('#rExp').checked) {
      const cat = db.expenseCats.find(c => /product|सामान/i.test(c)) || db.expenseCats[0] || t('other');
      expenseId = uid();
      db.expenses.push({ id: expenseId, ts: Date.now(), cat, amount: cost, note: `${p.name} ×${q}` });
    }
    logStock(p.id, 'restock', q, { cost, expenseId });
    save(); closeSheet(); render(); toast(t('stockAdded'));
  },

  /* expenses */
  editExpense: d => expenseForm(d.id),
  pickChip: (d, el) => { $$('.chip', el.parentElement).forEach(b => b.classList.toggle('on', b === el)); },
  saveExpense: d => {
    const amount = num(val('eAmt')); if (amount <= 0) { toast(t('enterAmount')); return; }
    const chip = $('#eCats .chip.on');
    const cat = chip ? chip.dataset.v : (db.expenseCats[0] || t('other'));
    const date = val('eDate');
    const old = d.id ? byId(db.expenses, d.id) : null;
    const keepTime = old && dayKey(old.ts) === date;
    const ts = keepTime ? old.ts : (date === dayKey(Date.now()) ? Date.now() : parseDateTime(date, '12:00'));
    const o = { amount, cat, note: val('eNote'), ts };
    if (old) Object.assign(old, o); else db.expenses.push(Object.assign({ id: uid() }, o));
    save(); closeSheet(); render(); toast(t('saved'));
  },
  deleteExpense: d => removeWithUndo('expenses', d.id),
  expMonth: d => { const x = new Date(ui.expMonth); x.setDate(1); x.setMonth(x.getMonth() + (+d.d)); ui.expMonth = x.getTime(); render(); },

  /* packages */
  packageForm: d => packageForm(d.id),
  savePackage: d => {
    const name = val('kName'), sessions = Math.max(1, Math.round(num(val('kSessions')))), price = num(val('kPrice'));
    if (!name) { toast(t('enterName')); return; }
    if (d.id) Object.assign(byId(db.packageTypes, d.id), { name, sessions, price });
    else db.packageTypes.push({ id: uid(), name, sessions, price });
    save(); closeSheet(); render();
  },
  deletePackage: d => removeWithUndo('packageTypes', d.id),

  /* backup */
  shareBackup: () => { flushSave(); shareFile(backupName(), 'application/json', backupJson(), t('backupMsg', { d: fmtDate(Date.now()) })); markBackedUp(); setTimeout(render, 500); },
  saveBackup: () => { flushSave(); saveFile(backupName(), 'application/json', backupJson(), r => { if (r === 'ok') { markBackedUp(); render(); toast(t('backupSaved')); } }); },
  restoreFile: () => openFile(restoreFrom),
  restoreSnap: d => restoreFrom(Android.readSnapshot(d.v))
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = A[el.dataset.a];
  if (!fn) return;
  if (el.tagName !== 'INPUT') e.preventDefault();
  fn(el.dataset, el);
});

document.addEventListener('input', e => {
  const el = e.target, k = el.dataset && el.dataset.in;
  if (!k) return;
  if (k === 'billSearch') {
    bill.search = el.value;
    const pos = el.selectionStart; renderBill();
    const n = $('#billSearch'); n.focus(); n.setSelectionRange(pos, pos);
  } else if (k === 'discount') { bill.discount = el.value; renderBillFoot(); }
  else if (k === 'paidNow') { bill.paidNow = el.value; }
  else if (k === 'pcSearch') fillPickList(el.value);
  else if (k === 'custSearch') {
    ui.custSearch = el.value;
    const q = el.value.trim().toLowerCase();
    let list = db.customers.map(c => Object.assign({ c }, customerStats(c.id))).filter(x => !q || x.c.name.toLowerCase().includes(q) || (x.c.phone || '').includes(q));
    if (ui.custDueOnly) list = list.filter(x => x.due > 0);
    list.sort((a, b) => (b.last || b.c.createdAt || 0) - (a.last || a.c.createdAt || 0));
    $('#custList').innerHTML = custListHtml(list);
  } else if (k === 'apptName') {
    const c = db.customers.find(x => x.name.toLowerCase() === el.value.trim().toLowerCase());
    const ph = $('#aPhone'); if (c && c.phone && ph && !ph.value) ph.value = c.phone;
  } else if (k === 'dailyHour') {
    db.settings.dailyHour = +el.value; save(); syncDailyCheck();
  } else if (k === 'pMargin') {
    $('#pMargin').innerHTML = marginText(val('pCost'), val('pPrice'));
  } else if (k === 'rQty') {
    const c = num(el.dataset.cost), q = num(el.value), r = $('#rCost'); if (r && c) r.value = round2(c * q) || '';
  }
});

document.addEventListener('change', e => {
  if (e.target && e.target.dataset && e.target.dataset.in === 'dailyHour') { db.settings.dailyHour = +e.target.value; save(); syncDailyCheck(); }
});

// USB/Bluetooth barcode scanners type the code and press Enter
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target || e.target.id !== 'billSearch' || !bill) return;
  const p = productByBarcode(e.target.value.trim());
  if (p) { e.preventDefault(); bill.search = ''; bill.tab = 'products'; addItem('product', p.id); toast(t('scanAdded', { n: p.name })); const n = $('#billSearch'); if (n) n.focus(); }
});

// Browser testing: Escape acts like Android Back
document.addEventListener('keydown', e => { if (e.key === 'Escape') back(); });

/* =====================================================================
 * Start
 * ===================================================================*/
db = loadDb();
render();
if (db.settings.pin && db.settings.setupDone) showLock('unlock');
if (db.settings.setupDone) {
  syncDailyCheck();
  if (db.products.length) setTimeout(() => askNotifyPermission(false), 800);
  const target = NATIVE && Android.getLaunchTarget ? Android.getLaunchTarget() : '';
  if (target) openScreen(target);
}
