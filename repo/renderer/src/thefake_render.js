'use strict';

/**
 * thefake_render.js — Penggerak Headless Playwright ke Editor Web TheFake
 * (https://www.thefake.design/app?platform=whatsapp&mode=chat&panel=editor)
 *
 * Arsitektur v16.3.2 (Base 9:16 Smartphone-Proportional + Avatar WA Asli + Lokalisasi ID):
 *   1. Seluruh slide dirender pada proporsi ponsel 9:16 asli (`chatShareFormat = "short_video"`,
 *      lebar 405px CSS -> 1215x2160 native -> 1080x1920) agar ukuran huruf, header, avatar,
 *      voice note, dan jarak bubble 100% proporsional smartphone nyata (bebas efek melar tablet).
 *   2. Set `4_5` (1080x1350 untuk Instagram/Threads) diturunkan deterministik dari master 9:16:
 *      - `pillar_black` (default, gaya tombol Fit Instagram): layar 9:16 utuh 760x1350 di tengah
 *        dengan bingkai hitam simetris 160px di kiri & kanan.
 *      - `pillar_blur` (opsional): layar 9:16 utuh 760x1350 + ambient blur gelap WA di kiri-kanan.
 *      - `ig_crop` (opsional): potongan alami 1080x1350 dari master 1080x1920 tanpa bar bawah palsu.
 *   3. Foto profil kontak (`images.__contact_avatar__`) diinjeksi sebagai JPEG base64 ke `header.avatar`
 *      sekaligus avatar voice note; bila kontak nomor asing (+62/08) atau tanpa foto, memakai ikon
 *      siluet abu-abu asli WhatsApp Dark Mode (bukan bulatan huruf inisial generator!).
 *   4. Sebelum `onExportScreenshot()`, DOM `.preview-render-scope` ditambal deterministik:
 *      - Jam status bar atas dikunci ke `slide.status_bar.time`
 *      - Jam tiap bubble dikunci satu per satu ke `m.timestamp` asli di `script.json`
 *      - Teks sistem Inggris diterjemahkan ke WhatsApp Android Bahasa Indonesia asli.
 */

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const sharp = require('sharp');
const { chromium } = require('playwright');

const THEFAKE_EDITOR_URL = 'https://www.thefake.design/app?platform=whatsapp&mode=chat&panel=editor';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MIN_FILE_BYTES = 51200;
const EVIDENCE_JPEG_QUALITY = 83;

function sanitizeCode(value, fallback) {
  const cleaned = String(value == null ? '' : value).replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function makeNoiseRaw(width, height, alpha) {
  const buf = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height * 4; i += 4) {
    const g = 96 + Math.floor(Math.random() * 96);
    buf[i] = g;
    buf[i + 1] = g;
    buf[i + 2] = g;
    buf[i + 3] = alpha;
  }
  return buf;
}

async function resolveEvidenceBuffer(value) {
  if (!value) return null;
  if (Buffer.isBuffer(value)) return value;
  if (typeof value === 'string') {
    if (value.startsWith('data:')) {
      const comma = value.indexOf(',');
      return comma > 0 ? Buffer.from(value.slice(comma + 1), 'base64') : null;
    }
    if (fs.existsSync(value)) return fsp.readFile(value);
    if (/^[A-Za-z0-9+/=\s]+$/.test(value) && value.replace(/\s/g, '').length >= 200) {
      return Buffer.from(value, 'base64');
    }
  }
  return null;
}

/**
 * Bangun ikon profil default WhatsApp Android Dark Mode asli (lingkaran abu-abu kebiruan #627884
 * dengan siluet kepala & bahu halus #cfd8dc — BUKAN huruf inisial berwarna).
 */
async function makeWhatsAppDefaultSilhouetteDataUri() {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256' viewBox='0 0 256 256'>" +
    "<rect width='256' height='256' fill='#627884'/>" +
    "<circle cx='128' cy='98' r='44' fill='#cfd8dc'/>" +
    "<path d='M44 238 C44 178, 84 156, 128 156 C172 156, 212 178, 212 238 Z' fill='#cfd8dc'/>" +
    '</svg>';
  const jpg = await sharp(Buffer.from(svg)).jpeg({ quality: 86 }).toBuffer();
  return 'data:image/jpeg;base64,' + jpg.toString('base64');
}

function isUnsavedStrangerContact(contactName) {
  const s = String(contactName || '').trim().toLowerCase();
  if (!s) return true;
  if (/^(\+62|62|08)[\d\s-]{5,}$/.test(s)) return true;
  if (s.includes('nomor tidak dikenal') || s.includes('nomor asing') || s.includes('unknown')) return true;
  return false;
}

async function prepareAvatarDataUris(script, images) {
  const defaultSilhouette = await makeWhatsAppDefaultSilhouetteDataUri();
  const dev = (script && script.device_config) || {};
  const contactName = String(dev.contact_name || '');
  const imageMap = images || {};

  if (isUnsavedStrangerContact(contactName)) {
    return { contactAvatar: defaultSilhouette, myAvatar: defaultSilhouette, mode: 'wa-default-silhouette-stranger' };
  }

  const rawAvatar = await resolveEvidenceBuffer(imageMap.__contact_avatar__ || imageMap.contact_avatar);
  if (!rawAvatar) {
    return { contactAvatar: defaultSilhouette, myAvatar: defaultSilhouette, mode: 'wa-default-silhouette' };
  }

  try {
    // 2-tahap kompresi avatar WhatsApp asli: foto kamera -> re-encode thumbnail profil WA (320x320, 4:2:0 q78)
    const camAvatarJpg = await sharp(rawAvatar)
      .rotate()
      .resize({ width: 640, height: 640, fit: 'cover', position: 'attention', kernel: sharp.kernel.lanczos3 })
      .jpeg({ quality: 90 })
      .toBuffer();
    const jpg = await sharp(camAvatarJpg)
      .resize({ width: 320, height: 320, fit: 'cover', kernel: sharp.kernel.lanczos3 })
      .jpeg({ quality: 78, chromaSubsampling: '4:2:0' })
      .toBuffer();
    return {
      contactAvatar: 'data:image/jpeg;base64,' + jpg.toString('base64'),
      myAvatar: defaultSilhouette,
      mode: 'custom-photo-avatar',
    };
  } catch (_) {
    return { contactAvatar: defaultSilhouette, myAvatar: defaultSilhouette, mode: 'wa-default-silhouette-fallback' };
  }
}

async function makeRealisticRoomEvidenceBuffer() {
  const w = 720;
  const h = 960;
  const raw = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 3;
      const wall = y < 580;
      let r = wall ? 34 : 46;
      let g = wall ? 40 : 48;
      let b = wall ? 44 : 50;
      if (x > 55 && x < 290 && y > 90 && y < 780) {
        r = 22; g = 29; b = 34;
        if (x < 68 || x > 277 || y < 103 || y > 767) { r = 74; g = 82; b = 88; }
      }
      const dx = x - 140;
      const dy = (y - 725) * 1.8;
      if (dx * dx + dy * dy < 38 * 38) { r = 10; g = 11; b = 13; }
      if (x > 340 && x < 670 && y > 430 && y < 650) { r = 64; g = 52; b = 42; }
      if (y < 38 && x > 220 && x < 510) { r = 165; g = 182; b = 190; }
      const grain = ((x * 73 + y * 137) % 19) - 9;
      raw[idx] = Math.max(0, Math.min(255, r + grain));
      raw[idx + 1] = Math.max(0, Math.min(255, g + grain));
      raw[idx + 2] = Math.max(0, Math.min(255, b + grain));
    }
  }
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } })
    .blur(1.4)
    .jpeg({ quality: EVIDENCE_JPEG_QUALITY })
    .toBuffer();
}

async function applyAdaptivePhoneAndWhatsAppPipeline(rawBuffer, cameraGrade) {
  const grade = String(cameraGrade || 'clear_handheld').toLowerCase();
  // Tahap 1: Fisika optik kamera HP adaptif sesuai konteks adegan di skrip (tidak kaku!)
  let cameraStagePng;
  let cameraJpegQ = 90;
  let waJpegQ = 75;
  let waMaxEdge = 1280;

  if (grade === 'dim_lowlight_zoom') {
    // Konteks gelap/temaram/CCTV/digital pinch-zoom jarak jauh: resolusi optik sedikit lunak + shutter drag + luma sensor halus
    const softZoom = await sharp(rawBuffer)
      .rotate()
      .resize({ width: 680, height: 680, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    const up = await sharp(softZoom)
      .resize({ width: 980, height: 980, fit: 'inside', kernel: sharp.kernel.cubic })
      .convolve({
        width: 5,
        height: 5,
        kernel: [
          0.05, 0.00, 0.00, 0.00, 0.00,
          0.00, 0.16, 0.04, 0.00, 0.00,
          0.00, 0.04, 0.42, 0.04, 0.00,
          0.00, 0.00, 0.04, 0.16, 0.00,
          0.00, 0.00, 0.00, 0.00, 0.05,
        ],
      })
      .png()
      .toBuffer();
    const m = await sharp(up).metadata();
    const lumaGrain = await sharp(makeNoiseRaw(m.width || 720, m.height || 960, 10), {
      raw: { width: m.width || 720, height: m.height || 960, channels: 4 },
    }).png().toBuffer();
    cameraStagePng = await sharp(up).composite([{ input: lumaGrain, blend: 'over' }]).png().toBuffer();
    cameraJpegQ = 83;
    waJpegQ = 69;
    waMaxEdge = 1080;
  } else if (grade === 'hurried_motion') {
    // Konteks memotret diam-diam / sambil jalan / panik / mengintip: sensor HP modern tetap jernih namun ada directional motion blur tangan
    const base = await sharp(rawBuffer)
      .rotate()
      .resize({ width: 1152, height: 1152, fit: 'inside', withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
      .convolve({
        width: 5,
        height: 5,
        kernel: [
          0.06, 0.00, 0.00, 0.00, 0.00,
          0.00, 0.17, 0.03, 0.00, 0.00,
          0.00, 0.03, 0.42, 0.03, 0.00,
          0.00, 0.00, 0.03, 0.17, 0.00,
          0.00, 0.00, 0.00, 0.00, 0.06,
        ],
      })
      .png()
      .toBuffer();
    const m = await sharp(base).metadata();
    const microGrain = await sharp(makeNoiseRaw(m.width || 864, m.height || 1152, 5), {
      raw: { width: m.width || 864, height: m.height || 1152, channels: 4 },
    }).png().toBuffer();
    cameraStagePng = await sharp(base).composite([{ input: microGrain, blend: 'over' }]).png().toBuffer();
    cameraJpegQ = 87;
    waJpegQ = 72;
    waMaxEdge = 1152;
  } else {
    // Konteks terang / memotret barang, struk, meja, dokumen, layar dari dekat (`clear_handheld`): tajam kamera HP modern + micro-handshake tipis
    cameraStagePng = await sharp(rawBuffer)
      .rotate()
      .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
      .convolve({
        width: 3,
        height: 3,
        kernel: [
          0.06, 0.00, 0.00,
          0.00, 0.88, 0.00,
          0.00, 0.00, 0.06,
        ],
      })
      .png()
      .toBuffer();
    cameraJpegQ = 91;
    waJpegQ = 75;
    waMaxEdge = 1280;
  }

  // Tahap 2 (WAJIB): Simulasi kuantisasi ganda pengiriman WhatsApp Standard (Camera JPEG -> WA Media Encoder 4:2:0)
  const phoneOriginalJpeg = await sharp(cameraStagePng)
    .jpeg({ quality: cameraJpegQ, chromaSubsampling: '4:2:0' })
    .toBuffer();
  return sharp(phoneOriginalJpeg)
    .resize({ width: waMaxEdge, height: waMaxEdge, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: waJpegQ, chromaSubsampling: '4:2:0' })
    .toBuffer();
}

async function prepareEvidenceDataUris(script, images, allowPlaceholders) {
  const imageMap = images || {};
  const gradeMap = (imageMap && typeof imageMap.__camera_grades__ === 'object' && imageMap.__camera_grades__) || {};
  const ids = new Set();
  for (const sl of (script && script.slides) || []) {
    for (const m of sl.messages || []) {
      if (m && m.type === 'image' && m.image_id) ids.add(m.image_id);
    }
  }
  const dataUris = {};
  for (const imageId of ids) {
    let raw = await resolveEvidenceBuffer(imageMap[imageId]);
    if (!raw) {
      if (!allowPlaceholders) {
        throw new Error(`Foto bukti wajib ada untuk image_id=${imageId}`);
      }
      raw = await makeRealisticRoomEvidenceBuffer();
    }
    const processed = await applyAdaptivePhoneAndWhatsAppPipeline(raw, gradeMap[imageId]);
    dataUris[imageId] = 'data:image/jpeg;base64,' + processed.toString('base64');
  }
  return dataUris;
}

function buildTheFakeSlideState(script, slide, evidenceUris, avatars, slideIdx, allSlidesArg) {
  const meta = (script && script.story_meta) || {};
  const dev = (script && script.device_config) || {};
  const sb = (slide && slide.status_bar) || {};
  const convType = meta.conversation_type || 'established';
  const history = script && script.conversation_history;
  const contactName = String(dev.contact_name || 'Kontak');
  const allSlides = Array.isArray(allSlidesArg) && allSlidesArg.length > 0
    ? allSlidesArg
    : ((script && script.slides) || [slide]);
  const curIdx = Number.isInteger(slideIdx)
    ? slideIdx
    : Math.max(0, allSlides.findIndex((s) => s === slide || Number(s.slide_number) === Number(slide.slide_number)));
  const isFinalSlide = curIdx >= allSlides.length - 1;

  const byId = new Map();
  if (history && Array.isArray(history.messages)) {
    for (const hm of history.messages) if (hm && hm.id) byId.set(hm.id, hm);
  }
  for (const s of allSlides) {
    for (const m of s.messages || []) if (m && m.id) byId.set(m.id, m);
  }

  // Bangun utas percakapan kronologis penuh seperti WhatsApp nyata (bukan halaman kosong per slide!)
  const fullStream = [];
  if (convType !== 'first_contact' && history && Array.isArray(history.messages) && history.messages.length > 0) {
    fullStream.push({ item: { type: 'date_divider', date_label: history.date_label || 'Kemarin' }, sIdx: 0 });
    for (const hm of history.messages.slice(-4)) {
      fullStream.push({ item: hm, sIdx: 0 });
    }
    fullStream.push({ item: { type: 'date_divider', date_label: 'Hari ini' }, sIdx: 0 });
  }
  for (let si = 0; si < allSlides.length; si++) {
    const slMsgs = (allSlides[si] && allSlides[si].messages) || [];
    for (const m of slMsgs) {
      if (si === 0 && m && m.type === 'date_divider' && fullStream.length > 0) continue;
      fullStream.push({ item: m, sIdx: si });
    }
  }

  let ownFirst = -1;
  let ownLast = -1;
  for (let p = 0; p < fullStream.length; p++) {
    if (fullStream[p].sIdx === curIdx) {
      if (ownFirst === -1) ownFirst = p;
      ownLast = p;
    }
  }
  if (ownFirst === -1) {
    ownFirst = 0;
    ownLast = Math.max(0, fullStream.length - 1);
  }

  // Ambil konteks pesan sebelumnya (hingga 7 bubble di atas agar layar terisi penuh tanpa ruang kosong bawah!)
  // serta intipan 3 bubble slide berikutnya di bawah untuk efek terpotong scroll alami antar-slide.
  const beforeCount = curIdx === 0 ? 0 : 15;
  const afterCount = isFinalSlide ? 0 : 3;
  const winStart = Math.max(0, ownFirst - beforeCount);
  const winEnd = Math.min(fullStream.length, ownLast + 1 + afterCount);
  const windowEntries = fullStream.slice(winStart, winEnd);

  const rawSeq = windowEntries.map((e) => e.item);
  const focusStartIdx = ownFirst - winStart;
  const focusEndIdx = ownLast - winStart;

  let nextId = 1;
  const tfMessages = [];
  const expectedBubbleTimes = [];
  const deletedSenders = [];

  for (const m of rawSeq) {
    const id = nextId++;
    const mtype = String(m.type || 'text');
    if (mtype === 'date_divider') {
      tfMessages.push({
        id,
        type: 'system_event',
        eventKind: 'custom',
        text: String(m.date_label || 'Hari ini'),
        isSender: false,
        status: 'none',
        hideTime: true,
      });
      continue;
    }

    const isSender = m.sender === 'me';
    const status = isSender ? (m.read_status || 'read') : 'read';
    const time = String(m.timestamp || sb.time || '23:10');
    expectedBubbleTimes.push(time);

    let replyTo;
    if (m.reply_to && m.reply_to.target_id) {
      const target = byId.get(m.reply_to.target_id);
      const senderName = m.reply_to.preview_sender || (target && target.sender === 'me' ? 'Anda' : contactName);
      const preview = m.reply_to.preview_text || (target && target.content) || 'Pesan';
      replyTo = { senderName: String(senderName), preview: String(preview) };
    }

    const base = {
      id,
      isSender,
      status,
      time,
      timestamp: time,
      customTime: time,
      timeEdited: true,
      ...(replyTo ? { replyTo } : {}),
    };

    if (mtype === 'image') {
      tfMessages.push({
        ...base,
        type: 'photo',
        image: (m.image_id && evidenceUris[m.image_id]) || '',
        text: String(m.caption || ''),
      });
    } else if (mtype === 'voice_note') {
      const dur = Math.max(1, Number(m.duration_seconds || 7));
      tfMessages.push({
        ...base,
        type: 'audio',
        duration: dur,
        avatar: isSender ? avatars.myAvatar : avatars.contactAvatar,
        text: '',
      });
    } else if (mtype === 'deleted') {
      deletedSenders.push(isSender);
      tfMessages.push({
        ...base,
        type: 'deleted',
        text: '',
      });
    } else if (mtype === 'missed_call') {
      tfMessages.push({
        id,
        type: 'call_event',
        callType: m.call_type === 'video' ? 'video' : 'voice',
        callStatus: isSender ? 'no_answer' : 'missed',
        isSender,
        time,
        timestamp: time,
        customTime: time,
        timeEdited: true,
        status: 'none',
      });
    } else {
      tfMessages.push({
        ...base,
        type: 'text',
        text: String(m.content || ''),
      });
    }
  }

  const rawBatt = Number(sb.battery_percent != null ? sb.battery_percent : 40);
  const batt5 = Math.max(5, Math.min(100, Math.round(rawBatt / 5) * 5));
  const sigBars = Number(sb.signal_bars != null ? sb.signal_bars : 4);
  const netPower = Math.max(25, Math.min(100, Math.round((sigBars / 4) * 100)));
  const statusBarClock = String(sb.time || '23:15');

  return {
    os: String(dev.os || 'android').toLowerCase() === 'ios' ? 'ios' : 'android',
    darkMode: String(dev.theme || 'dark').toLowerCase() !== 'light',
    shareFormat: 'short_video', // Base 9:16 Smartphone-Proportional tunggal (405x720 CSS -> 1215x2160)
    statusBarClock,
    expectedBubbleTimes,
    deletedSenders,
    slideIdx: curIdx,
    isFinalSlide,
    focusStartIdx,
    focusEndIdx,
    contactAvatar: avatars.contactAvatar,
    myAvatar: avatars.myAvatar,
    header: {
      name: contactName,
      status: String(dev.contact_status || 'online'),
      avatar: avatars.contactAvatar,
      time: statusBarClock,
      isVerified: false,
    },
    settingsPatch: {
      darkMode: String(dev.theme || 'dark').toLowerCase() !== 'light',
      battery: batt5,
      networkType: String(sb.network || '4G'),
      networkPower: netPower,
      showStatusBar: true,
      showNotch: false,
      showAppIcons: true,
      wallpaper: '',
      timeFormat: '24h',
      showConversationDate: false,
      showMessageTimes: true,
      conversationBodyOnly: false,
      displayKeyboard: false,
      hasCustomConversationStart: false,
      autoStepTimes: false,
      senderAvatar: avatars.myAvatar,
      userAvatar: avatars.myAvatar,
    },
    messages: tfMessages,
  };
}

async function injectSlideIntoTheFakePage(page, slidePayload) {
  await page.mouse.move(0, 0).catch(() => {});
  await page.evaluate(() => {
    // Pasang aturan tipografi Android WhatsApp asli (Roboto + geometricPrecision + subpixel kerning merata tanpa lompatan spasi!)
    if (!document.getElementById('wacf-roboto-kerning-fix')) {
      const stEl = document.createElement('style');
      stEl.id = 'wacf-roboto-kerning-fix';
      stEl.textContent = `
        .preview-render-scope, .preview-render-scope * {
          font-family: 'Roboto', 'Noto Sans', -apple-system, BlinkMacSystemFont, sans-serif !important;
          font-kerning: normal !important;
          font-variant-ligatures: common-ligatures !important;
          letter-spacing: 0px !important;
          word-spacing: normal !important;
          text-rendering: geometricPrecision !important;
          -webkit-font-smoothing: antialiased !important;
          font-synthesis: none !important;
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
        }
        .preview-render-scope::-webkit-scrollbar,
        .preview-render-scope *::-webkit-scrollbar {
          display: none !important;
          width: 0px !important;
          height: 0px !important;
          background: transparent !important;
        }
      `;
      document.head.appendChild(stEl);
    }
    // Matikan transform: scale(...) pecahan pada pembungkus kanvas editor TheFake agar render 1.000x piksel bulat (1215x2160 @ 3x DPR)
    const scopeEl = document.querySelector('.preview-render-scope');
    if (scopeEl) {
      let anc = scopeEl;
      while (anc && anc !== document.body) {
        const cs = window.getComputedStyle(anc);
        if (cs.transform && cs.transform !== 'none') {
          anc.style.transform = 'none';
        }
        if (cs.overflow === 'hidden' && anc !== scopeEl && anc.clientHeight < 760) {
          anc.style.overflow = 'visible';
        }
        anc = anc.parentElement;
      }
    }
    for (const el of Array.from(document.querySelectorAll('[data-wacf-styled]'))) {
      el.style.transform = '';
      el.style.height = '';
      el.style.maxHeight = '';
      el.style.minHeight = '';
      el.style.overflow = '';
      el.style.position = '';
      el.removeAttribute('data-wacf-styled');
    }
  });
  const res = await page.evaluate((payload) => {
    const stores = Array.isArray(window.__WACF_ZUSTAND_STORES__) ? window.__WACF_ZUSTAND_STORES__ : [];
    let chatApi = null;
    for (const api of stores) {
      try {
        const st = api && typeof api.getState === 'function' ? api.getState() : null;
        if (st && typeof st.setMessages === 'function' && typeof st.setHeader === 'function' && typeof st.setSettings === 'function') {
          chatApi = api;
          break;
        }
      } catch (_) {}
    }

    if (!chatApi) {
      return { method: 'no-zustand-api-captured', storesCaptured: stores.length };
    }

    const st = chatApi.getState();
    if (typeof st.setPlatformAndMode === 'function') st.setPlatformAndMode('whatsapp', 'chat');
    if (typeof st.setOs === 'function') st.setOs(payload.os);
    if (typeof st.setDeviceType === 'function') st.setDeviceType('mobile');
    if (typeof st.setShowMockup === 'function') st.setShowMockup(false);
    if (typeof st.setChatShareFormat === 'function') st.setChatShareFormat('short_video');
    if (typeof st.setIsGroupChat === 'function') st.setIsGroupChat(false, []);
    st.setHeader(payload.header);
    st.setSettings((prev) => ({ ...(prev || {}), ...payload.settingsPatch }));
    st.setMessages(payload.messages);

    const st2 = chatApi.getState();
    if (typeof st2.setVisibleCount === 'function') st2.setVisibleCount((st2.messages || []).length);
    if (typeof st2.setIsAnimating === 'function') st2.setIsAnimating(false);
    if (typeof st2.setIsTyping === 'function') st2.setIsTyping(false);

    // Pastikan ExportModal memakai dimensi 9:16 (`short_video`)
    try {
      const seen = new Set();
      const queue = [];
      for (const el of Array.from(document.querySelectorAll('main, body > div, .preview-render-scope'))) {
        const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$'));
        if (fk && el[fk]) queue.push(el[fk]);
      }
      let steps = 0;
      while (queue.length > 0 && steps++ < 5000) {
        const fib = queue.shift();
        if (!fib || seen.has(fib)) continue;
        seen.add(fib);
        const mp = fib.memoizedProps;
        if (mp && typeof mp.onShareFormatChange === 'function') {
          mp.onShareFormatChange('short_video');
          break;
        }
        if (fib.return && !seen.has(fib.return)) queue.push(fib.return);
        if (fib.child && !seen.has(fib.child)) queue.push(fib.child);
        if (fib.sibling && !seen.has(fib.sibling)) queue.push(fib.sibling);
      }
    } catch (_) {}

    const finalSt = chatApi.getState();
    return {
      method: 'zustand-direct-api',
      os: finalSt.os,
      darkMode: finalSt.settings && finalSt.settings.darkMode,
      shareFormat: finalSt.chatShareFormat,
      headerName: finalSt.header && finalSt.header.name,
      msgCount: (finalSt.messages || []).length,
    };
  }, slidePayload);

  if (res.method !== 'zustand-direct-api') {
    throw new Error(`Zustand store API tidak tertangkap: ${JSON.stringify(res)}`);
  }

  // Tunggu React merender frame terbaru & semua data-URI gambar termuat penuh
  await page.waitForTimeout(700);

  // Patch DOM deterministik sebelum onExportScreenshot:
  // 1) Bahasa Indonesia untuk seluruh teks sistem WhatsApp
  // 2) Jam status bar atas = slide.status_bar.time
  // 3) Jam masing-masing bubble = m.timestamp asli sesuai urutan visual
  // 4) Ganti bulatan inisial huruf di voice note ('U' dsb.) menjadi foto profil asli / siluet WA
  const patchStats = await page.evaluate((payload) => {
    const scope = document.querySelector('.preview-render-scope');
    if (!scope) return { patched: false };
    const sRect = scope.getBoundingClientRect();

    let deletedIdx = 0;
    const exactTranslations = new Map([
      ['Message', 'Ketik pesan'],
      ['Type a message', 'Ketik pesan'],
      ['Type a message...', 'Ketik pesan'],
      ['Missed voice call', 'Panggilan suara tak terjawab'],
      ['Missed video call', 'Panggilan video tak terjawab'],
      ['Voice call', 'Panggilan suara'],
      ['Video call', 'Panggilan video'],
      ['No answer', 'Tak terjawab'],
      ['Unanswered', 'Tak terjawab'],
      ['Declined', 'Ditolak'],
      ['Tap to call back', 'Ketuk untuk menelepon kembali'],
      ['Online', 'online'],
      ['Today', 'Hari ini'],
      ['Yesterday', 'Kemarin'],
    ]);

    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let cur;
    while ((cur = walker.nextNode())) textNodes.push(cur);

    let translatedCount = 0;
    for (const tn of textNodes) {
      const raw = tn.nodeValue || '';
      const trimmed = raw.trim();
      if (!trimmed) continue;
      if (trimmed === 'This message was deleted' || trimmed === 'You deleted this message') {
        const isMe = Boolean((payload.deletedSenders || [])[deletedIdx]);
        deletedIdx += 1;
        tn.nodeValue = raw.replace(trimmed, isMe ? 'Anda menghapus pesan ini' : 'Pesan ini telah dihapus');
        translatedCount += 1;
        continue;
      }
      if (exactTranslations.has(trimmed)) {
        tn.nodeValue = raw.replace(trimmed, exactTranslations.get(trimmed));
        translatedCount += 1;
      }
    }

    // Juga cek input/textarea placeholder bila ada
    for (const inp of Array.from(scope.querySelectorAll('input[placeholder], textarea[placeholder]'))) {
      const ph = (inp.getAttribute('placeholder') || '').trim();
      if (ph === 'Message' || ph.startsWith('Type a message')) {
        inp.setAttribute('placeholder', 'Ketik pesan');
        translatedCount += 1;
      }
    }

    // Temukan kontainer scroll pesan bawaan TheFake (elemen di antara header & bar 'Ketik pesan' yang memiliki overflow-y auto/scroll atau daftar bubble)
    let scrollContainer = null;
    for (const d of Array.from(scope.querySelectorAll('div'))) {
      const cs = window.getComputedStyle(d);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && d.clientHeight >= 240) {
        scrollContainer = d;
        break;
      }
    }

    // Reset scrollTop = 0 terlebih dahulu agar pembacaan posisi seluruh bubble & jam 100% deterministik dari titik nol!
    if (scrollContainer) {
      scrollContainer.scrollTop = 0;
    }

    // Pisahkan tegas Jam Status Bar Atas (di LUAR scrollContainer) vs Jam Bubble Pesan (di DALAM scrollContainer sesuai urutan DOM!)
    let statusClockPatched = false;
    const bubbleClockNodes = [];
    for (const tn of textNodes) {
      const trimmed = (tn.nodeValue || '').trim();
      if (!/^\d{2}:\d{2}$/.test(trimmed)) continue;
      const parent = tn.parentElement;
      if (!parent) continue;
      const inScroll = scrollContainer ? scrollContainer.contains(tn) : ((parent.getBoundingClientRect().top - sRect.top) >= 72);
      if (!inScroll) {
        const r = parent.getBoundingClientRect();
        if (r.width > 0 && (r.top - sRect.top) < 52 && !statusClockPatched) {
          tn.nodeValue = payload.statusBarClock;
          statusClockPatched = true;
        }
      } else {
        bubbleClockNodes.push({ tn, parent });
      }
    }

    const expected = Array.isArray(payload.expectedBubbleTimes) ? payload.expectedBubbleTimes : [];
    let bubbleTimesPatched = 0;
    const nMap = Math.min(bubbleClockNodes.length, expected.length);
    for (let i = 0; i < nMap; i++) {
      bubbleClockNodes[i].tn.nodeValue = expected[i];
      bubbleTimesPatched += 1;
    }

    // Ganti bulatan huruf inisial pada avatar header maupun avatar voice note ('U', 'DD', dll.)
    let avatarCirclesPatched = 0;
    for (const el of Array.from(scope.querySelectorAll('div, span'))) {
      if (el.children.length !== 0) continue;
      const txt = (el.textContent || '').trim();
      if (!/^[A-Z]{1,2}$/.test(txt)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 18 || r.width > 72 || Math.abs(r.width - r.height) > 6) continue;
      const cs = window.getComputedStyle(el);
      const br = parseFloat(cs.borderRadius || '0');
      if (br < r.width * 0.35 && cs.borderRadius !== '9999px' && cs.borderRadius !== '50%') continue;

      const inScroll = scrollContainer ? scrollContainer.contains(el) : ((r.top - sRect.top) >= 95);
      const relCenter = (r.left - sRect.left) + r.width / 2;
      const avatarUri = !inScroll
        ? payload.contactAvatar
        : (relCenter > sRect.width * 0.58 ? payload.myAvatar : payload.contactAvatar);
      if (!avatarUri) continue;

      el.textContent = '';
      el.style.backgroundImage = `url("${avatarUri}")`;
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.style.overflow = 'hidden';
      avatarCirclesPatched += 1;
    }

    // Atur posisi scrollTop presisi pada scrollContainer asli TheFake:
    // - Slide 1..N-1: berakhir tepat setelah bubble milik slide ini + ~46% bagian atas 1 bubble pertama slide berikutnya
    //   terpotong natural di batas atas bar 'Ketik pesan' (tidak membocorkan seluruh slide berikutnya!).
    // - Slide N (terakhir): jangkarkan bubble cliffhanger terakhir tepat 10px di atas bar 'Ketik pesan' (0% ruang kosong bawah!).
    let scrollApplied = { active: false };
    try {
      if (scrollContainer && bubbleClockNodes.length >= 2) {
        scrollContainer.scrollTop = 0;
        const scRect = scrollContainer.getBoundingClientRect();
        const vpCssH = scrollContainer.clientHeight || 570;
        const scale = vpCssH > 0 ? (scRect.height / vpCssH) : 1;

        // Cari track daftar baris pesan (LCA dari bubble pertama & terakhir di dalam scrollContainer)
        let track = bubbleClockNodes[0].parent;
        const lastEl = bubbleClockNodes[bubbleClockNodes.length - 1].parent;
        while (track && track !== scrollContainer && !track.contains(lastEl)) {
          track = track.parentElement;
        }
        const rowContainer = (track && track !== scrollContainer && track.children.length >= expected.length)
          ? track
          : (track || scrollContainer);
        const rowEls = Array.from(rowContainer.children).filter((c) => c.getBoundingClientRect().height > 2);

        if (rowEls.length > 0) {
          const topCss = (idx) => {
            const el = rowEls[Math.max(0, Math.min(rowEls.length - 1, idx))];
            return (el.getBoundingClientRect().top - scRect.top) / scale;
          };
          const bottomCss = (idx) => {
            const el = rowEls[Math.max(0, Math.min(rowEls.length - 1, idx))];
            return (el.getBoundingClientRect().bottom - scRect.top) / scale;
          };
          const heightCss = (idx) => {
            const el = rowEls[Math.max(0, Math.min(rowEls.length - 1, idx))];
            return el.getBoundingClientRect().height / scale;
          };

          const fEnd = Math.min(rowEls.length - 1, Math.max(0, Number(payload.focusEndIdx || 0)));
          let targetScroll = 0;
          if (payload.isFinalSlide || fEnd >= rowEls.length - 1) {
            targetScroll = Math.max(0, bottomCss(fEnd) - (vpCssH - 10));
          } else {
            const peekIdx = Math.min(rowEls.length - 1, fEnd + 1);
            const pH = heightCss(peekIdx);
            const peekVis = Math.min(40, Math.max(22, Math.round(pH * 0.46)));
            targetScroll = Math.max(0, (topCss(peekIdx) + peekVis) - vpCssH);
          }
          scrollContainer.scrollTop = Math.round(targetScroll);
          scrollContainer.setAttribute('data-wacf-styled', '1');
          scrollContainer.style.overflowY = 'hidden';
          // Bila targetScroll melebihi maxScroll (mis. pada Slide terakhir dengan teks singkat), geser halus via paddingTop/translateY agar tetap rapat ke bawah!
          const actualScroll = scrollContainer.scrollTop;
          const remainingBottomGap = (vpCssH - 12) - (bottomCss(fEnd));
          if (payload.isFinalSlide && remainingBottomGap > 24) {
            rowContainer.setAttribute('data-wacf-styled', '1');
            rowContainer.style.transform = `translateY(${Math.round(remainingBottomGap)}px)`;
          }
          scrollApplied = {
            active: true,
            targetScroll: Math.round(targetScroll),
            actualScroll: Math.round(actualScroll),
            vpCssH,
            rows: rowEls.length,
            fEnd,
            isFinal: Boolean(payload.isFinalSlide),
          };
        }
      }
    } catch (e) {
      scrollApplied = { active: false, err: String(e) };
    }

    return {
      patched: true,
      translatedCount,
      statusClockPatched,
      bubbleClockNodes: bubbleClockNodes.length,
      expectedTimes: expected.length,
      bubbleTimesPatched,
      avatarCirclesPatched,
      scrollApplied,
    };
  }, slidePayload);

  await page.waitForTimeout(90);
  return { ...res, patchStats };
}

async function captureTheFakePngBuffer(page, tempDir, tag, wantedRatio, stateLatch) {
  if (stateLatch.tryNativeExport) {
    try {
      const dlPromise = page.waitForEvent('download', { timeout: 10000 });
      const triggered = await page.evaluate(() => {
        const seen = new Set();
        const queue = [];
        for (const el of Array.from(document.querySelectorAll('main, body > div, .preview-render-scope'))) {
          const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$'));
          if (fk && el[fk]) queue.push(el[fk]);
        }
        let steps = 0;
        while (queue.length > 0 && steps++ < 5000) {
          const fib = queue.shift();
          if (!fib || seen.has(fib)) continue;
          seen.add(fib);
          const mp = fib.memoizedProps;
          if (mp && typeof mp.onExportScreenshot === 'function') {
            mp.onExportScreenshot();
            return 'fiber-onExportScreenshot';
          }
          if (fib.return && !seen.has(fib.return)) queue.push(fib.return);
          if (fib.child && !seen.has(fib.child)) queue.push(fib.child);
          if (fib.sibling && !seen.has(fib.sibling)) queue.push(fib.sibling);
        }
        return null;
      });

      if (triggered) {
        const download = await dlPromise;
        const dlPath = path.join(tempDir, `tf_dl_${tag}.png`);
        await download.saveAs(dlPath);
        const buf = await fsp.readFile(dlPath);
        await fsp.unlink(dlPath).catch(() => {});
        if (buf && buf.length > 15000) {
          const dlMeta = await sharp(buf).metadata();
          const dlRatio = (dlMeta.height || 1920) / Math.max(1, dlMeta.width || 1080);
          if (dlRatio >= 1.70 && dlRatio <= 1.84) {
            return { buffer: buf, captureMethod: triggered };
          }
          // Bila html-to-image mengabaikan max-height/overflow:hidden pada daftar pesan panjang, gunakan tangkapan GPU Chromium 3x!
          stateLatch.tryNativeExport = false;
        }
      }
      stateLatch.tryNativeExport = false;
    } catch (_) {
      stateLatch.tryNativeExport = false;
    }
  }

  const targetHandle = await page.evaluateHandle((ratio) => {
    const scope = document.querySelector('.preview-render-scope');
    if (!scope) return document.body;
    const candidates = Array.from(scope.querySelectorAll('div')).filter((d) => {
      const r = d.getBoundingClientRect();
      return r.width >= 240 && r.height >= 300;
    });
    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const da = Math.abs((ra.height / ra.width) - ratio);
        const db = Math.abs((rb.height / rb.width) - ratio);
        if (Math.abs(da - db) > 0.06) return da - db;
        return (rb.width * rb.height) - (ra.width * ra.height);
      });
      const best = candidates[0];
      best.style.border = 'none';
      best.style.outline = 'none';
      best.style.boxShadow = 'none';
      best.style.borderRadius = '0px';
      for (const ch of Array.from(best.children)) {
        const cs = window.getComputedStyle(ch);
        if (parseFloat(cs.borderRightWidth || '0') > 0 || parseFloat(cs.borderLeftWidth || '0') > 0) {
          ch.style.border = 'none';
        }
      }
      return best;
    }
    return scope;
  }, wantedRatio);
  const el = targetHandle.asElement();
  const buf = el ? await el.screenshot({ type: 'png' }) : await page.locator('.preview-render-scope').screenshot({ type: 'png' });
  return { buffer: buf, captureMethod: 'preview-dom-element' };
}

async function encodeWithMinBytes(rawPngOrCanvas, width, height, format) {
  if (format !== 'jpeg') {
    return sharp(rawPngOrCanvas).png({ compressionLevel: 2 }).toBuffer();
  }
  let outBuf = await sharp(rawPngOrCanvas).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer();
  if (outBuf.length <= MIN_FILE_BYTES) {
    const grain = await sharp(makeNoiseRaw(width, height, 8), {
      raw: { width, height, channels: 4 },
    }).png().toBuffer();
    outBuf = await sharp(rawPngOrCanvas)
      .composite([{ input: grain, blend: 'over' }])
      .jpeg({ quality: 97, chromaSubsampling: '4:4:4' })
      .toBuffer();
  }
  return outBuf;
}

/**
 * Bangun master 9:16 (1080x1920) & turunan 4:5 (1080x1350) dari tangkapan tunggal 9:16 TheFake.
 */
async function buildDualSlidesFromBase916(pngBuffer, format, mode45) {
  const meta = await sharp(pngBuffer).metadata();
  const srcW = meta.width || 1080;
  const srcH = meta.height || 1920;

  // Pangkas 4px tepi subpiksel luar kanvas editor agar kolom paling kanan bebas 1px garis putih latar editor (1920-400=1520px)!
  const pad = (srcW > 600 && srcH > 900) ? 4 : 0;
  const cleanInput = pad > 0
    ? await sharp(pngBuffer).extract({ left: pad, top: pad, width: srcW - pad * 2, height: srcH - pad * 2 }).png().toBuffer()
    : pngBuffer;

  // 1) Master 9:16 (1080x1920)
  const master916Png = await sharp(cleanInput)
    .resize({ width: 1080, height: 1920, fit: 'cover', position: 'center', kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();
  const buf916 = await encodeWithMinBytes(master916Png, 1080, 1920, format);

  // 2) Turunan 4:5 (1080x1350) dari master 9:16 yang proporsional smartphone
  let canvas45Png;
  if (mode45 === 'ig_crop') {
    // Potongan alami 1080x1350 dari master 1080x1920 tanpa bar ketik bawah palsu
    canvas45Png = await sharp(master916Png)
      .extract({ left: 0, top: 0, width: 1080, height: 1350 })
      .png()
      .toBuffer();
  } else if (mode45 === 'pillar_blur') {
    // Layar 9:16 utuh (760x1350) di tengah + ambient blur gelap WA di kanan-kiri
    const fg = await sharp(master916Png)
      .resize({ width: 760, height: 1350, fit: 'fill', kernel: sharp.kernel.lanczos3 })
      .png()
      .toBuffer();
    canvas45Png = await sharp(master916Png)
      .resize({ width: 1080, height: 1350, fit: 'cover' })
      .blur(26)
      .modulate({ brightness: 0.42 })
      .composite([{ input: fg, left: 160, top: 0 }])
      .png()
      .toBuffer();
  } else {
    // Default `pillar_black` (gaya tombol Fit Instagram): layar 9:16 utuh (760x1350) + hitam #000000 160px kiri-kanan
    const fg = await sharp(master916Png)
      .resize({ width: 760, height: 1350, fit: 'fill', kernel: sharp.kernel.lanczos3 })
      .png()
      .toBuffer();
    canvas45Png = await sharp({
      create: { width: 1080, height: 1350, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .composite([{ input: fg, left: 160, top: 0 }])
      .png()
      .toBuffer();
  }

  const buf45 = await encodeWithMinBytes(canvas45Png, 1080, 1350, format);
  return {
    buf916,
    buf45,
    sourceWidth: srcW,
    sourceHeight: srcH,
  };
}

async function renderCarouselViaTheFake(script, images, options) {
  const opts = options || {};
  const format = String(opts.format || 'jpeg').toLowerCase() === 'png' ? 'png' : 'jpeg';
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const mode45 = String(opts.mode45 || process.env.THEFAKE_45_MODE || 'pillar_black').toLowerCase();
  const outputRoot = opts.outputRoot || path.join(__dirname, '..', 'output');
  const allowPlaceholders = Boolean(opts.allowPlaceholders);
  const slideFilter = Array.isArray(opts.slideNumbers) && opts.slideNumbers.length > 0
    ? new Set(opts.slideNumbers.map(Number))
    : null;

  const meta = (script && script.story_meta) || {};
  const storyCode = sanitizeCode(meta.story_id, 'STORY');
  const part = Number.isInteger(meta.part_number) && meta.part_number > 0 ? meta.part_number : 1;
  const storyDir = path.join(outputRoot, `${storyCode}_Part${part}`);
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'wacf-thefake-'));

  await fsp.mkdir(path.join(storyDir, '9_16'), { recursive: true });
  await fsp.mkdir(path.join(storyDir, '4_5'), { recursive: true });
  await fsp.writeFile(path.join(storyDir, 'script.json'), JSON.stringify(script, null, 2), 'utf8');

  const evidenceUris = await prepareEvidenceDataUris(script, images, allowPlaceholders);
  const avatars = await prepareAvatarDataUris(script, images);

  const execPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;
  const browser = await chromium.launch({
    executablePath: execPath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none', '--enable-font-antialiasing'],
  });

  const filesBySize = { '9_16': [], '4_5': [] };
  const telemetry = [];
  const stateLatch = { tryNativeExport: false }; // Gunakan langsung kompositor GPU Skia Chromium 3x (bebas bug kerning <svg><foreignObject> html-to-image!)

  try {
    const context = await browser.newContext({
      userAgent: USER_AGENT,
      viewport: { width: 1920, height: 1600 },
      deviceScaleFactor: 3,
      acceptDownloads: true,
    });

    await context.addInitScript(() => {
      window.__WACF_ZUSTAND_STORES__ = [];
      const origAssign = Object.assign;
      Object.assign = function patchedAssign(target, ...sources) {
        const res = origAssign.call(this, target, ...sources);
        try {
          if (res && typeof res.getState === 'function' && typeof res.setState === 'function' && typeof res.subscribe === 'function') {
            if (!window.__WACF_ZUSTAND_STORES__.includes(res)) {
              window.__WACF_ZUSTAND_STORES__.push(res);
            }
          }
        } catch (_) {}
        return res;
      };
      try {
        localStorage.setItem('thefake:feedback-intro:v1', 'seen');
        localStorage.setItem('thefake:feedback-prompt:v1', JSON.stringify({ responded: true }));
        localStorage.setItem('thefake:first-visit-control-hint:v4', '1');
        localStorage.setItem('thefake:dark-mode-hint:v1', '1');
        localStorage.setItem('thefake:export-nudge:v1', '1');
        localStorage.setItem('thefake:message-tap-hint:v1', '1');
      } catch (_) {}
    });

    const page = await context.newPage();
    await page.goto(THEFAKE_EDITOR_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector('.preview-render-scope', { timeout: 30000 });
    await page.waitForTimeout(2400);

    const allSlides = (script && script.slides) || [];
    for (let i = 0; i < allSlides.length; i++) {
      const slide = allSlides[i];
      const slideNum = Number.isInteger(slide.slide_number) ? slide.slide_number : i + 1;
      if (slideFilter && !slideFilter.has(slideNum)) continue;

      const isIgExt = slide.ig_extension === true;
      const t0 = Date.now();
      const tfState = buildTheFakeSlideState(script, slide, evidenceUris, avatars, i, allSlides);
      const inj = await injectSlideIntoTheFakePage(page, tfState);
      const cap = await captureTheFakePngBuffer(page, tempDir, `base916_s${slideNum}`, 1920 / 1080, stateLatch);
      const dual = await buildDualSlidesFromBase916(cap.buffer, format, mode45);

      if (!isIgExt) {
        const out916 = path.join(storyDir, '9_16', `slide-${slideNum}.${ext}`);
        await fsp.writeFile(out916, dual.buf916);
        filesBySize['9_16'].push({
          slide_number: slideNum,
          path: out916,
          bytes: dual.buf916.length,
          source_dimensions: `${dual.sourceWidth}x${dual.sourceHeight}`,
          inject_method: inj.method,
          capture_method: cap.captureMethod,
          elapsed_ms: Date.now() - t0,
        });
      }

      const out45 = path.join(storyDir, '4_5', `slide-${slideNum}.${ext}`);
      await fsp.writeFile(out45, dual.buf45);
      filesBySize['4_5'].push({
        slide_number: slideNum,
        path: out45,
        bytes: dual.buf45.length,
        source_dimensions: `${dual.sourceWidth}x${dual.sourceHeight}`,
        mode_4_5: mode45,
        inject_method: inj.method,
        capture_method: cap.captureMethod,
        elapsed_ms: Date.now() - t0,
      });

      telemetry.push({
        slide: slideNum,
        source_dim: `${dual.sourceWidth}x${dual.sourceHeight}`,
        bytes_9_16: isIgExt ? 0 : dual.buf916.length,
        bytes_4_5: dual.buf45.length,
        mode_4_5: mode45,
        avatar_mode: avatars.mode,
        patch: inj.patchStats,
        capture: cap.captureMethod,
        ms: Date.now() - t0,
      });
    }
  } finally {
    await browser.close().catch(() => {});
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }

  return {
    engine: 'thefake-playwright-web',
    mode_4_5: mode45,
    avatar_mode: avatars.mode,
    story_code: storyCode,
    part_number: part,
    format,
    output_dir: storyDir,
    files: filesBySize,
    telemetry,
  };
}

module.exports = {
  renderCarouselViaTheFake,
  buildTheFakeSlideState,
  THEFAKE_EDITOR_URL,
};
