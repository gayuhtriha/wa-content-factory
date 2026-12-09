#!/usr/bin/env node
/**
 * Perencana Kepadatan Slide (Ide 2) — WA Content Factory.
 *
 * Membaca berkas Script JSON (skema sama seperti samples/KAS-001/script.json)
 * dan menghasilkan RENCANA slide: pengelompokan pesan per slide berdasarkan
 * tinggi bubble TERUKUR, bukan tebakan.
 *
 * Mesin ukur: Satori (layout Yoga + HarfBuzz, font Noto Sans — font yang
 * sama dengan renderer internal). Tinggi bubble teks diukur dua cara dan
 * diambil yang LEBIH BESAR (konservatif):
 *   1. render bubble ala renderer internal di Satori (model spike
 *      uji pasang 2026-12-02), dan
 *   2. rumus layout renderer internal (dry_render.bubble_layout) yang
 *      direplikasi dengan lebar teks terukur Satori.
 * Pesan non-teks (foto, voice note, missed call, divider) memakai
 * KONSTANTA TETAP dari rumus dry_render.bubble_layout — diberi label
 * "taksiran tetap" di keluaran, bukan hasil ukur teks.
 *
 * ATURAN KALIBRASI (WAJIB, dari docs/research/UJI_PASANG_SATORI_ODIFF_2026-12-02.md):
 *   - Margin keamanan tumpukan >= 10%: slide hanya dinyatakan muat bila
 *     tinggi_tumpukan * 1,10 <= kapasitas.
 *   - Pesan dekat ambang lipat baris (lebar satu barisnya >= 95% lebar
 *     inner bubble) dihitung konservatif +1 baris dan ditandai.
 *   - Keputusan jam (timestamp) yang dekat ambang dihitung konservatif
 *     sebagai jam turun baris (+34px) dan ditandai.
 *
 * BATAS BEAT: blok beat = satu slide pada naskah asli. Perencana TIDAK
 * PERNAH memecah blok beat; blok berisi reveal (contains_reveal) selalu
 * menutup slide rencana; blok ig_extension selalu berdiri sendiri; blok
 * ber-overlay selalu membuka slide rencana baru. Perencana hanya
 * MENGUSULKAN pengelompokan + memberi PERINGATAN — ia tidak menulis
 * ulang cerita dan bukan gerbang lolos/gagal.
 *
 * Kapasitas: kanvas master 1080x1920 (9:16) ala dry_render —
 * area chat dari y=218 (CHAT_TOP 196 + 22) s.d. batas 1774
 * (1920 - INPUT_H 132 - 14) = 1556px. Overlay banner mengurangi
 * kapasitas sesuai tinggi banner-nya (top: menggeser awal konten;
 * bottom: menutup area bawah — diperlakukan konservatif).
 * Slide 1 cerita established: ekor riwayat percakapan + divider ganda
 * ikut dihitung; bila tidak muat bermargin, riwayat dipangkas ke 2 lalu
 * 1 bubble (meniru perilaku renderer) dan diberi peringatan.
 *
 * Contoh pemakaian:
 *   node tools/slide_planner.mjs samples/KAS-001/script.json
 *   node tools/slide_planner.mjs samples/KAS-001/script.json --out /tmp/rencana.json
 *   node tools/slide_planner.mjs naskah.json --margin 0.12
 *
 * Keluaran: ringkasan terbaca manusia ke stdout + JSON rencana
 * (ke stdout bila --out tidak diberikan; ke berkas bila diberikan,
 * ringkasan tetap ke stdout).
 */
import satori from 'satori';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// ------------------------------------------------------------------ font
const NOTO = '/usr/share/fonts/truetype/noto';
const FONTS = [
  { name: 'Noto Sans', data: readFileSync(`${NOTO}/NotoSans-Regular.ttf`), weight: 400, style: 'normal' },
  { name: 'Noto Sans', data: readFileSync(`${NOTO}/NotoSans-Bold.ttf`), weight: 700, style: 'normal' },
  { name: 'Noto Sans', data: readFileSync(`${NOTO}/NotoSans-Italic.ttf`), weight: 400, style: 'italic' },
];

// ------------------------------------------------- konstanta renderer (px @1080)
const K = 330 / 1080;               // skala model bubble spike
const CHAT_START_Y = 196 + 22;      // CHAT_TOP + 22
const CHAT_LIMIT_Y = 1920 - 132 - 14;
const CAPACITY = CHAT_LIMIT_Y - CHAT_START_Y;   // 1556
const MAX_BUBBLE_W = 842, PAD_X = 20, PAD_Y = 14, LINE_H = 57;
const QUOTE_H = 104;                // 96 + 8 ala dry_render
const TS_DROP = 34;                 // jam turun baris
const DIVIDER_H = 58;
const GAP = 6, GAP_SENDER_CHANGE = 8, GAP_DIVIDER = 16;
const NEAR_WRAP_RATIO = 0.95;       // ambang konservatif lipat baris
const TS_SLACK_MIN = 8;             // slack < ini = jam dekat ambang
const EMPTY_FILL = 0.35;            // di bawah ini: slide terlalu kosong

// ------------------------------------------------- pengukuran lebar via Satori
const widthCache = new Map();
async function measureWidth(text, { size = 44, bold = false, italic = false } = {}) {
  const key = `${size}|${bold ? 'b' : ''}${italic ? 'i' : ''}|${text}`;
  if (widthCache.has(key)) return widthCache.get(key);
  const el = {
    type: 'div',
    props: {
      style: { display: 'flex', width: 4000 },
      children: [{
        type: 'div',
        props: {
          style: {
            fontSize: size, whiteSpace: 'nowrap',
            fontWeight: bold ? 700 : 400, fontStyle: italic ? 'italic' : 'normal',
          },
          children: text,
        },
      }],
    },
  };
  const svg = await satori(el, { width: 4000, fonts: FONTS, debug: true });
  const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="transparent" stroke="#ff5757"/g)];
  const w = rects.length ? parseFloat(rects[rects.length - 1][3]) : 0;
  widthCache.set(key, w);
  return w;
}

/** Bungkus teks per kata persis gaya PIL wrap() dry_render (greedy,
 *  lebar kata utuh diukur sebagai string, bukan per huruf). */
async function wrapText(text, fontOpts, maxW) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: [''], widths: [0] };
  const lines = [];
  let cur = '';
  for (const word of words) {
    const trial = cur ? `${cur} ${word}` : word;
    if ((await measureWidth(trial, fontOpts)) <= maxW || !cur) cur = trial;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  const widths = [];
  for (const ln of lines) widths.push(await measureWidth(ln, fontOpts));
  return { lines, widths };
}

// ------------------------------------------------- model bubble Satori (spike)
function bubbleEl(msg) {
  const me = msg.sender === 'me';
  const deleted = msg.type === 'deleted';
  const children = [];
  if (msg.reply_to) {
    children.push({
      type: 'div',
      props: {
        style: {
          display: 'flex', flexDirection: 'column',
          backgroundColor: '#182229', borderRadius: 4,
          padding: '2.4px 3px', marginBottom: 8 * K,
        },
        children: [
          { type: 'div', props: { style: { fontSize: 33 * K, fontWeight: 700, lineHeight: 1.25, color: '#53bdeb' }, children: msg.reply_to.preview_sender || '' } },
          { type: 'div', props: { style: { fontSize: 35 * K, lineHeight: 1.25, color: '#cfd8dc' }, children: msg.reply_to.preview_text || '' } },
        ],
      },
    });
  }
  children.push({
    type: 'div',
    props: {
      style: {
        fontSize: 44 * K, lineHeight: 57 / 44, color: '#e9edef',
        fontStyle: deleted ? 'italic' : 'normal',
        marginLeft: deleted ? 48 * K : 0,
      },
      children: msg.content || '',
    },
  });
  return {
    type: 'div',
    props: {
      style: { display: 'flex', width: 330, justifyContent: me ? 'flex-end' : 'flex-start' },
      children: [{
        type: 'div',
        props: {
          style: {
            display: 'flex', flexDirection: 'column',
            maxWidth: MAX_BUBBLE_W * K,
            padding: `${14 * K}px ${20 * K}px`,
            backgroundColor: me ? '#005c4b' : '#202c33', borderRadius: 6,
          },
          children,
        },
      }],
    },
  };
}

function svgHeight(svg) {
  const m = svg.match(/height="([\d.]+)"/);
  return m ? parseFloat(m[1]) : null;
}

/** Jumlah baris menurut Satori murni: render teks saja selebar inner bubble. */
async function satoriLineCount(msg, innerMax) {
  const el = {
    type: 'div',
    props: {
      style: {
        width: innerMax * K, fontSize: 44 * K, lineHeight: 57 / 44,
        fontStyle: msg.type === 'deleted' ? 'italic' : 'normal',
      },
      children: msg.content || '',
    },
  };
  const svg = await satori(el, { width: Math.ceil(innerMax * K), fonts: FONTS });
  return Math.max(1, Math.round(svgHeight(svg) / (57 * K)));
}

// ------------------------------------------------- ukur satu pesan
async function measureMessage(msg) {
  const t = msg.type || 'text';
  const base = { id: msg.id, type: t, sender: msg.sender ?? null, flags: [] };

  if (t === 'date_divider') {
    return { ...base, basis: 'konstanta tetap', height_px: DIVIDER_H, lines: null };
  }

  if (t === 'text' || t === 'deleted') {
    const italic = t === 'deleted';
    const xoff = italic ? 48 : 0;
    const innerMax = MAX_BUBBLE_W - PAD_X * 2 - xoff;
    const { lines, widths } = await wrapText(msg.content || '', { size: 44, italic }, innerMax);
    const maxLineW = Math.max(...widths, 0);
    const lastW = widths[widths.length - 1] ?? 0;
    let linesUsed = lines.length;

    // aturan konservatif ambang lipat (kalibrasi wajib #2)
    let nearWrap = false;
    if (lines.length === 1 && maxLineW >= NEAR_WRAP_RATIO * innerMax) {
      nearWrap = true;
      linesUsed = 2;
      base.flags.push('dekat_ambang_lipat:+1baris');
    } else if (lastW >= NEAR_WRAP_RATIO * innerMax) {
      base.flags.push('baris_terakhir_nyaris_penuh');
    }

    // jumlah baris mesin kedua (Satori murni) — ambil yang lebih besar
    const lSatori = await satoriLineCount(msg, innerMax);
    if (lSatori !== lines.length) base.flags.push(`baris_beda_mesin:wrap=${lines.length},satori=${lSatori}`);
    linesUsed = Math.max(linesUsed, lSatori);

    // lebar bubble + keputusan jam (rumus dry_render, lebar terukur Satori)
    let contentW = maxLineW;
    if (msg.reply_to) {
      const qW = Math.max(
        await measureWidth(msg.reply_to.preview_sender || '', { size: 33, bold: true }),
        await measureWidth(msg.reply_to.preview_text || '', { size: 35 })) + 28;
      contentW = Math.max(contentW, qW);
    }
    let bw = Math.min(MAX_BUBBLE_W, contentW + xoff + PAD_X * 2);
    const tsW = (await measureWidth(msg.timestamp || '', { size: 28 })) + (msg.sender === 'me' ? 34 : 0);
    const needInline = lastW + xoff + 22 + tsW + PAD_X * 2;
    if (needInline > bw && needInline <= MAX_BUBBLE_W) bw = needInline;
    const slack = (bw - PAD_X * 2 - xoff) - (lastW + 22 + tsW);
    let tsInline = slack >= 0;
    if (tsInline && slack < TS_SLACK_MIN) {           // kalibrasi: jam dekat ambang
      tsInline = false;
      base.flags.push('jam_dekat_ambang:+34px');
    }
    const tsExtra = tsInline ? 0 : TS_DROP;

    const hFormula = PAD_Y + (msg.reply_to ? QUOTE_H : 0) + linesUsed * LINE_H + tsExtra + PAD_Y;
    const svg = await satori(bubbleEl(msg), { width: 330, fonts: FONTS });
    const hSatori = svgHeight(svg) / K + tsExtra;
    return {
      ...base, basis: 'satori', lines: linesUsed,
      height_px: Math.round(Math.max(hFormula, hSatori)),
      detail: {
        baris_wrap: lines.length, baris_satori: lSatori,
        lebar_baris_maks_px: Math.round(maxLineW), lebar_inner_px: innerMax,
        jam_sebaris: tsInline, tinggi_rumus_px: Math.round(hFormula),
        tinggi_satori_px: Math.round(hSatori),
      },
    };
  }

  if (t === 'image') {
    const cap = msg.caption || '';
    const capLines = cap ? (await wrapText(cap, { size: 44 }, 712 - PAD_X * 2)).lines.length : 0;
    const h = 10 + (msg.reply_to ? QUOTE_H : 0) + 470 + 8 + capLines * LINE_H + 34 + 10;
    return { ...base, basis: 'taksiran tetap (konstanta renderer; baris caption terukur)', height_px: h, lines: capLines };
  }

  if (t === 'voice_note') {
    return { ...base, basis: 'taksiran tetap (konstanta renderer)', height_px: PAD_Y + 66 + 32 + PAD_Y, lines: null };
  }

  if (t === 'missed_call') {
    const label = msg.label || 'Panggilan suara tak terjawab';
    const labLines = (await wrapText(label, { size: 40 }, 470)).lines.length;
    const h = PAD_Y + Math.max(58, labLines * 50) + 40 + 32 + PAD_Y;
    return { ...base, basis: 'taksiran tetap (konstanta renderer; baris label terukur)', height_px: h, lines: labLines };
  }

  base.flags.push('tipe_tak_dikenal:diukur-dengan-taksiran-bawaan-110px');
  return { ...base, basis: 'taksiran tetap (bawaan renderer)', height_px: 110, lines: null };
}

// ------------------------------------------------- tumpukan (meniru _measure dry_render)
function stackHeight(items) {
  let y = 0, prev = null;
  for (const it of items) {
    if (it.type === 'date_divider') { y += it.height_px + GAP_DIVIDER; prev = null; continue; }
    if (prev !== null && it.sender !== prev) y += GAP_SENDER_CHANGE;
    y += it.height_px + GAP;
    prev = it.sender;
  }
  return y;
}

async function bannerHeight(overlay) {
  if (!overlay?.text) return 0;
  const lines = (await wrapText(overlay.text, { size: 36, bold: true }, 1080 - 120)).lines.length;
  return lines * 50 + 28;
}

// ------------------------------------------------- utama
async function main() {
  const argv = process.argv.slice(2);
  const scriptPath = argv.find(a => !a.startsWith('--'));
  if (!scriptPath) {
    console.error('pemakaian: node tools/slide_planner.mjs <script.json> [--out rencana.json] [--margin 0.10]');
    process.exit(2);
  }
  const outIdx = argv.indexOf('--out');
  const outPath = outIdx >= 0 ? argv[outIdx + 1] : null;
  const mIdx = argv.indexOf('--margin');
  const margin = mIdx >= 0 ? parseFloat(argv[mIdx + 1]) : 0.10;
  if (!(margin >= 0.10)) {
    console.error('margin keamanan tumpukan tidak boleh di bawah 0.10 (aturan kalibrasi uji pasang)');
    process.exit(2);
  }

  const script = JSON.parse(readFileSync(resolve(scriptPath), 'utf8'));
  const meta = script.story_meta || {};
  const safety = 1 + margin;

  // ukur semua pesan sekali (cache per id objek pesan)
  const measured = new Map();
  async function mm(msg) {
    if (!measured.has(msg)) measured.set(msg, await measureMessage(msg));
    return measured.get(msg);
  }

  const warnings = [];
  if (!Array.isArray(script.slides)) {
    throw new Error('struktur script tidak memiliki daftar "slides"');
  }
  if (script.slides.length === 0) {
    warnings.push('naskah tidak memiliki slide — rencana kosong; script_lint akan menggagalkan naskah ini');
  }
  const blocks = [];   // blok beat = slide asli, atomik
  for (const sl of script.slides) {
    const items = [];
    let historyKept = null;
    // slide 1 established: ekor riwayat + divider ganda ikut dihitung
    if (sl.slide_number === 1 && script.conversation_history?.messages?.length) {
      const hist = script.conversation_history;
      const divHist = { id: 'hist_div', type: 'date_divider' };
      const divToday = { id: 'today_div', type: 'date_divider' };
      const scene = [];
      for (const m of sl.messages) scene.push(await mm(m));
      const cap1 = CAPACITY - (sl.overlay_text?.position === 'top_banner' ? (await bannerHeight(sl.overlay_text)) + 16 : 0);
      let chosen = null;
      for (const keep of [...new Set([hist.messages.length, 2, 1])]) {
        const trial = [{ ...divHist, basis: 'konstanta tetap', height_px: DIVIDER_H, lines: null, sender: null, flags: [] }];
        for (const m of hist.messages.slice(hist.messages.length - keep)) trial.push(await mm(m));
        trial.push({ ...divToday, basis: 'konstanta tetap', height_px: DIVIDER_H, lines: null, sender: null, flags: [] });
        const full = [...trial, ...scene];
        if (stackHeight(full) * safety <= cap1 || keep === 1) { chosen = full; historyKept = keep; break; }
      }
      if (historyKept < hist.messages.length) {
        warnings.push(`slide 1: riwayat dipangkas ke ${historyKept} dari ${hist.messages.length} bubble agar muat bermargin (meniru perilaku renderer)`);
      }
      items.push(...chosen);
    } else {
      for (const m of sl.messages) items.push(await mm(m));
    }

    let cap = CAPACITY;
    if (sl.overlay_text?.position === 'top_banner') cap -= (await bannerHeight(sl.overlay_text)) + 16;
    if (sl.overlay_text?.position === 'bottom_banner') {
      cap -= (await bannerHeight(sl.overlay_text)) + 12;
      warnings.push(`slide ${sl.slide_number}: overlay bottom_banner menutup area bawah — kapasitas dikurangi konservatif`);
    }
    const stack = stackHeight(items);
    blocks.push({
      slide_asli: sl.slide_number,
      contains_reveal: !!sl.contains_reveal,
      ig_extension: !!sl.ig_extension,
      has_overlay: !!sl.overlay_text,
      history_kept: historyKept,
      items, stack_px: stack, capacity_px: cap,
    });
  }

  // penilaian per slide asli
  const perOriginal = blocks.map(b => {
    const fill = b.stack_px / b.capacity_px;
    let status = 'pas';
    if (b.stack_px > b.capacity_px) status = 'luber';
    else if (b.stack_px * safety > b.capacity_px) status = 'ketat (lolos tanpa margin)';
    else if (fill < EMPTY_FILL) status = 'terlalu kosong';
    const w = [];
    if (status === 'luber') w.push('tinggi tumpukan melebihi kapasitas layar — render akan overflow');
    if (status === 'ketat (lolos tanpa margin)') w.push('muat hanya tanpa margin keamanan 10% — rawan luber oleh pesan ambang');
    if (status === 'terlalu kosong') w.push(`slide terlalu kosong (terisi ${(fill * 100).toFixed(0)}% kapasitas)`);
    for (const it of b.items) if (it.flags?.length) w.push(`${it.id}: ${it.flags.join(', ')}`);
    return {
      slide: b.slide_asli, jumlah_pesan: b.items.length,
      tinggi_terprediksi_px: b.stack_px, kapasitas_px: b.capacity_px,
      terisi_persen: Math.round(fill * 1000) / 10, status, peringatan: w,
    };
  });

  // pengepakan greedy: blok beat atomik -> slide rencana
  const planned = [];
  let cur = null;
  const closeCur = () => { if (cur) { planned.push(cur); cur = null; } };
  for (const b of blocks) {
    if (b.ig_extension) {
      closeCur();
      planned.push({ blocks: [b], standalone: 'ig_extension' });
      continue;
    }
    if (b.has_overlay) closeCur();                    // blok ber-overlay membuka slide baru
    if (!cur) cur = { blocks: [], standalone: null };
    const trialH = cur.blocks.reduce((s, x) => s + x.stack_px, 0) + b.stack_px;
    const cap = cur.blocks[0]?.capacity_px ?? b.capacity_px;
    if (cur.blocks.length && trialH * safety > cap) {
      closeCur();
      cur = { blocks: [b], standalone: null };
    } else {
      cur.blocks.push(b);
    }
    if (b.stack_px * safety > b.capacity_px) {
      warnings.push(`blok beat slide ${b.slide_asli} sendirian (${b.stack_px}px) melebihi kapasitas bermargin (${b.capacity_px}px) — pertimbangkan memecah beat ini secara manual; perencana tidak memecah beat`);
    }
    if (b.contains_reveal) closeCur();               // reveal selalu menutup slide rencana
  }
  closeCur();

  const plannedOut = planned.map((p, i) => {
    const stack = p.blocks.reduce((s, x) => s + x.stack_px, 0);
    const cap = p.blocks[0].capacity_px;
    const fill = stack / cap;
    const w = [];
    if (p.standalone === 'ig_extension') w.push('slide ekstensi IG — berdiri sendiri sesuai naskah');
    if (stack * safety > cap) w.push('melebihi kapasitas bermargin — lihat peringatan blok beat');
    if (fill < EMPTY_FILL && p.blocks.length === 1) w.push(`slide rencana terlalu kosong (terisi ${(fill * 100).toFixed(0)}%)`);
    for (const b of p.blocks) for (const it of b.items) if (it.flags?.length) w.push(`${it.id}: ${it.flags.join(', ')}`);
    return {
      slide_rencana: i + 1,
      dari_slide_asli: p.blocks.map(b => b.slide_asli),
      jumlah_pesan: p.blocks.reduce((s, x) => s + x.items.length, 0),
      tinggi_terprediksi_px: stack,
      tinggi_dengan_margin_px: Math.round(stack * safety),
      kapasitas_px: cap,
      terisi_persen: Math.round(fill * 1000) / 10,
      status: stack * safety <= cap ? 'muat' : 'melebihi kapasitas bermargin',
      peringatan: w,
    };
  });

  // perbandingan ringkas vs struktur asli
  const sameGrouping = plannedOut.length === blocks.length &&
    plannedOut.every((p, i) => p.dari_slide_asli.length === 1 && p.dari_slide_asli[0] === blocks[i].slide_asli);
  const comparison = {
    jumlah_slide_asli: blocks.length,
    jumlah_slide_rencana: plannedOut.length,
    pengelompokan_sama: sameGrouping,
    catatan: sameGrouping
      ? 'usulan perencana sama dengan struktur naskah'
      : 'usulan perencana berbeda dari struktur naskah — lihat rincian per slide rencana (blok beat tidak pernah dipecah; perbedaan selalu berupa penggabungan blok yang muat bermargin, atau blok yang berdiri sendiri)',
  };

  const allMessages = [];
  for (const b of blocks) for (const it of b.items) allMessages.push({ slide_asli: b.slide_asli, ...it });

  const plan = {
    tool: 'slide_planner v1 (Ide 2)',
    story_id: meta.story_id, part: meta.part_number,
    script: resolve(scriptPath),
    mesin_ukur: 'satori (tinggi bubble teks) + konstanta dry_render (non-teks)',
    kalibrasi: {
      margin_keamanan_tumpukan: margin,
      ambang_lipat_konservatif: `lebar baris tunggal >= ${NEAR_WRAP_RATIO * 100}% lebar inner -> +1 baris`,
      jam_dekat_ambang: `slack < ${TS_SLACK_MIN}px -> jam dihitung turun baris (+${TS_DROP}px)`,
    },
    kapasitas_dasar_px: CAPACITY,
    penilaian_slide_asli: perOriginal,
    rencana_slide: plannedOut,
    perbandingan: comparison,
    peringatan_global: warnings,
    pesan_terukur: allMessages,
  };

  // ringkasan manusia
  const L = [];
  L.push(`Perencana Kepadatan Slide — ${meta.story_id} Part ${meta.part_number}`);
  L.push(`kapasitas dasar ${CAPACITY}px/slide (9:16), margin keamanan ${(margin * 100).toFixed(0)}%`);
  L.push('');
  L.push('Penilaian slide asli:');
  for (const s of perOriginal) {
    L.push(`  slide ${s.slide} asli: ${s.jumlah_pesan} pesan, ${s.tinggi_terprediksi_px}px dari ${s.kapasitas_px}px (${s.terisi_persen}%) — ${s.status}`);
  }
  L.push('');
  L.push(`Rencana usulan (${plannedOut.length} slide dari ${blocks.length} slide asli):`);
  for (const p of plannedOut) {
    L.push(`  slide rencana ${p.slide_rencana} (dari slide asli ${p.dari_slide_asli.join('+')}): ${p.jumlah_pesan} pesan, ${p.tinggi_terprediksi_px}px, dengan margin ${p.tinggi_dengan_margin_px}px dari ${p.kapasitas_px}px (${p.terisi_persen}%) — ${p.status}`);
    for (const w of p.peringatan) L.push(`    ! ${w}`);
  }
  if (warnings.length) {
    L.push('');
    L.push('Peringatan global:');
    for (const w of warnings) L.push(`  ! ${w}`);
  }
  L.push('');
  L.push('Catatan: usulan perencana bersifat peringatan, bukan gerbang — blok beat tidak pernah dipecah dan reveal selalu menutup slide rencana.');
  console.log(L.join('\n'));

  const json = JSON.stringify(plan, null, 2);
  if (outPath) {
    writeFileSync(resolve(outPath), json, 'utf8');
    console.log(`\nJSON rencana: ${resolve(outPath)}`);
  } else {
    console.log('\n' + json);
  }
}

main().catch(e => { console.error('GAGAL:', e && e.message ? e.message : e); process.exit(1); });
