'use strict';

/**
 * render.js — Mesin render Renderer Microservice (Agen 6, Master Brief bag. 3).
 *
 * Tanggung jawab:
 *  1. Memproses foto bukti dengan Sharp SEBELUM ditempel ke bubble chat:
 *     kompresi JPEG quality 62 + grain/noise halus (filter anti-AI agar foto
 *     menyatu seperti foto terkompresi WhatsApp).
 *  2. Merender slide Script JSON via Playwright Chromium pada DUA viewport
 *     NATIF (anchor A3/A5/A9 graph v1.1 — dual-viewport native):
 *       - Set "9_16": viewport 1080x1920, HANYA slide inti
 *         (ig_extension !== true) — untuk TikTok.
 *       - Set "4_5": viewport 1080x1350, SELURUH slide termasuk
 *         ig_extension === true, dirender NATIF pada viewport itu.
 *     TIDAK ada stretch non-uniform dan TIDAK ada pillarbox/batang hitam
 *     samping: setiap set adalah render Playwright tersendiri pada
 *     viewport-nya, dengan fitHistoryBubbles + autoFitMessages menjaga
 *     gelembung muat tanpa teks terpotong di kedua viewport.
 *  3. Circuit breaker validasi: jumlah file per set == jumlah slide set itu
 *     dan setiap file > 51200 byte (50 KiB). Gagal -> RENDER_FAILED.
 *     Pemutus arus yang sama ditegakkan untuk keluaran JPEG (.jpg).
 *  4. Validasi deterministik dasar sebelum render (validateScriptBasics,
 *     B-03) dan penegakan foto bukti: image_id tanpa foto asli menjadi
 *     RENDER_FAILED, kecuali mode dry-run eksplisit (B-13).
 *  5. Format keluaran opsional (options.format / field "format" pada
 *     POST /render-carousel): "png" (bawaan, perilaku regresi emas TIDAK
 *     berubah) atau "jpeg" (berkas slide-N.jpg, screenshot Playwright
 *     type jpeg quality 94, dimensi viewport persis sama — disiapkan
 *     untuk Instagram Graph API Fase 3 yang menolak .png). Nilai lain
 *     ditolak dengan RENDER_FAILED yang jelas.
 *
 * Output: {outputRoot}/{story_code}_Part{part}/9_16/slide-N.png|.jpg
 *         {outputRoot}/{story_code}_Part{part}/4_5/slide-N.png|.jpg
 *         + script.json dan raw_evidence_{image_id}.jpg di folder cerita.
 */

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { chromium } = require('playwright');
const { buildSlideHtml } = require('./template');

// Skema dual-viewport NATIF (anchor A3/A5/A9): dua render Playwright
// terpisah, tanpa pillarbox dan tanpa stretch.
const SIZE_9_16 = { key: '9_16', folder: '9_16', width: 1080, height: 1920, label: 'Native 9:16 (TikTok — slide inti saja)' };
const SIZE_4_5 = { key: '4_5', folder: '4_5', width: 1080, height: 1350, label: 'Native 4:5 (Instagram — semua slide incl. ig_extension)' };
const SIZES = [SIZE_9_16, SIZE_4_5];
// Alias kompatibilitas untuk konsumen lama (server.js hanya membaca SIZES).
const MASTER_SIZE = SIZE_9_16;
const IG_SIZE = SIZE_4_5;

const MIN_FILE_BYTES = 51200; // circuit breaker: setiap slide wajib > 51200 byte (50 KiB)
const EVIDENCE_JPEG_QUALITY = 62; // brief: kualitas JPEG foto bukti 60–65%
const SUPPORTED_FORMATS = ['png', 'jpeg']; // format screenshot slide yang didukung
const JPEG_QUALITY = 94; // kualitas screenshot JPEG slide (format: "jpeg")
const FORMAT_EXT = { png: 'png', jpeg: 'jpg' }; // format -> ekstensi berkas slide

/** Normalisasi + validasi options.format. Bawaan "png"; nilai lain ditolak jelas. */
function normalizeFormat(value) {
  if (value == null || value === '') return 'png';
  const fmt = String(value).toLowerCase();
  if (!SUPPORTED_FORMATS.includes(fmt)) {
    throw renderFailed(
      'Format tidak didukung: "' + String(value) + '" — format harus "png" atau "jpeg"',
      { format: String(value), supported_formats: SUPPORTED_FORMATS }
    );
  }
  return fmt;
}

function renderFailed(message, details) {
  const err = new Error(message);
  err.code = 'RENDER_FAILED';
  err.status = 'RENDER_FAILED';
  err.details = details || null;
  return err;
}

function sanitizeCode(value, fallback) {
  const cleaned = String(value == null ? '' : value).replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

// ------------------------------------------------------- foto bukti (Sharp)

/**
 * Ubah berbagai bentuk input foto bukti menjadi Buffer mentah.
 * Bentuk yang didukung per nilai map images[image_id]:
 *   - string path file lokal            "/path/foto.jpg"
 *   - string data-URI                   "data:image/jpeg;base64,...."
 *   - string base64 polos (panjang)
 *   - { path } | { base64 } | { data: number[] } | { buffer: number[] }
 *   - Buffer langsung
 */
async function resolveEvidenceBuffer(value) {
  if (!value) return null;
  if (Buffer.isBuffer(value)) return value;

  if (typeof value === 'string') {
    if (value.startsWith('data:')) {
      const comma = value.indexOf(',');
      if (comma > 0) return Buffer.from(value.slice(comma + 1), 'base64');
      return null;
    }
    if (fs.existsSync(value)) {
      return fsp.readFile(value);
    }
    // Base64 polos (tanpa prefix) — heuristik konservatif.
    if (/^[A-Za-z0-9+/=\s]+$/.test(value) && value.replace(/\s/g, '').length >= 200) {
      return Buffer.from(value, 'base64');
    }
    return null;
  }

  if (typeof value === 'object') {
    if (value.path && fs.existsSync(value.path)) return fsp.readFile(value.path);
    if (typeof value.base64 === 'string') return Buffer.from(value.base64, 'base64');
    if (Array.isArray(value.data)) return Buffer.from(value.data);
    if (Array.isArray(value.buffer)) return Buffer.from(value.buffer);
    if (value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
  }
  return null;
}

/** Buffer noise RGBA acak (alpha rendah) untuk grain ala kompresi WhatsApp. */
function makeNoiseRaw(width, height, alpha) {
  const buf = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const g = 96 + Math.floor(Math.random() * 96); // abu-abu 96..191
    const o = i * 4;
    buf[o] = g;
    buf[o + 1] = g;
    buf[o + 2] = g;
    buf[o + 3] = alpha;
  }
  return buf;
}

/**
 * Filter anti-AI untuk foto bukti:
 * resize wajar -> composite grain/noise -> JPEG quality 62.
 * Mengembalikan Buffer JPEG hasil proses. Fallback aman: JPEG q62 polos.
 */
async function processEvidenceImage(inputBuffer) {
  if (!inputBuffer || inputBuffer.length === 0) {
    throw renderFailed('Buffer foto bukti kosong');
  }
  try {
    const resized = sharp(inputBuffer).rotate().resize({
      width: 900,
      height: 900,
      fit: 'inside',
      withoutEnlargement: true,
    });
    const baseBuffer = await resized.png().toBuffer();
    const meta = await sharp(baseBuffer).metadata();
    const width = meta.width || 900;
    const height = meta.height || 900;

    const noisePng = await sharp(makeNoiseRaw(width, height, 26), {
      raw: { width, height, channels: 4 },
    })
      .png()
      .toBuffer();

    return await sharp(baseBuffer)
      .composite([{ input: noisePng, blend: 'over' }])
      .jpeg({ quality: EVIDENCE_JPEG_QUALITY, chromaSubsampling: '4:2:0' })
      .toBuffer();
  } catch (err) {
    if (err && err.code === 'RENDER_FAILED') throw err;
    // Fallback: tetap turunkan ke JPEG q62 walau tahap noise gagal.
    console.error('PERINGATAN: tahap proses bukti (resize/noise) gagal, memakai JPEG polos: ' + (err && err.message ? err.message : String(err)));
    return sharp(inputBuffer).rotate().jpeg({ quality: EVIDENCE_JPEG_QUALITY }).toBuffer();
  }
}

/** Placeholder buram untuk dry-run bila foto bukti belum tersedia (Gemini belum ada). */
async function makePlaceholderEvidenceBuffer(label) {
  const text = String(label || 'FOTO BUKTI').slice(0, 40);
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='900' height='700'>" +
    "<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>" +
    "<stop offset='0' stop-color='#3d4a42'/><stop offset='1' stop-color='#10161a'/></linearGradient></defs>" +
    "<rect width='900' height='700' fill='url(#g)'/>" +
    "<circle cx='680' cy='140' r='90' fill='#55665c' opacity='0.6'/>" +
    "<rect x='70' y='430' width='760' height='180' rx='18' fill='#1d2921' opacity='0.75'/>" +
    "<text x='450' y='535' font-family='sans-serif' font-size='44' fill='#9fb3a8' text-anchor='middle'>" +
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;') +
    '</text></svg>';
  return sharp(Buffer.from(svg)).blur(6).jpeg({ quality: 70 }).toBuffer();
}

/**
 * Siapkan seluruh foto bukti untuk satu Script JSON.
 * @returns {{ dataUris: Object<string,string>, rawBuffers: Map<string,Buffer>, placeholders: string[] }}
 *   dataUris   : image_id -> "data:image/jpeg;base64,..." (SUDAH diproses Sharp)
 *   rawBuffers : image_id -> buffer asli (untuk arsip raw_evidence)
 */
async function prepareEvidence(script, images) {
  const imageMap = images || {};
  const ids = new Set();
  for (const slide of (script && script.slides) || []) {
    for (const msg of slide.messages || []) {
      if (msg && msg.type === 'image' && msg.image_id) ids.add(msg.image_id);
    }
  }

  const dataUris = {};
  const rawBuffers = new Map();
  const placeholders = [];

  for (const imageId of ids) {
    let raw = null;
    try {
      raw = await resolveEvidenceBuffer(imageMap[imageId]);
    } catch (_) {
      raw = null;
    }
    if (!raw) {
      raw = await makePlaceholderEvidenceBuffer('FOTO BUKTI · ' + imageId);
      placeholders.push(imageId);
    }
    rawBuffers.set(imageId, raw);
    const processed = await processEvidenceImage(raw);
    dataUris[imageId] = 'data:image/jpeg;base64,' + processed.toString('base64');
  }

  return { dataUris, rawBuffers, placeholders };
}

// ------------------------------------------------------------- validasi

const MESSAGE_TYPES = ['text', 'image', 'deleted', 'missed_call', 'voice_note', 'date_divider'];

/**
 * Validasi deterministik dasar Script JSON sebelum render (B-03).
 * Ini BUKAN pengganti tools/script_lint.py (gerbang pra-QC yang lengkap);
 * ini jaring pengaman terakhir di jalur render agar script cacat gagal
 * MURAH dan JELAS di sini, bukan menghasilkan screenshot dengan nilai
 * karangan. Melempar Error berkode RENDER_FAILED berisi daftar masalah.
 */
function validateScriptBasics(script) {
  const problems = [];
  if (!script || typeof script !== 'object') {
    throw renderFailed('Script JSON tidak valid: bukan objek');
  }
  const meta = script.story_meta || {};
  if (!meta.story_id) problems.push('story_meta.story_id kosong');
  if (!Number.isInteger(meta.part_number) || meta.part_number < 1) {
    problems.push('story_meta.part_number tidak sah');
  }
  const device = script.device_config || {};
  if (!device.contact_name) problems.push('device_config.contact_name kosong');

  const convType = meta.conversation_type || 'established';
  if (convType === 'first_contact' && !meta.first_contact_reason) {
    problems.push('conversation_type=first_contact tanpa first_contact_reason');
  }
  if (convType !== 'first_contact') {
    const hist = script.conversation_history;
    if (!hist || !Array.isArray(hist.messages) || hist.messages.length === 0) {
      problems.push('conversation_type=established tanpa conversation_history');
    }
  }

  const checkMessage = (m, where) => {
    if (!m || !m.id) { problems.push(where + ': pesan tanpa id'); return; }
    if (!MESSAGE_TYPES.includes(m.type)) {
      problems.push(where + '/' + m.id + ': type tidak dikenal "' + m.type + '"');
      return;
    }
    if (m.type === 'voice_note' &&
        (!Number.isInteger(m.duration_seconds) || m.duration_seconds < 1)) {
      problems.push(where + '/' + m.id + ': voice_note tanpa duration_seconds (D-01)');
    }
    if (m.type === 'date_divider' && !m.date_label) {
      problems.push(where + '/' + m.id + ': date_divider tanpa date_label (D-02)');
    }
    if (m.type === 'image' && !m.image_id) {
      problems.push(where + '/' + m.id + ': image tanpa image_id');
    }
    if (m.type === 'missed_call' && m.read_status != null) {
      problems.push(where + '/' + m.id + ': missed_call tidak boleh membawa read_status');
    }
    if (m.type === 'deleted' && m.content != null && m.content !== '' &&
        m.content !== 'Pesan ini telah dihapus') {
      problems.push(where + '/' + m.id + ': content pesan deleted harus teks standar/kosong (A-05)');
    }
  };

  if (script.conversation_history && Array.isArray(script.conversation_history.messages)) {
    script.conversation_history.messages.forEach((m) => checkMessage(m, 'riwayat'));
  }
  (script.slides || []).forEach((slide) => {
    const where = 'slide ' + (slide && slide.slide_number);
    const sb = (slide && slide.status_bar) || {};
    for (const f of ['time', 'battery_percent', 'signal_bars', 'network']) {
      if (sb[f] == null || sb[f] === '') problems.push(where + ': status_bar.' + f + ' kosong');
    }
    ((slide && slide.messages) || []).forEach((m) => checkMessage(m, where));
  });

  if (problems.length > 0) {
    throw renderFailed('Script JSON tidak valid: ' + problems.join('; '), { problems });
  }
}

// ------------------------------------------------------------- render inti

/**
 * Untuk slide 1: sembunyikan bubble riwayat TERAPAL satu per satu sampai
 * konten muat (tanpa penskalaan), meniru fallback dry_render.py — divider
 * ganda (label riwayat + "Hari ini") TIDAK pernah disembunyikan (B-02).
 */
async function fitHistoryBubbles(page) {
  await page.evaluate(() => {
    const el = document.querySelector('.messages');
    if (!el) return;
    const fits = () => {
      const last = el.lastElementChild;
      if (!last) return true;
      const elRect = el.getBoundingClientRect();
      const lastRect = last.getBoundingClientRect();
      return lastRect.bottom <= elRect.bottom + 4;
    };
    let guard = 0;
    while (!fits() && guard < 12) {
      const visible = Array.from(el.querySelectorAll('.hist-msg'))
        .filter((n) => n.style.display !== 'none');
      if (visible.length <= 1) break;
      visible[0].style.display = 'none';
      guard += 1;
    }
  });
}

/**
 * Kecilkan konten .messages secara visual bila meluber (anti teks terpotong).
 * Kompensasi HANYA pada height (100/scale%): kotak layout dibuat lebih
 * tinggi agar konten muat, lalu scale mengembalikannya ke viewport.
 * DILARANG mengompensasi width dengan cara yang sama: lebar layout yang
 * melewati viewport membuat gelembung tepi terpotong secara horizontal
 * (terbukti pada set 4_5 slide 1 sebelum perbaikan ini — teks terpotong
 * di tepi kanan dan kiri). Lebar tetap 100%; scale mengecilkan lebar
 * visual ke arah origin (top center) tanpa pernah keluar viewport.
 */
async function autoFitMessages(page) {
  await page.evaluate(() => {
    const el = document.querySelector('.messages');
    if (!el) return;
    let scale = 1;
    // Ukur tinggi visual konten anak terakhir (rect sudah termasuk transform).
    const fits = () => {
      const last = el.lastElementChild;
      if (!last) return true;
      const elRect = el.getBoundingClientRect();
      const lastRect = last.getBoundingClientRect();
      return lastRect.bottom <= elRect.bottom + 4;
    };
    let guard = 0;
    while (!fits() && scale > 0.55 && guard < 20) {
      scale -= 0.05;
      guard += 1;
      el.style.transform = 'scale(' + scale.toFixed(2) + ')';
      el.style.height = 100 / scale + '%';
    }
  });
}

async function validateSizeDir(dir, expectedCount, format) {
  const ext = FORMAT_EXT[normalizeFormat(format)] || 'png';
  const slideRe = new RegExp('^slide-\\d+\\.' + ext + '$', 'i');
  const entries = (await fsp.readdir(dir)).filter((f) => slideRe.test(f));
  const files = [];
  for (const name of entries.sort()) {
    const stat = await fsp.stat(path.join(dir, name));
    files.push({ file: name, size_bytes: stat.size });
  }
  const problems = [];
  if (files.length !== expectedCount) {
    problems.push('jumlah file ' + files.length + ' != jumlah slide ' + expectedCount);
  }
  for (const f of files) {
    if (f.size_bytes <= MIN_FILE_BYTES) {
      problems.push(f.file + ' hanya ' + f.size_bytes + ' byte (<= ' + MIN_FILE_BYTES + ')');
    }
  }
  return { ok: problems.length === 0, problems, files };
}

/**
 * Render SATU set slide secara NATIF pada viewport `size` lewat Playwright.
 * Setiap slide dirender dari HTML-nya sendiri pada ukuran viewport itu —
 * bukan turunan/resize dari set lain. fitHistoryBubbles (slide 1) dan
 * autoFitMessages (semua slide) menjaga konten muat tanpa teks terpotong
 * di viewport tinggi (1920) maupun pendek (1350).
 *
 * @returns {Promise<Array>} daftar file { slide, file, path, absolute_path, size_bytes }
 */
async function renderSlideSet(browser, script, slidesToRender, size, storyDir, storyFolderName, evidenceDataUris, format) {
  const fmt = normalizeFormat(format);
  const ext = FORMAT_EXT[fmt];
  const setDir = path.join(storyDir, size.folder);
  await fsp.mkdir(setDir, { recursive: true });
  const files = [];
  for (const slide of slidesToRender) {
    const slideNumber = Number(slide.slide_number || files.length + 1);
    const html = buildSlideHtml(script, slide, {
      width: size.width,
      height: size.height,
      evidence: evidenceDataUris,
    });
    const page = await browser.newPage({
      viewport: { width: size.width, height: size.height },
      deviceScaleFactor: 1,
    });
    try {
      await page.setContent(html, { waitUntil: 'load' });
      if (slideNumber === 1) await fitHistoryBubbles(page);
      await autoFitMessages(page);
      const fileName = 'slide-' + slideNumber + '.' + ext;
      const outPath = path.join(setDir, fileName);
      const shotOpts = { path: outPath, type: fmt };
      if (fmt === 'jpeg') shotOpts.quality = JPEG_QUALITY;
      await page.screenshot(shotOpts);
      const stat = await fsp.stat(outPath);
      files.push({
        slide: slideNumber,
        file: fileName,
        path: path.posix.join(storyFolderName, size.folder, fileName),
        absolute_path: outPath,
        size_bytes: stat.size,
      });
    } finally {
      await page.close().catch(() => {});
    }
  }
  return files;
}

/**
 * Render satu Script JSON lengkap menjadi dua set file native:
 * 9_16 (slide inti) dan 4_5 (semua slide).
 *
 * @param {object} script  Script JSON (kontrak brief bagian 4)
 * @param {object} [images] Map image_id -> path/buffer/base64 foto bukti (opsional)
 * @param {object} [options] { outputRoot, format } — format: "png" (bawaan)
 *   atau "jpeg" (.jpg quality 94); nilai lain -> RENDER_FAILED.
 * @returns {Promise<object>} ringkasan hasil + daftar file & ukuran byte per set
 * @throws Error berkode RENDER_FAILED bila validasi circuit breaker gagal
 */
async function renderCarousel(script, images, options) {
  const opts = options || {};
  const format = normalizeFormat(opts.format);
  const outputRoot = opts.outputRoot || process.env.OUTPUT_DIR || path.join(__dirname, '..', 'output');

  if (!script || !Array.isArray(script.slides) || script.slides.length === 0) {
    throw renderFailed('Script JSON tidak valid: field "slides" kosong / bukan array');
  }
  validateScriptBasics(script);

  // B-13: placeholder foto bukti = RENDER_FAILED, kecuali mode dry-run
  // eksplisit (Fase 1 lokal tanpa Gemini): options.allowPlaceholders,
  // payload "dry_run": true (diteruskan server.js), atau env
  // ALLOW_PLACEHOLDER_EVIDENCE=1.
  const allowPlaceholders = Boolean(opts.allowPlaceholders) ||
    process.env.ALLOW_PLACEHOLDER_EVIDENCE === '1';

  const meta = script.story_meta || {};
  const storyCode = sanitizeCode(meta.story_id || meta.story_code || 'STORY', 'STORY');
  const partNumber = Number(meta.part_number || 1) || 1;
  const storyFolderName = storyCode + '_Part' + partNumber;
  const storyDir = path.join(outputRoot, storyFolderName);
  await fsp.mkdir(storyDir, { recursive: true });

  // Arsip pendukung di folder cerita (tidak mengganggu hitungan slide).
  await fsp.writeFile(path.join(storyDir, 'script.json'), JSON.stringify(script, null, 2), 'utf8');

  const evidence = await prepareEvidence(script, images || {});
  if (evidence.placeholders.length > 0 && !allowPlaceholders) {
    throw renderFailed(
      'Foto bukti tidak tersedia untuk image_id: ' + evidence.placeholders.join(', ') +
      ' — placeholder dilarang di luar mode dry-run (B-13)',
      { evidence_placeholders: evidence.placeholders }
    );
  }
  for (const [imageId, raw] of evidence.rawBuffers.entries()) {
    const safeId = sanitizeCode(imageId, 'evidence');
    await fsp.writeFile(path.join(storyDir, 'raw_evidence_' + safeId + '.jpg'), raw)
      .catch(e => console.error('PERINGATAN: gagal menulis arsip bukti mentah ' + safeId + ': ' + e.message));
  }

  const slides = [...script.slides].sort(
    (a, b) => Number(a.slide_number || 0) - Number(b.slide_number || 0)
  );

  // Pemisahan slide per set (kontrak ig_extension, script-schema.json):
  //   9_16 = slide inti saja (ig_extension !== true) untuk TikTok;
  //   4_5  = SELURUH slide (inti + ig_extension) untuk Instagram.
  const coreSlides = slides.filter((s) => s.ig_extension !== true);

  let browser = null;
  const perSize = {};
  const allFiles = [];

  try {
    browser = await chromium.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });

    const setPlan = [
      { size: SIZE_9_16, slidesToRender: coreSlides },
      { size: SIZE_4_5, slidesToRender: slides },
    ];

    for (const plan of setPlan) {
      const files = await renderSlideSet(
        browser, script, plan.slidesToRender, plan.size,
        storyDir, storyFolderName, evidence.dataUris, format
      );
      // ---- Circuit breaker per set: jumlah file + setiap file > 51200 byte ----
      const check = await validateSizeDir(path.join(storyDir, plan.size.folder), plan.slidesToRender.length, format);
      if (!check.ok) {
        throw renderFailed(
          'Validasi render gagal untuk set ' + plan.size.key + ': ' + check.problems.join('; '),
          { size: plan.size.key, problems: check.problems, files: check.files }
        );
      }
      perSize[plan.size.key] = {
        label: plan.size.label,
        width: plan.size.width,
        height: plan.size.height,
        folder: plan.size.folder,
        slide_count: files.length,
        files,
      };
      allFiles.push(...files);
    }
  } catch (err) {
    if (err && err.code === 'RENDER_FAILED') throw err;
    throw renderFailed('Render gagal: ' + (err && err.message ? err.message : String(err)));
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  return {
    story_code: storyCode,
    part_number: partNumber,
    story_folder: storyFolderName,
    story_dir: storyDir,
    format,
    slide_count: slides.length,
    core_slide_count: coreSlides.length,
    sizes: perSize,
    files: allFiles,
    evidence_placeholders: evidence.placeholders,
    validation: {
      min_file_bytes: MIN_FILE_BYTES,
      format,
      jpeg_quality: format === 'jpeg' ? JPEG_QUALITY : null,
      passed: true,
      method: 'dual-viewport native (tanpa pillarbox, tanpa stretch)',
      sets: {
        '9_16': { width: SIZE_9_16.width, height: SIZE_9_16.height, expected_files: coreSlides.length },
        '4_5': { width: SIZE_4_5.width, height: SIZE_4_5.height, expected_files: slides.length },
      },
    },
  };
}

module.exports = {
  SIZES,
  SIZE_9_16,
  SIZE_4_5,
  MASTER_SIZE,
  IG_SIZE,
  renderSlideSet,
  MIN_FILE_BYTES,
  SUPPORTED_FORMATS,
  JPEG_QUALITY,
  normalizeFormat,
  EVIDENCE_JPEG_QUALITY,
  renderCarousel,
  prepareEvidence,
  processEvidenceImage,
  resolveEvidenceBuffer,
  makePlaceholderEvidenceBuffer,
  renderFailed,
  validateScriptBasics,
};
