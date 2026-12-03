// @ts-nocheck
// Mesin dashboard: polling /api/snapshot, globe, grafik, feed, milestone. Dijalankan sekali di browser.
const DEFAULT_MS = { mode: "step", step: 1e6 };
const POLL_MS = 5000;
const TZ = "Asia/Jakarta";

export function startDashboard(): () => void {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n) => Math.round(n).toLocaleString("id-ID");
  const rpk = (n) => (n >= 1e6 ? "Rp" + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(".", ",") + "jt" : "Rp" + Math.round(n / 1e3) + "rb");
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let alive = true;
  const timers = [];

  const S = { rev: 0, shown: 0, paid: 0, created: 0, createdPaid: 0, pend: 0, today: new Array(96).fill(0), yday: new Array(96).fill(0),
    feed: [], ms: -1, day: null, dayStart: Date.now(), seen: new Set(), first: true, msCfg: DEFAULT_MS, lastMs: 0, sound: (() => { try { return localStorage.getItem("omzet_sound") !== "0"; } catch { return true; } })(), pings: [], marks: [] };
  const nowMs = () => (S.sim ? S.simT : Date.now());
  // tanggal (YYYY-MM-DD) ↔ teks, aman dari selisih zona waktu
  const ymd = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
  const dOf = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
  const fmtD = (k, o) => dOf(k).toLocaleDateString("id-ID", { timeZone: "UTC", ...o });
  const todayKey = () => ymd(Date.now());
  const simDay = () => (S.sim ? S.simDate : null);
  const dayWord = () => { const k = simDay(); return !k || k === todayKey() ? "hari ini" : fmtD(k, { day: "numeric", month: "short" }); };
  const setDayLabels = () => {
    const w = dayWord();
    $("revLabel").textContent = "Omzet dibayar " + w;
    $("brandSub").textContent = "Omzet semua toko · " + w;
    const k = simDay() || todayKey();
    $("dateTxt").textContent = fmtD(k, { weekday: "long", day: "numeric", month: "short", year: "numeric" });
  };
  const minuteNow = () => Math.max(0, (nowMs() - S.dayStart) / 60000);

  /* ---------- milestone: kelipatan atau daftar sendiri ---------- */
  const msList = (cfg) => (cfg.mode === "list" ? [...(cfg.values || [])].map(Number).filter((x) => x > 0).sort((a, b) => a - b) : null);
  function msBelow(rev, cfg = S.msCfg) {
    const l = msList(cfg);
    if (l) { let h = 0; for (const x of l) if (x <= rev) h = x; return h; }
    const st = Number(cfg.step) || 1e6; return Math.floor(rev / st) * st;
  }
  function msAbove(rev, cfg = S.msCfg) {
    const l = msList(cfg);
    if (l) return l.find((x) => x > rev) ?? null;
    const st = Number(cfg.step) || 1e6; return (Math.floor(rev / st) + 1) * st;
  }
  function msNext(rev, n, cfg) { const out = []; let r = rev; for (let i = 0; i < n; i++) { const x = msAbove(r, cfg); if (x == null) break; out.push(x); r = x; } return out; }

  /* ---------- angka ---------- */
  function stats() {
    $("sPaid").textContent = fmt(S.paid);
    $("sAov").textContent = rpk(S.paid ? S.rev / S.paid : 0);
    $("sPend").textContent = fmt(S.pend);
    $("sCr").textContent = (S.created ? Math.round((S.createdPaid / S.created) * 100) : 0) + "%";
    $("pendTxt").innerHTML = "<b>" + fmt(S.pend) + " order</b> sudah dibuat tapi belum dibayar";
    $("feedCount").textContent = fmt(S.paid) + " " + dayWord();
    const nx = msAbove(S.rev), pv = msBelow(S.rev);
    if (nx) {
      $("goalTxt").innerHTML = "Milestone berikutnya <b>Rp" + fmt(nx) + "</b> · kurang " + esc(rpk(nx - S.rev));
      $("goalBar").style.width = Math.min(100, ((S.rev - pv) / (nx - pv)) * 100) + "%";
    }
  }
  function tick() {
    if (!alive) return;
    S.shown += (S.rev - S.shown) * 0.08;
    if (Math.abs(S.rev - S.shown) < 1) S.shown = S.rev;
    $("rev").innerHTML = "<small>Rp</small>" + fmt(S.shown);
    requestAnimationFrame(tick);
  }
  const clock = () => { $("clock").textContent = new Date(nowMs()).toLocaleTimeString("id-ID", { timeZone: TZ }); setDayLabels(); };
  timers.push(setInterval(clock, 1000)); clock();

  /* ---------- feed (identitas & lokasi pembeli sengaja disamarkan) ---------- */
  const filler = (n) => Array.from({ length: n }, () => pick("abcdeghiklmnoprstuw")).join("");
  const ago = (iso) => {
    const x = Math.max(0, nowMs() - new Date(iso).getTime()) / 60000;
    if (S.sim) return new Date(iso).toLocaleTimeString("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }); // simulasi: jam bayar asli
    return x < 1 ? "baru saja" : x < 60 ? Math.floor(x) + " mnt lalu" : new Date(iso).toLocaleTimeString("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  };
  const liHTML = (o, isNew) => `<li${isNew ? ' class="new"' : ""}><span class="src" title="Scalev"><img src="/scalev.png" alt="Scalev"></span><div><b><span class="blur" aria-hidden="true">${filler(7 + Math.floor(Math.random() * 6))} · ${filler(5 + Math.floor(Math.random() * 5))}</span></b><span><span class="blur" aria-hidden="true">${filler(12 + Math.floor(Math.random() * 10))} · ${filler(4 + Math.floor(Math.random() * 4))}</span></span></div><em>+${esc(rpk(Number(o.amount) || 0))}<small data-t="${esc(o.paid_at)}">${esc(ago(o.paid_at))}</small></em></li>`;
  function renderFeed(list) {
    const ul = $("list");
    ul.innerHTML = list.length ? list.map((o) => liHTML(o, false)).join("") : '<div class="empty">Belum ada order dibayar hari ini. Order baru akan muncul di sini otomatis.</div>';
  }
  function prependFeed(o) {
    const ul = $("list");
    ul.querySelector(".empty")?.remove();
    ul.insertAdjacentHTML("afterbegin", liHTML(o, true));
    while (ul.children.length > 50) ul.lastElementChild.remove();
  }
  timers.push(setInterval(() => { document.querySelectorAll("small[data-t]").forEach((s) => (s.textContent = ago(s.dataset.t))); chart(); }, 15000));

  /* ---------- grafik ---------- */
  const svg = $("chart");
  function chart() {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return;
    const pad = { l: W < 520 ? 8 : 52, r: 10, t: 10, b: W < 520 ? 8 : 24 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const cum = (a) => { let s = 0; return a.map((v) => (s += Number(v) || 0)); };
    const tc = cum(S.today), yc = cum(S.yday), now = Math.min(95, Math.floor(minuteNow() / 15));
    const max = Math.max(yc[95], S.rev, 1e5) * 1.1, X = (i) => pad.l + ((i + 1) / 96) * iw, Y = (v) => pad.t + ih - (v / max) * ih;
    const yp = yc.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
    const tp = tc.slice(0, now + 1).map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(i === now ? S.rev : v).toFixed(1)}`).join("");
    let g = "";
    if (W >= 520) {
      for (const f of [0.33, 0.66, 1]) { const v = (max / 1.1) * f; g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#1b2236"/><text x="${pad.l - 8}" y="${Y(v) + 4}" fill="#8a93ab" font-size="12" text-anchor="end">${rpk(v)}</text>`; }
      for (const h of [0, 6, 12, 18, 24]) g += `<text x="${pad.l + (h / 24) * iw}" y="${H - 4}" fill="#8a93ab" font-size="12" text-anchor="${h ? (h === 24 ? "end" : "middle") : "start"}">${String(h).padStart(2, "0")}:00</text>`;
    }
    svg.innerHTML = `<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc24b" stop-opacity=".38"/><stop offset="1" stop-color="#ffc24b" stop-opacity="0"/></linearGradient></defs>${g}
    <path d="${yp}" fill="none" stroke="#56607a" stroke-width="2" stroke-dasharray="5 5"/>
    <path d="${tp}L${X(now)},${Y(0)}L${X(0)},${Y(0)}Z" fill="url(#ga)"/><path d="${tp}" fill="none" stroke="#ffc24b" stroke-width="2.5"/>
    <circle cx="${X(now)}" cy="${Y(S.rev)}" r="5" fill="#ffc24b"><animate attributeName="r" values="4;8;4" dur="1.6s" repeatCount="indefinite"/></circle>`;
  }
  const roC = new ResizeObserver(chart); roC.observe(svg);

  /* ---------- globe ---------- */
  const POLYS = [[1, [[95.3, 5.6], [97.5, 5.2], [100.4, 2.2], [103.8, -1], [106, -3.2], [105.8, -5.9], [104.5, -5.9], [102.3, -4], [100.3, -1], [98.7, 1.7], [96, 3.7]]],
    [1, [[105.2, -6.8], [106, -5.9], [108.3, -6.2], [110.4, -6.9], [112.6, -6.9], [114.4, -7.7], [114.6, -8.7], [112, -8.4], [109, -7.8], [106.4, -7.4]]],
    [1, [[114.5, -8.1], [119, -8.3], [122.9, -8.2], [125.1, -8.4], [127.2, -8.3], [125, -9.4], [123.5, -10.4], [121, -9], [118, -9], [115.2, -8.9]]],
    [1, [[109, 1.5], [109.6, -0.9], [110.2, -2.9], [111.8, -3.5], [114.5, -4], [116, -3.3], [116.6, -1], [117.6, 0.8], [118.9, 1], [117.8, 4.2], [119.2, 5.3], [117, 7], [115.5, 5.3], [113.9, 4.5], [111.4, 2.6], [110, 1.8]]],
    [1, [[119.4, -5.6], [120.5, -5.6], [120.4, -3], [121.3, -4.8], [122.8, -4.6], [121.7, -1.9], [123.3, -0.9], [121, -1.1], [121.6, 0.5], [124.3, 0.4], [125.2, 1.6], [124, 0.9], [120.6, 0.8], [120, -0.4], [119.4, -2], [118.8, -3]]],
    [1, [[131, -1.4], [133, -0.7], [135, -3.3], [137.8, -1.5], [141, -2.6], [141, -9.1], [138.5, -8.4], [137.6, -5.3], [134.2, -4], [132.3, -2.9]]],
    [1, [[127.5, 1.9], [128.6, 1.5], [128, -0.6], [127.3, -0.2]]], [1, [[128, -3], [130.8, -3.3], [130.5, -3.8], [128.2, -3.6]]],
    [0, [[141, -2.6], [145.7, -5], [147.5, -6.2], [150.2, -10.5], [147, -10.1], [143.2, -9], [141, -9.1]]],
    [0, [[100.2, 6.4], [103.4, 4.4], [104.2, 1.4], [103.4, 1.3], [101.3, 2.8], [100.3, 5], [98.5, 8], [98.2, 10.5], [98.8, 16.5], [97, 18], [94.5, 16.5], [94, 19.5], [92, 21.5], [96, 28], [105, 23], [108, 21.5], [106.5, 18.5], [109.4, 12.5], [109, 11.3], [106.5, 9.4], [104.8, 8.6], [105, 10.4], [102, 12.5], [100, 13.4], [99.2, 10], [100.2, 8.4]]],
    [0, [[92, 21.5], [96, 28], [105, 23], [108, 21.5], [110, 21], [113, 22.3], [117, 23.5], [120, 26.8], [122, 30], [121, 32], [120, 35], [100, 40], [80, 40], [80, 22]]],
    [0, [[68, 23], [72, 21], [73, 16], [77, 8], [80, 13], [80.3, 16], [87, 21.5], [92, 21.5], [92, 26], [80, 30], [70, 30]]],
    [0, [[120, 18.5], [122.3, 18.5], [122, 16], [124, 13], [120.6, 13.8], [119.8, 16.2]]], [0, [[122, 7], [126.6, 7.5], [126.2, 9.3], [125.3, 9.8], [123.7, 8.6], [122, 8]]], [0, [[122, 10.5], [125.5, 11.5], [124.5, 9.8], [122.5, 9.4]]],
    [0, [[120.2, 22.6], [121, 25.2], [121.9, 24.8], [120.8, 21.9]]],
    [0, [[113.5, -22], [114.2, -26.5], [115, -34], [118, -35], [123.5, -33.9], [129, -31.6], [131.5, -31.5], [135.5, -34.8], [138, -35.6], [140.5, -38], [146, -39], [150, -37.5], [153.5, -28], [153, -25], [149, -21], [145.3, -14.9], [142.5, -10.7], [141.5, -16.5], [139.5, -17.4], [136.8, -15.9], [135.5, -14.5], [136.9, -12.3], [132.5, -11.6], [130, -13], [126, -14], [122.2, -17], [121, -19.5], [117, -20.6]]]];
  const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const LAND = [];
  for (let la = -44; la <= 42; la += 1.15) for (let lo = 62; lo <= 158; lo += 1.15 / Math.max(0.35, Math.cos((la * Math.PI) / 180))) { for (const [ind, p] of POLYS) if (inPoly(lo, la, p)) { LAND.push([lo, la, ind]); break; } }
  const GRID = [];
  for (let la = -80; la <= 80; la += 10) for (let lo = -180; lo < 180; lo += 4) GRID.push([lo, la]);
  for (let lo = -180; lo < 180; lo += 15) for (let la = -80; la <= 80; la += 3) GRID.push([lo, la]);
  const gc = $("globe"), gx = gc.getContext("2d");
  let GW = 0, GH = 0, DPR = 1;
  const sizeG = () => { DPR = Math.min(2, devicePixelRatio || 1); GW = gc.clientWidth; GH = gc.clientHeight; gc.width = GW * DPR; gc.height = GH * DPR; };
  const roG = new ResizeObserver(sizeG); roG.observe(gc);
  const R2D = Math.PI / 180;
  let lam0 = 118, phi0 = -3;
  // Geser globe (mouse / jari): kiri-kanan memutar, atas-bawah memiringkan. Diam 30 dtk → kembali ke Indonesia.
  let dLam = 0, dPhi = 0, drag = null, lastTouch = -1e9;
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY, l: dLam, p: dPhi, id: e.pointerId }; try { gc.setPointerCapture(e.pointerId); } catch {} gc.classList.add("grab"); lastTouch = performance.now(); };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const R = Math.max(80, Math.min(GW, GH - 60) * 0.46), k = 57.3 / R; // derajat per piksel ≈ ikut jari
    dLam = drag.l - (e.clientX - drag.x) * k;
    dPhi = Math.max(-75, Math.min(75, drag.p + (e.clientY - drag.y) * k - 0)) ;
    lastTouch = performance.now();
  };
  const onUp = (e) => { if (drag && e.pointerId === drag.id) { drag = null; gc.classList.remove("grab"); lastTouch = performance.now(); } };
  const onDbl = () => { dLam = 0; dPhi = 0; };
  gc.addEventListener("pointerdown", onDown); gc.addEventListener("pointermove", onMove);
  gc.addEventListener("pointerup", onUp); gc.addEventListener("pointercancel", onUp); gc.addEventListener("dblclick", onDbl);
  const proj = (lo, la, R, cx, cy) => { const l = (lo - lam0) * R2D, p = la * R2D, p0 = phi0 * R2D, cc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l); return [cx + R * Math.cos(p) * Math.sin(l), cy - R * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l)), cc]; };
  function drawGlobe(ts) {
    if (!alive) return;
    if (GW) {
      const t = ts / 1000;
      if (!drag && ts - lastTouch > 30000) { dLam *= 0.96; dPhi *= 0.96; if (Math.abs(dLam) < 0.05) dLam = 0; if (Math.abs(dPhi) < 0.05) dPhi = 0; }
      const sway = reduce || drag || ts - lastTouch < 30000 ? 0 : 20 * Math.sin(Math.min(t, (ts - lastTouch - 30000) / 1000) / 16);
      lam0 = 118 + dLam + sway; phi0 = Math.max(-80, Math.min(80, -3 + dPhi));
      const R = Math.min(GW, GH - 60) * 0.46, cx = GW / 2, cy = (GH - 50) / 2 + 4;
      gx.setTransform(DPR, 0, 0, DPR, 0, 0); gx.clearRect(0, 0, GW, GH);
      let g = gx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.22); g.addColorStop(0, "rgba(80,140,255,.18)"); g.addColorStop(1, "rgba(80,140,255,0)"); gx.fillStyle = g; gx.beginPath(); gx.arc(cx, cy, R * 1.22, 0, 7); gx.fill();
      g = gx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R); g.addColorStop(0, "#13213f"); g.addColorStop(1, "#070c19"); gx.fillStyle = g; gx.beginPath(); gx.arc(cx, cy, R, 0, 7); gx.fill();
      gx.fillStyle = "rgba(120,150,210,.16)";
      for (const [lo, la] of GRID) { const [x, y, c] = proj(lo, la, R, cx, cy); if (c > 0) gx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2); }
      const ds = Math.max(1.3, R / 150);
      for (const [lo, la, ind] of LAND) { const [x, y, c] = proj(lo, la, R, cx, cy); if (c <= 0) continue; const a = 0.25 + 0.75 * c; gx.fillStyle = ind ? `rgba(255,200,110,${a})` : `rgba(110,140,200,${a * 0.6})`; gx.beginPath(); gx.arc(x, y, ds, 0, 7); gx.fill(); }
      for (const m of S.marks) { const [x, y, c] = proj(m.lng, m.lat, R, cx, cy); if (c <= 0) continue; const age = (ts - m.t0) / 60000; if (age > 1) continue; gx.fillStyle = `rgba(61,220,151,${0.85 - 0.6 * age})`; gx.beginPath(); gx.arc(x, y, ds * 1.6, 0, 7); gx.fill(); }
      S.marks = S.marks.filter((m) => ts - m.t0 < 60000);
      const fs = Math.max(13, R / 16);
      for (const p of S.pings) {
        const [x, y, c] = proj(p.lng, p.lat, R, cx, cy); const a = (ts - p.t0) / 1000; if (c <= 0 || a > 3) continue;
        for (const k of [0, 0.5]) { const q = a - k; if (q < 0 || q > 1.6) continue; gx.strokeStyle = `rgba(61,220,151,${1 - q / 1.6})`; gx.lineWidth = 2; gx.beginPath(); gx.arc(x, y, 4 + q * R * 0.12, 0, 7); gx.stroke(); }
        const bh = Math.min(1, a * 3) * R * 0.18; gx.strokeStyle = `rgba(255,210,120,${Math.max(0, 1 - a / 3)})`; gx.lineWidth = 2; gx.beginPath(); gx.moveTo(x, y); gx.lineTo(x, y - bh); gx.stroke();
        gx.globalAlpha = Math.max(0, 1 - Math.max(0, a - 1.6) / 1.4); gx.font = `700 ${fs}px "Inter Tight",sans-serif`; gx.textAlign = "center";
        const txt = "+" + rpk(p.amount), ty = y - bh - 8 - a * 8, tw = gx.measureText(txt).width + 16;
        gx.fillStyle = "rgba(8,24,18,.85)"; gx.beginPath(); gx.roundRect(x - tw / 2, ty - fs - 4, tw, fs + 10, 8); gx.fill();
        gx.fillStyle = "#3ddc97"; gx.fillText(txt, x, ty); gx.globalAlpha = 1;
      }
      S.pings = S.pings.filter((p) => ts - p.t0 < 3200);
    }
    requestAnimationFrame(drawGlobe);
  }

  /* ---------- suara: kaching otomatis nyala, volume besar ---------- */
  // iPhone/iPad: Web Audio dibisukan saklar "silent" kecuali audioSession = "playback" (Safari 17+).
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  const USE_TAG = IOS && !navigator.audioSession; // iOS lama: pakai <audio> yang tetap bunyi walau mode silent
  let AC = null, KA = null, master = null, TAG = null, tagUnlocked = false;
  const ensureAC = () => {
    if (AC || USE_TAG) return AC;
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const comp = AC.createDynamicsCompressor(); comp.threshold.value = -6; comp.ratio.value = 4;
      master = AC.createGain(); master.gain.value = 2.2; // dorong volume di atas 100%, dijaga compressor agar tidak pecah
      master.connect(comp).connect(AC.destination);
      fetch("/kaching.mp3").then((r) => r.arrayBuffer()).then((b) => new Promise((ok, no) => AC.decodeAudioData(b, ok, no))).then((buf) => { KA = buf; }).catch(() => {});
    } catch {}
    return AC;
  };
  const audioReady = () => (USE_TAG ? tagUnlocked : !!AC && AC.state === "running");
  const showUnlock = (on) => { const u = $("unlock"); if (u) u.hidden = !on; };
  const unlock = () => {
    if (USE_TAG) {
      if (tagUnlocked) return;
      TAG = TAG || new Audio("/kaching.mp3"); TAG.preload = "auto"; TAG.muted = true;
      TAG.play().then(() => { TAG.pause(); TAG.currentTime = 0; TAG.muted = false; tagUnlocked = true; showUnlock(false); }).catch(() => {});
      return;
    }
    ensureAC(); if (!AC) return;
    // iOS baru "membuka" audio kalau ada suara yang diputar di dalam sentuhan: putar 1 sampel hening
    try { const b = AC.createBuffer(1, 1, 22050), src = AC.createBufferSource(); src.buffer = b; src.connect(AC.destination); src.start(0); } catch {}
    AC.resume().then(() => { if (audioReady()) showUnlock(false); }).catch(() => {});
  };
  const kaching = (at = 0) => {
    if (!S.sound) return;
    if (!audioReady()) { showUnlock(true); return; }
    if (USE_TAG) { timers.push(setTimeout(() => { TAG.currentTime = 0; TAG.play().catch(() => showUnlock(true)); }, at * 1000)); return; }
    if (KA) { const src = AC.createBufferSource(); src.buffer = KA; src.connect(master); src.start(AC.currentTime + at); }
    else { const a = new Audio("/kaching.mp3"); timers.push(setTimeout(() => a.play().catch(() => showUnlock(true)), at * 1000)); }
  };
  const tone = (f, at, d, v = 0.18, type = "triangle") => { if (!S.sound || USE_TAG || !audioReady()) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, AC.currentTime + at); g.gain.linearRampToValueAtTime(v, AC.currentTime + at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + at + d); o.connect(g).connect(master); o.start(AC.currentTime + at); o.stop(AC.currentTime + at + d + 0.05); };
  const ding = () => kaching(0);
  const fanfare = () => { kaching(0); kaching(0.35); kaching(0.7); [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 1.1 + i * 0.12, 0.5, 0.2)); };

  // Layar tetap menyala (iPhone/Android mengunci layar → dashboard berhenti & tidak bunyi).
  let wake = null;
  const keepAwake = async () => { try { if ("wakeLock" in navigator && !wake && document.visibilityState === "visible") { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); } } catch {} };

  // Browser baru mengizinkan suara setelah ada sentuhan/klik/tombol pertama di halaman.
  const GESTURES = ["pointerdown", "touchend", "click", "keydown"];
  const firstGesture = () => { unlock(); keepAwake(); };
  GESTURES.forEach((ev) => addEventListener(ev, firstGesture, { passive: true }));
  // Saat kembali ke tab / layar dinyalakan lagi, iOS sering menghentikan audio ("interrupted").
  const onVisible = () => { if (document.visibilityState !== "visible") return; keepAwake(); if (AC && AC.state !== "running") AC.resume().catch(() => {}); timers.push(setTimeout(() => { if (S.sound && !audioReady()) showUnlock(true); }, 600)); };
  document.addEventListener("visibilitychange", onVisible);
  ensureAC(); keepAwake();
  timers.push(setTimeout(() => { if (S.sound && !audioReady()) showUnlock(true); }, 800));

  /* ---------- milestone ---------- */
  const cf = $("confetti"), cx2 = cf.getContext("2d");
  let parts = [], cfOn = false;
  function burst() {
    cf.width = innerWidth * DPR; cf.height = innerHeight * DPR;
    const cols = ["#ffc24b", "#ff8a2a", "#3ddc97", "#ffffff", "#6aa8ff", "#ff5c8a"];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 110; i++) { const ox = [0.15, 0.5, 0.85][k] * innerWidth; parts.push({ x: ox, y: innerHeight * 0.75, vx: rnd(-7, 7), vy: rnd(-17, -8), r: rnd(0, 6), vr: rnd(-0.3, 0.3), w: rnd(6, 11), h: rnd(3, 6), c: pick(cols), life: 0 }); }
    if (!cfOn) { cfOn = true; requestAnimationFrame(conf); }
  }
  function conf() {
    cx2.setTransform(1, 0, 0, 1, 0, 0); cx2.clearRect(0, 0, cf.width, cf.height); cx2.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (const p of parts) { p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life++; cx2.save(); cx2.translate(p.x, p.y); cx2.rotate(p.r); cx2.fillStyle = p.c; cx2.fillRect(-p.w / 2, -p.h / 2, p.w, Math.abs(Math.cos(p.life / 6)) * p.h + 1); cx2.restore(); }
    parts = parts.filter((p) => p.y < innerHeight + 40);
    if (parts.length && alive) requestAnimationFrame(conf); else { cfOn = false; cx2.setTransform(1, 0, 0, 1, 0, 0); cx2.clearRect(0, 0, cf.width, cf.height); }
  }
  let msTimer;
  function celebrate(v, real = true) {
    $("msCard").innerHTML = `<p>${real ? "Milestone tercapai" : "Pratinjau milestone"}</p><h1>Rp${esc(fmt(v))}</h1><span>${real ? "Order dibayar ke-" + esc(fmt(S.paid)) + " · pukul " + esc(new Date(nowMs()).toLocaleTimeString("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })) : "Begini tampilannya saat omzet menembus target"}</span>`;
    $("ms").classList.add("on");
    if (!reduce) { burst(); timers.push(setTimeout(burst, 700)); timers.push(setTimeout(burst, 1500)); }
    fanfare(); clearTimeout(msTimer); msTimer = setTimeout(() => $("ms").classList.remove("on"), S.sim ? 4500 : 8000);
  }
  function checkMs(silent) {
    const h = msBelow(S.rev);
    if (h > S.lastMs) { S.lastMs = h; if (!silent) celebrate(h); }
  }

  /* ---------- data dari server ---------- */
  async function poll() {
    if (!alive) return;
    if (S.sim) { timers.push(setTimeout(poll, POLL_MS)); return; } // simulasi berjalan: data asli ditahan dulu
    try {
      const r = await fetch("/api/snapshot", { cache: "no-store" });
      if (r.status === 401) { location.href = "/login"; return; }
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
      const day = String(d.day_start);
      if (S.day !== day) { S.day = day; S.lastMs = 0; S.seen = new Set(); S.first = true; }
      S.dayStart = new Date(d.day_start).getTime();
      S.rev = Number(d.revenue) || 0; S.paid = d.paid; S.created = d.created; S.createdPaid = d.created_paid; S.pend = d.pending;
      S.today = d.today_bins || S.today; S.yday = d.yday_bins || S.yday;
      if (d.milestones && JSON.stringify(d.milestones) !== JSON.stringify(S.msCfg)) {
        // pengaturan berubah (dari layar lain): jangan rayakan milestone yang sudah lewat
        S.msCfg = d.milestones; S.lastMs = Math.max(S.lastMs, msBelow(S.rev)); if (S.first) S.lastMs = 0;
      }
      const feed = d.feed || [];
      if (S.first) {
        feed.forEach((o) => S.seen.add(o.id)); renderFeed(feed);
        S.shown = S.rev * 0.9; checkMs(true); S.first = false;
      } else {
        const fresh = feed.filter((o) => !S.seen.has(o.id)).reverse();
        fresh.forEach((o, i) => {
          S.seen.add(o.id);
          timers.push(setTimeout(() => {
            prependFeed(o);
            if (o.lat != null && o.lng != null) { S.pings.push({ lat: o.lat, lng: o.lng, amount: Number(o.amount) || 0, t0: performance.now() }); S.marks.push({ lat: o.lat, lng: o.lng, t0: performance.now() }); }
            ding();
          }, i * 900));
        });
        checkMs(false);
      }
      stats(); chart();
      $("status").className = "status"; $("status").textContent = "Diperbarui " + new Date().toLocaleTimeString("id-ID", { timeZone: TZ });
      $("banner").hidden = true;
    } catch (e) {
      $("status").className = "status err"; $("status").textContent = "Gagal memuat data, mencoba lagi…";
      $("banner").hidden = false; $("banner").textContent = "Data belum bisa dimuat: " + (e?.message || e);
    }
    if (alive) timers.push(setTimeout(poll, POLL_MS));
  }

  /* ---------- simulasi hari ini: putar ulang order dibayar hari ini dari Rp0 ---------- */
  let simTimers = [], simTick = null;
  const cd = document.createElement("div"); cd.id = "simCd"; cd.hidden = true; document.body.appendChild(cd);
  const simLabel = () => (S.selDate && S.selDate !== todayKey() ? "Simulasi " + fmtD(S.selDate, { day: "numeric", month: "short", year: "numeric" }) : "Simulasi hari ini");
  const setSimBtn = () => { const b = $("bSim"); if (b) b.textContent = S.sim ? "Hentikan simulasi" : simLabel(); };
  function stopSim(msg) {
    simTimers.forEach(clearTimeout); simTimers = []; clearInterval(simTick); simTick = null; cd.hidden = true;
    S.sim = false; S.first = true; S.pings = []; S.marks = []; setSimBtn(); clock();
    $("status").className = "status"; $("status").textContent = msg || "Simulasi dihentikan, kembali ke data live…";
  }
  async function startSim() {
    if (S.sim) return stopSim();
    unlock();
    $("status").className = "status"; $("status").textContent = "Menyiapkan simulasi…";
    let orders = [];
    try {
      const r = await fetch("/api/replay" + (S.selDate ? "?date=" + S.selDate : ""), { cache: "no-store" });
      if (r.status === 401) { location.href = "/login"; return; }
      const d = await r.json(); if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
      orders = d.orders || []; S.dayStart = new Date(d.day_start).getTime(); S.simDate = d.date;
      S.created = d.created ?? S.created; S.createdPaid = d.created_paid ?? S.createdPaid; S.pend = d.pending ?? S.pend; if (d.yday_bins) S.yday = d.yday_bins;
    } catch (e) { $("status").className = "status err"; $("status").textContent = "Simulasi gagal dimuat: " + (e?.message || e); return; }
    if (!orders.length) { $("status").textContent = "Belum ada order dibayar di " + (S.selDate ? fmtD(S.selDate, { day: "numeric", month: "long" }) : "hari ini") + " untuk disimulasikan."; S.first = true; return; }
    // reset tampilan ke nol
    S.sim = true; setSimBtn();
    const T = orders.map((o) => new Date(o.paid_at).getTime());
    S.simT = Math.max(S.dayStart, T[0] - 10 * 60000);
    S.rev = 0; S.shown = 0; S.paid = 0; S.lastMs = 0; S.today = new Array(96).fill(0); S.pings = []; S.marks = [];
    renderFeed([]); stats(); chart(); clock(); $("ms").classList.remove("on");
    // waktu nyata dipadatkan: total ±1,8 dtk per order (15–90 dtk), jeda tiap order 0,5–4 dtk
    const span = Math.max(1, T[T.length - 1] - S.simT), total = Math.min(90, Math.max(15, orders.length * 1.8)) * 1000;
    const keys = [[0, S.simT]]; let w = 0, prev = S.simT;
    T.forEach((t) => { w += Math.min(4000, Math.max(500, ((t - prev) / span) * total)); keys.push([w, t]); prev = t; });
    // hitung mundur 3-2-1 supaya sempat mulai rekam
    let n = 3; cd.textContent = n; cd.hidden = false;
    $("status").textContent = "Simulasi " + fmtD(S.simDate, { weekday: "long", day: "numeric", month: "long" }) + " · " + orders.length + " order";
    const step = () => { n--; if (n > 0) { cd.textContent = n; simTimers.push(setTimeout(step, 1000)); } else { cd.hidden = true; run(); } };
    simTimers.push(setTimeout(step, 1000));
    function run() {
      const t0 = performance.now();
      simTick = setInterval(() => { // jam ikut berjalan mulus di antara order
        const e = performance.now() - t0; let i = 1; while (i < keys.length - 1 && keys[i][0] < e) i++;
        const [wa, ta] = keys[i - 1], [wb, tb] = keys[i]; S.simT = e >= wb ? tb : ta + ((e - wa) / Math.max(1, wb - wa)) * (tb - ta); clock();
      }, 100);
      orders.forEach((o, i) => simTimers.push(setTimeout(() => {
        if (!S.sim) return;
        const amt = Number(o.amount) || 0; S.simT = T[i];
        S.rev += amt; S.paid += 1;
        const k = Math.floor((T[i] - S.dayStart) / 900000); if (k >= 0 && k < 96) S.today[k] += amt;
        prependFeed(o);
        if (o.lat != null && o.lng != null) { S.pings.push({ lat: o.lat, lng: o.lng, amount: amt, t0: performance.now() }); S.marks.push({ lat: o.lat, lng: o.lng, t0: performance.now() }); }
        ding(); checkMs(false); stats(); chart();
      }, keys[i + 1][0])));
      simTimers.push(setTimeout(() => stopSim("Simulasi selesai · kembali ke data live"), keys[keys.length - 1][0] + 9000));
    }
  }
  const onSim = () => startSim();
  $("bSim").addEventListener("click", onSim);

  /* ---------- kalender omzet per tanggal ---------- */
  const calCache = {}; let calMonth = todayKey().slice(0, 7);
  const calDlg = $("calDlg");
  const shortJt = (n) => (n >= 1e6 ? (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: n >= 1e7 ? 1 : 2 }) + "jt" : Math.round(n / 1e3) + "rb");
  async function loadCal(m) {
    if (calCache[m] && m !== todayKey().slice(0, 7)) return calCache[m];
    const r = await fetch("/api/calendar?month=" + m, { cache: "no-store" });
    if (r.status === 401) { location.href = "/login"; return {}; }
    const d = await r.json(); if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
    return (calCache[m] = d.days || {});
  }
  async function drawCal() {
    const [y, m] = calMonth.split("-").map(Number), tk = todayKey(), sel = S.selDate || tk;
    $("calTitle").textContent = dOf(calMonth + "-01").toLocaleDateString("id-ID", { timeZone: "UTC", month: "long", year: "numeric" });
    $("calNext").disabled = calMonth >= tk.slice(0, 7);
    const grid = $("calGrid"); grid.setAttribute("aria-busy", "true");
    let days = {};
    try { days = await loadCal(calMonth); $("calErr").textContent = ""; } catch (e) { $("calErr").textContent = "Gagal memuat kalender: " + (e?.message || e); }
    const first = (dOf(calMonth + "-01").getUTCDay() + 6) % 7, nDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let html = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((w) => `<span class="calw">${w}</span>`).join("");
    for (let i = 0; i < first; i++) html += "<span></span>";
    let tot = 0;
    for (let d = 1; d <= nDays; d++) {
      const k = calMonth + "-" + String(d).padStart(2, "0"), v = days[k], rev = v ? Number(v.revenue) : 0, fut = k > tk; tot += rev;
      html += `<button type="button" class="cald${k === sel ? " sel" : ""}${k === tk ? " today" : ""}" data-k="${k}" ${fut ? "disabled" : ""} aria-pressed="${k === sel}" aria-label="${esc(fmtD(k, { day: "numeric", month: "long" }))}${rev ? ", omzet Rp" + fmt(rev) : ""}"><b>${d}</b><i>${rev ? esc(shortJt(rev)) : ""}</i></button>`;
    }
    grid.innerHTML = html; grid.removeAttribute("aria-busy");
    $("calSum").innerHTML = "Total bulan ini <b>Rp" + fmt(tot) + "</b>";
    const sv = (calCache[sel.slice(0, 7)] || {})[sel];
    $("calSel").innerHTML = `<b>${esc(fmtD(sel, { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</b><span>${sv ? "Rp" + fmt(Number(sv.revenue)) + " · " + fmt(sv.paid) + " order dibayar" : "Belum ada omzet"}</span>`;
    $("calGo").disabled = !sv; $("calGo").textContent = sel === tk ? "Simulasikan hari ini" : "Simulasikan tanggal ini";
  }
  const openCal = () => { calMonth = (S.selDate || todayKey()).slice(0, 7); calDlg.hidden = false; drawCal(); $("calClose").focus(); };
  const closeCal = () => { calDlg.hidden = true; $("bDate").focus(); };
  const onCalClick = (e) => {
    if (e.target === calDlg) return closeCal();
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.k) { S.selDate = b.dataset.k === todayKey() ? null : b.dataset.k; setSimBtn(); drawCal(); }
    else if (b.id === "calPrev" || b.id === "calNext") { const [y, m] = calMonth.split("-").map(Number); const dt = new Date(Date.UTC(y, m - 1 + (b.id === "calNext" ? 1 : -1), 1)); calMonth = dt.toISOString().slice(0, 7); drawCal(); }
    else if (b.id === "calToday") { S.selDate = null; calMonth = todayKey().slice(0, 7); setSimBtn(); drawCal(); }
    else if (b.id === "calClose") closeCal();
    else if (b.id === "calGo") { calDlg.hidden = true; if (S.sim) stopSim(); startSim(); }
  };
  const onCalKey = (e) => { if (e.key === "Escape" && !calDlg.hidden) closeCal(); };
  calDlg.addEventListener("click", onCalClick); addEventListener("keydown", onCalKey); $("bDate").addEventListener("click", openCal);

  /* ---------- dialog atur milestone ---------- */
  const parseRp = (txt) => {
    let t = String(txt || "").toLowerCase().replace(/rp|\s/g, "");
    if (!t) return NaN;
    const unit = /(jt|juta)$/.test(t) ? 1e6 : /(rb|ribu|k)$/.test(t) ? 1e3 : 1;
    t = t.replace(/(jt|juta|rb|ribu|k)$/, "");
    if (unit > 1) return Math.round(parseFloat(t.replace(/\./g, "").replace(",", ".")) * unit);
    return Number(t.replace(/[.,]/g, ""));
  };
  const dlg = $("setDlg"), form = $("setForm"), stepIn = $("stepIn"), listIn = $("listIn");
  const PRESETS = [5e5, 1e6, 2e6, 2.5e6, 5e6, 1e7];
  const shortRp = (n) => (n >= 1e6 ? (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 2 }) + "jt" : n >= 1e3 ? (n / 1e3).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "rb" : String(n));
  $("stepChips").innerHTML = PRESETS.map((v) => `<button type="button" data-v="${v}">Rp${shortRp(v)}</button>`).join("");
  const mode = () => form.querySelector("input[name=mode]:checked").value;
  function readCfg() {
    if (mode() === "step") return { mode: "step", step: parseRp(stepIn.value) };
    const values = (listIn.value.match(/\d+(?:[.,]\d+)*\s*(?:jt|juta|rb|ribu|k)?/gi) || []).map(parseRp).filter((x) => x > 0);
    return { mode: "list", values };
  }
  function validCfg(c) {
    if (c.mode === "step") return c.step >= 10000 && c.step <= 1e9 ? "" : "Kelipatan minimal Rp10.000.";
    return c.values.length ? "" : "Isi minimal satu angka.";
  }
  function refreshDlg() {
    const m = mode();
    stepIn.disabled = m !== "step"; listIn.disabled = m !== "list";
    $("stepChips").querySelectorAll("button").forEach((b) => { b.disabled = m !== "step"; b.classList.toggle("on", m === "step" && Number(b.dataset.v) === parseRp(stepIn.value)); });
    const c = readCfg(), err = validCfg(c);
    $("setErr").textContent = ""; $("setSave").disabled = !!err;
    if (err) { $("setPreview").textContent = err; return; }
    const got = msBelow(S.rev, c), nx = msNext(S.rev, 3, c);
    $("setPreview").innerHTML = `Omzet hari ini ${esc(rp(S.rev))}` + (got ? ` · sudah lewat <b>${esc(rp(got))}</b>` : "") +
      (nx.length ? `<br>Berikutnya: <b>${nx.map((x) => esc(rp(x))).join("</b>, <b>")}</b>${c.mode === "step" ? ", dst." : ""}` : "<br>Semua milestone di daftar sudah tercapai.");
  }
  const rp = (n) => "Rp" + fmt(n);
  function openDlg() {
    const c = S.msCfg;
    form.querySelector(`input[name=mode][value=${c.mode === "list" ? "list" : "step"}]`).checked = true;
    stepIn.value = c.mode === "step" ? fmt(c.step) : fmt(1e6);
    listIn.value = c.mode === "list" ? (c.values || []).map((v) => shortRp(Number(v))).join(", ") : "";
    dlg.hidden = false; refreshDlg(); (c.mode === "list" ? listIn : stepIn).focus();
  }
  const closeDlg = () => { dlg.hidden = true; };
  const onChip = (e) => { const b = e.target.closest("button[data-v]"); if (!b) return; stepIn.value = fmt(Number(b.dataset.v)); refreshDlg(); };
  const onKey = (e) => { if (e.key === "Escape" && !dlg.hidden) closeDlg(); };
  const onBackdrop = (e) => { if (e.target === dlg) closeDlg(); };
  async function onSubmit(e) {
    e.preventDefault();
    const c = readCfg(), err = validCfg(c);
    if (err) { $("setErr").textContent = err; return; }
    $("setSave").disabled = true; $("setSave").textContent = "Menyimpan…";
    try {
      const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ milestones: c }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
      S.msCfg = d.milestones; S.lastMs = msBelow(S.rev); stats(); closeDlg();
    } catch (er) { $("setErr").textContent = "Gagal menyimpan: " + (er?.message || er); }
    finally { $("setSave").disabled = false; $("setSave").textContent = "Simpan"; }
  }
  form.addEventListener("input", refreshDlg); form.addEventListener("change", refreshDlg); form.addEventListener("submit", onSubmit);
  $("stepChips").addEventListener("click", onChip); $("setCancel").addEventListener("click", closeDlg);
  dlg.addEventListener("click", onBackdrop); addEventListener("keydown", onKey); $("bSet").addEventListener("click", openDlg);

  /* ---------- tombol ---------- */
  const onMs = () => celebrate(msAbove(S.rev) ?? msBelow(S.rev), false);
  const onClose = () => $("ms").classList.remove("on");
  const onSound = (e) => { unlock(); S.sound = !S.sound; e.currentTarget.textContent = "Suara: " + (S.sound ? "nyala" : "mati"); try { localStorage.setItem("omzet_sound", S.sound ? "1" : "0"); } catch {} if (S.sound) setTimeout(ding, 150); else showUnlock(false); };
  const onFull = () => { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen?.())?.catch?.(() => {}); };
  $("bMs").addEventListener("click", onMs); $("ms").addEventListener("click", onClose);
  $("bSound").textContent = "Suara: " + (S.sound ? "nyala" : "mati");
  $("bSound").addEventListener("click", onSound); $("bFull").addEventListener("click", onFull);
  // Satu tombol Menu: klik → muncul pilihan; klik di luar / Esc / pilih item → tertutup (kecuali Suara, biar statusnya kelihatan)
  const menu = $("menu"), bMenu = $("bMenu");
  const setMenu = (on) => { menu.hidden = !on; bMenu.setAttribute("aria-expanded", String(on)); };
  const onMenuBtn = (e) => { e.stopPropagation(); setMenu(menu.hidden); };
  const onMenuItem = (e) => { if (e.target.closest("button") && e.target.closest("button").id !== "bSound") setMenu(false); };
  const onDocClick = (e) => { if (!menu.hidden && !e.target.closest(".menuwrap")) setMenu(false); };
  const onMenuKey = (e) => { if (e.key === "Escape" && !menu.hidden) { setMenu(false); bMenu.focus(); } };
  bMenu.addEventListener("click", onMenuBtn); menu.addEventListener("click", onMenuItem);
  document.addEventListener("click", onDocClick); addEventListener("keydown", onMenuKey);

  stats(); poll();
  requestAnimationFrame(tick); requestAnimationFrame(drawGlobe);

  return () => {
    alive = false; timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); roC.disconnect(); roG.disconnect();
    $("bMs")?.removeEventListener("click", onMs); $("ms")?.removeEventListener("click", onClose);
    $("bSound")?.removeEventListener("click", onSound); $("bSim")?.removeEventListener("click", onSim);
    calDlg?.removeEventListener("click", onCalClick); removeEventListener("keydown", onCalKey); $("bDate")?.removeEventListener("click", openCal);
    simTimers.forEach(clearTimeout); clearInterval(simTick); cd.remove();
    bMenu?.removeEventListener("click", onMenuBtn); menu?.removeEventListener("click", onMenuItem);
    document.removeEventListener("click", onDocClick); removeEventListener("keydown", onMenuKey);
    GESTURES.forEach((ev) => removeEventListener(ev, firstGesture));
    document.removeEventListener("visibilitychange", onVisible);
    try { wake?.release(); } catch {}
    removeEventListener("keydown", onKey);
    try { AC?.close(); } catch {} $("bFull")?.removeEventListener("click", onFull);
  };
}
