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
          <div className="brand"><b>Hidayat Digital</b><span>Omzet semua toko · hari ini</span></div>
          <div className="live"><i></i>Webhook Scalev · live</div>
          <div className="clock" id="clock">--.--.--</div>
        </header>
        <div className="banner" id="banner" hidden></div>
        <main>
          <section className="col">
            <div>
              <div className="label">Omzet dibayar hari ini</div>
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
              <h2>Order masuk (sudah bayar)<span id="feedCount"></span></h2>
              <ul id="list"></ul>
              <div className="pending" id="pendTxt"></div>
            </div>
          </section>
        </main>
        <div className="controls">
          <button id="bMs">Uji pop-up milestone</button>
          <button id="bSound">Suara: nyala</button>
          <button id="bFull">Layar penuh</button>
          <span className="note status" id="status">Memuat data…</span>
        </div>
      </div>
      <div id="ms" role="dialog" aria-live="assertive"><div className="mscard" id="msCard"></div></div>
      <canvas id="confetti"></canvas>
      <button id="unlock" className="unlock" hidden>Klik di mana saja untuk menyalakan suara kaching</button>
    </>
  );
}
