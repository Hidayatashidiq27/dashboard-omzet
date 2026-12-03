"use client";
import { useEffect } from "react";
import { startDashboard } from "@/lib/engine";

export default function Dashboard() {
  useEffect(() => startDashboard(), []);
  return (
    <>
      <div className="app">
        <header>
          <div className="logo">HD</div>
          <div className="brand"><b>Hidayat Digital</b><span id="brandSub">Omzet semua toko · hari ini</span></div>
          <div className="live"><i></i>Webhook Scalev · live</div>
          <button id="bDate" className="datebtn" aria-haspopup="dialog" aria-controls="calDlg" title="Kalender omzet">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            <span id="dateTxt">--</span>
          </button>
          <div className="clock" id="clock">--.--.--</div>
        </header>
        <div className="banner" id="banner" hidden></div>
        <main>
          <section className="col">
            <div>
              <div className="label" id="revLabel">Omzet dibayar hari ini</div>
              <div className="big" id="rev"><small>Rp</small>0</div>
            </div>
            <div className="stats">
              <div className="stat"><span>Order dibayar</span><b id="sPaid">0</b></div>
              <div className="stat"><span>Rata-rata order</span><b id="sAov">Rp0</b></div>
              <div className="stat"><span>Menunggu bayar</span><b id="sPend">0</b></div>
              <div className="stat"><span>Closing rate</span><b id="sCr">0%</b></div>
            </div>
            <div className="chart">
              <div className="top"><span>Omzet kumulatif per jam</span>
                <div className="legend"><span><i style={{ background: "var(--gold)" }}></i>Hari ini</span><span><i style={{ background: "#56607a" }}></i>Kemarin</span></div></div>
              <div className="fig"><svg id="chart" aria-label="Grafik omzet kumulatif hari ini dibanding kemarin"></svg></div>
            </div>
          </section>
          <section className="globe" aria-label="Globe order masuk">
            <canvas id="globe"></canvas>
            <div className="goal"><span id="goalTxt">Menuju milestone</span><div className="bar"><i id="goalBar"></i></div></div>
          </section>
          <section className="col feedcol">
            <div className="feed">
              <h2>Order Paid Live<span id="feedCount"></span></h2>
              <ul id="list"></ul>
              <div className="pending" id="pendTxt"></div>
            </div>
          </section>
        </main>
        <div className="controls">
          <div className="menuwrap">
            <button id="bMenu" className="menubtn" aria-haspopup="true" aria-expanded="false" aria-controls="menu" title="Menu">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              <span>Menu</span>
            </button>
            <div id="menu" className="menu" role="menu" hidden>
              <button id="bSet" role="menuitem">Atur milestone</button>
              <button id="bSim" role="menuitem">Simulasi hari ini</button>
              <button id="bMs" role="menuitem">Uji pop-up milestone</button>
              <button id="bSound" role="menuitem">Suara: nyala</button>
              <button id="bFull" role="menuitem">Layar penuh</button>
            </div>
          </div>
          <span className="note status" id="status">Memuat data…</span>
        </div>
      </div>
      <div id="ms" role="dialog" aria-live="assertive"><div className="mscard" id="msCard"></div></div>
      <canvas id="confetti"></canvas>
      <div id="calDlg" className="dlg" hidden role="dialog" aria-modal="true" aria-labelledby="calTitle">
        <div className="dlgcard calcard">
          <div className="calhead">
            <button type="button" id="calPrev" aria-label="Bulan sebelumnya">‹</button>
            <h2 id="calTitle">Kalender</h2>
            <button type="button" id="calNext" aria-label="Bulan berikutnya">›</button>
          </div>
          <div className="calgrid" id="calGrid"></div>
          <p className="calsum" id="calSum"></p>
          <p className="err" id="calErr" role="alert"></p>
          <div className="calsel" id="calSel"></div>
          <div className="actions">
            <button type="button" id="calToday">Hari ini</button>
            <button type="button" id="calClose">Tutup</button>
            <button type="button" id="calGo" className="primary">Simulasikan tanggal ini</button>
          </div>
        </div>
      </div>
      <div id="setDlg" className="dlg" hidden role="dialog" aria-labelledby="setTitle">
        <form id="setForm" className="dlgcard">
          <h2 id="setTitle">Atur milestone</h2>
          <p className="hint">Pop-up meriah muncul setiap omzet hari ini menembus angka ini. Tersimpan untuk semua layar.</p>
          <label className="opt"><input type="radio" name="mode" value="step" defaultChecked /> <span>Kelipatan</span></label>
          <div className="row" id="stepRow">
            <span className="pre">Rp</span>
            <input id="stepIn" inputMode="numeric" autoComplete="off" placeholder="1.000.000" aria-label="Kelipatan milestone" />
          </div>
          <div className="chips" id="stepChips"></div>
          <label className="opt"><input type="radio" name="mode" value="list" /> <span>Daftar sendiri</span></label>
          <textarea id="listIn" rows={3} placeholder="3jt, 5jt, 7,5jt, 10jt, 15jt" aria-label="Daftar milestone"></textarea>
          <p className="hint">Tulis angka dipisah koma. Boleh pakai rb / jt, misalnya 500rb, 2,5jt, 10jt.</p>
          <div className="preview" id="setPreview"></div>
          <div className="err" id="setErr"></div>
          <div className="actions"><button type="button" id="setCancel">Batal</button><button type="submit" className="primary" id="setSave">Simpan</button></div>
        </form>
      </div>
      <button id="unlock" className="unlock" hidden>Klik / ketuk layar sekali untuk menyalakan suara kaching</button>
    </>
  );
}
