/* js/token-idr.js — Modul tarif token & biaya Rupiah (WP-UI-3, Space v14).
   Deterministik, TANPA dependensi, dimuat PERTAMA sebelum semua modul lain.
   Sumber kebenaran tarif: agents/agents.json blok model_routing.token_pricing_idr —
   rumus_baku + usd_to_idr_rate (16.200) + monthly_budget_cap_idr (150.000) +
   saldo_awal_prabayar_tier_1_idr (81.000) diambil persis dari sana.
   CATATAN PEMETAAN TARIF HULU: di agents.json, tarif_hulu_usd.per_kelas_model hanya
   memuat RUJUKAN TEKS ("tarif hulu USD per 1jt token masuk model Flash-Lite terkait"),
   bukan angka — kecuali rate_img_usd model_gambar/teks yang bernilai 0 untuk kelas teks.
   Karena itu angka USD di bawah ini adalah tarif terbit Google untuk model sekelasnya
   (kelas Flash-Lite / Flash / Flash generasi 4 / frontier / gambar pada Gemini API),
   dipakai sebagai asumsi kerja terdokumentasi sampai Fase 3 mengunci model_id final:
     flash_lite  <- per_kelas_model.flash_lite            (Gemini Flash-Lite sekelas)
     flash       <- per_kelas_model.flash                 (Gemini Flash sekelas)
     hydrogen    <- per_kelas_model.hydrogen_flash_gen4   (Gemini 4 Hydrogen, kelas Flash gen-4)
     neon        <- per_kelas_model.neon_frontier         (Gemini 4 Neon, kelas frontier)
     image       <- per_kelas_model.model_gambar          (Nano Banana / Imagen)
     code        <- kelas deterministik (script_lint, visual_qc, renderer, Orchestrator) = Rp 0
   Satuan operasional SELALU Rupiah; USD hanya tarif hulu di tabel ini. */
"use strict";
window.__MC_MODULES__=window.__MC_MODULES__||[];window.__MC_MODULES__.push('token-idr');
const TokenIdr = (() => {
  /* Tarif hulu USD: rateIn/rateOut per 1.000.000 token; rateImg per gambar. */
  const RATES = {
    'flash-lite': { label:'Flash-Lite',            rateInUsd:0.10, rateOutUsd:0.40,  rateImgUsd:0 },
    'flash':      { label:'Flash',                 rateInUsd:0.30, rateOutUsd:2.50,  rateImgUsd:0 },
    'hydrogen':   { label:'Hydrogen',              rateInUsd:0.50, rateOutUsd:3.00,  rateImgUsd:0 },
    'neon':       { label:'Neon',                  rateInUsd:1.25, rateOutUsd:10.00, rateImgUsd:0 },
    'image':      { label:'Nano Banana / Imagen',  rateInUsd:0,    rateOutUsd:0,     rateImgUsd:0.039 },
    'code':       { label:'Kode Deterministik',    rateInUsd:0,    rateOutUsd:0,     rateImgUsd:0 }
  };
  const DEFAULT_FX = 16200;          /* system_config.usd_to_idr_rate (agents.json) */
  const DEFAULT_CAP_IDR = 150000;    /* system_config.monthly_budget_cap_idr */
  const TIER1_BALANCE_IDR = 81000;   /* saldo awal prabayar Tier 1 */
  let profile = 'SIMULASI';          /* 'SIMULASI' (free tier) | 'PRODUKSI' (Tier 1) */
  let fxRate = DEFAULT_FX;
  let capIdr = DEFAULT_CAP_IDR;
  function round2(n){ return Math.round((Number(n)||0)*100)/100; }
  /* Rumus baku agents.json:
     cost = round(((input/1e6*rate_in_usd)+(output/1e6*rate_out_usd)+(images*rate_img_usd))*fxRate, 2)
     ASUMSI PROFIL SIMULASI (free tier): biaya efektif Rp 0 — panggilan teks ditanggung
     kuota gratis, dan gambar TIDAK digenerate lewat API (kuota gambar free tier = 0;
     foto disiapkan manual), jadi komponen gambar pun Rp 0 pada profil ini.
     Profil PRODUKSI memakai rumus penuh termasuk gambar. */
  function calculateRunCostIdr(opts){
    const o = opts||{};
    const prof = (o.profile||profile||'SIMULASI').toUpperCase();
    if(prof==='SIMULASI') return 0;
    const r = RATES[o.modelClass] || RATES['code'];
    const fx = Number(o.fxRate)||fxRate;
    const usd = ((Number(o.inputTokens)||0)/1e6*r.rateInUsd)
              + ((Number(o.outputTokens)||0)/1e6*r.rateOutUsd)
              + ((Number(o.images)||0)*r.rateImgUsd);
    return round2(usd*fx);
  }
  function sumCostIdr(rows, opts){
    return round2((rows||[]).reduce((a,r)=>a+calculateRunCostIdr(Object.assign({}, r, opts||{})), 0));
  }
  function fmtGrouped(n){
    const v = Math.round(Number(n)||0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  /* Makro: bulat, ribuan bertitik — untuk KPI / anggaran / kartu. "Rp 81.000" */
  function formatIdrMacro(n){ return 'Rp ' + fmtGrouped(n); }
  /* Mikro: 2 desimal koma bila 0 < n < 100 ("Rp 18,45"), selain itu format makro. */
  function formatIdrMicro(n){
    const v = Number(n)||0;
    if(v>0 && v<100){
      const s = v.toFixed(2).replace('.', ',');
      return 'Rp ' + s;
    }
    return formatIdrMacro(v);
  }
  function formatTokens(n){
    const v = Math.round(Number(n)||0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  /* Pemakaian token tipikal per panggilan agen untuk SATU cerita (dasar KPI,
     meter simulasi & kalkulator Tab 4). Revisi penulis menggandakan pass
     writer + gate sesuai jumlah revisi (lihat app.js: kalkulator). */
  const AGENT_USAGE = [
    { key:'research',  name:'Research Brief — tahap kumpul', modelClass:'flash-lite', inputTokens:8000,  outputTokens:1500, images:0, per:'cerita' },
    { key:'research2', name:'Research Brief — tahap nilai',  modelClass:'hydrogen',   inputTokens:3000,  outputTokens:800,  images:0, per:'cerita' },
    { key:'architect', name:'Story Architect',               modelClass:'neon',       inputTokens:6000,  outputTokens:2500, images:0, per:'cerita', simClass:'hydrogen' },
    { key:'writer',    name:'Chat Writer (per pass)',        modelClass:'flash',      inputTokens:9000,  outputTokens:6000, images:0, per:'pass' },
    { key:'gate',      name:'Quality Gate (per pass)',       modelClass:'hydrogen',   inputTokens:7000,  outputTokens:1200, images:0, per:'pass' },
    { key:'visual',    name:'Visual Evidence (gambar)',      modelClass:'image',      inputTokens:0,     outputTokens:0,    images:1, per:'gambar' },
    { key:'visualauth',name:'Visual Authenticity QC',        modelClass:'hydrogen',   inputTokens:2500,  outputTokens:600,  images:0, per:'cerita' },
    { key:'social',    name:'Social Media Officer',          modelClass:'flash-lite', inputTokens:2000,  outputTokens:800,  images:0, per:'cerita' },
    { key:'growth',    name:'Growth Analyst (amortisasi)',   modelClass:'hydrogen',   inputTokens:5000,  outputTokens:1500, images:0, per:'cerita' },
    { key:'code',      name:'Lint / Visual QC / Renderer / Orchestrator', modelClass:'code', inputTokens:0, outputTokens:0, images:0, per:'cerita' }
  ];
  function usageFor(key){ return AGENT_USAGE.find(u=>u.key===key) || null; }
  /* Biaya satu panggilan agen; pada profil SIMULASI Arsitek turun kelas ke Hydrogen
     (PK-RUTE-02: Neon hanya PRODUKSI) — tetapi SIMULASI tetap Rp 0 efektif. */
  function agentCallCostIdr(key, opts){
    const u = usageFor(key); if(!u) return 0;
    const o = opts||{};
    const cls = (profile==='SIMULASI' && u.simClass) ? u.simClass : u.modelClass;
    return calculateRunCostIdr({ modelClass:cls, inputTokens:u.inputTokens, outputTokens:u.outputTokens, images:(o.images!=null?o.images:u.images), fxRate:o.fxRate, profile:o.profile });
  }
  return {
    RATES, AGENT_USAGE, DEFAULT_FX, DEFAULT_CAP_IDR, TIER1_BALANCE_IDR,
    calculateRunCostIdr, sumCostIdr, formatIdrMacro, formatIdrMicro, formatTokens,
    usageFor, agentCallCostIdr,
    getProfile(){ return profile; },
    setProfile(p){ profile = (String(p).toUpperCase()==='PRODUKSI') ? 'PRODUKSI' : 'SIMULASI'; return profile; },
    getFxRate(){ return fxRate; },
    setFxRate(v){ const n=Number(v); if(n>0) fxRate=n; return fxRate; },
    getCapIdr(){ return capIdr; },
    setCapIdr(v){ const n=Number(v); if(n>0) capIdr=n; return capIdr; }
  };
})();
window.TokenIdr = TokenIdr;
