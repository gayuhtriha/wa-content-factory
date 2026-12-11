'use strict';

/**
 * thefake_render.js — Penggerak Headless Playwright ke Editor Web TheFake
 * (https://www.thefake.design/app?platform=whatsapp&mode=chat&panel=editor)
 *
 * Arsitektur v16.8.3 (Locked 9:16 Phone Viewport + Zero-Repetition Continuous-Scroll Seam Pager + Roboto Skia 3x):
 *   1. Mengunci dimensi fisik bingkai ponsel 9:16 asli (`405x720 CSS` -> `1215x2160` @ 3x DPR)
 *      dan tinggi jendela scroll aktif `scrollContainer` (`~570 CSS px`) SEBELUM menyuntikkan
 *      utas panjang 70-90 bubble agar kartu preview TheFake tidak pernah melar vertikal menjadi 1 gambar panjang.
 *   2. Menyuntikkan seluruh percakapan (`conversation_history` + seluruh bubble adegan utama) sebagai
 *      SATU utas kronologis utuh, menunggu seluruh font `Roboto` & `<img>` selesai ter-decode,
 *      lalu memotong layar per `~540 CSS px` percakapan baru:
 *      - Slide 1 penuh dari atas hingga bar `Ketik pesan`, bubble terbawah terpotong alami.
 *      - Slide s+1 dimulai LANGSUNG pada bubble yang terpotong di bawah Slide s (hanya ~4-14px
 *        pinggiran bawah bubble sebelumnya tampak terpotong di bawah header — 0 bubble utuh diulang!).
 *      - Slide terakhir (Slide K) berlabuh rapat ~10px di atas bar `Ketik pesan` (0% ruang kosong bawah
 *        DAN 0 pengulangan setengah layar atas!).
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
  let cameraStagePng;
  let cameraJpegQ = 90;
  let waJpegQ = 75;
  let waMaxEdge = 1280;

  if (grade === 'dim_lowlight_zoom') {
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

function hhmmToMin(val) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(val || '').trim());
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function minToHhmm(totalMin) {
  const wrapped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function convertMessageToTheFakeItem(m, id, byId, contactName, defaultTime, evidenceUris, avatars, expectedBubbleTimes, deletedSenders) {
  const mtype = String(m.type || 'text');
  if (mtype === 'date_divider') {
    return {
      id,
      type: 'system_event',
      eventKind: 'custom',
      text: String(m.date_label || 'Hari ini'),
      isSender: false,
      status: 'none',
      hideTime: true,
    };
  }

  const isSender = m.sender === 'me';
  const status = isSender ? (m.read_status || 'read') : 'read';
  const time = String(m.timestamp || defaultTime || '23:10');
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
    return {
      ...base,
      type: 'photo',
      image: (m.image_id && evidenceUris[m.image_id]) || '',
      text: String(m.caption || ''),
    };
  }
  if (mtype === 'voice_note') {
    const dur = Math.max(1, Number(m.duration_seconds || 7));
    return {
      ...base,
      type: 'audio',
      duration: dur,
      avatar: isSender ? avatars.myAvatar : avatars.contactAvatar,
      text: '',
    };
  }
  if (mtype === 'deleted') {
    deletedSenders.push(isSender);
    return {
      ...base,
      type: 'deleted',
      text: '',
    };
  }
  if (mtype === 'missed_call') {
    return {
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
    };
  }
  return {
    ...base,
    type: 'text',
    text: String(m.content || ''),
  };
}

function buildUnifiedConversationPayload(script, evidenceUris, avatars) {
  const meta = (script && script.story_meta) || {};
  const dev = (script && script.device_config) || {};
  const convType = meta.conversation_type || 'established';
  const history = script && script.conversation_history;
  const contactName = String(dev.contact_name || 'Kontak');
  const allSlides = (script && script.slides) || [];
  const firstSb = (allSlides[0] && allSlides[0].status_bar) || {};

  const byId = new Map();
  if (history && Array.isArray(history.messages)) {
    for (const hm of history.messages) if (hm && hm.id) byId.set(hm.id, hm);
  }
  for (const s of allSlides) {
    for (const m of s.messages || []) if (m && m.id) byId.set(m.id, m);
  }

  const streamMeta = [];
  const tfMessages = [];
  const expectedBubbleTimes = [];
  const deletedSenders = [];
  let nextId = 1;

  if (convType !== 'first_contact' && history && Array.isArray(history.messages) && history.messages.length > 0) {
    const d1 = { type: 'date_divider', date_label: history.date_label || 'Kemarin' };
    tfMessages.push(convertMessageToTheFakeItem(d1, nextId++, byId, contactName, firstSb.time, evidenceUris, avatars, expectedBubbleTimes, deletedSenders));
    streamMeta.push({ kind: 'history_divider', msg: d1, isScene: false, timestamp: null, snippet: String(d1.date_label) });

    for (const hm of history.messages.slice(-5)) {
      tfMessages.push(convertMessageToTheFakeItem(hm, nextId++, byId, contactName, firstSb.time, evidenceUris, avatars, expectedBubbleTimes, deletedSenders));
      streamMeta.push({ kind: 'history_msg', msg: hm, isScene: false, timestamp: hm.timestamp || null, snippet: String(hm.content || '').slice(0, 18) });
    }

    const d2 = { type: 'date_divider', date_label: 'Hari ini' };
    tfMessages.push(convertMessageToTheFakeItem(d2, nextId++, byId, contactName, firstSb.time, evidenceUris, avatars, expectedBubbleTimes, deletedSenders));
    streamMeta.push({ kind: 'today_divider', msg: d2, isScene: false, timestamp: null, snippet: 'Hari ini' });
  }

  for (let si = 0; si < allSlides.length; si++) {
    const sl = allSlides[si];
    const slTime = (sl && sl.status_bar && sl.status_bar.time) || firstSb.time || '22:15';
    const slMsgs = (sl && sl.messages) || [];
    for (let mi = 0; mi < slMsgs.length; mi++) {
      const m = slMsgs[mi];
      if (!m) continue;
      if (si === 0 && mi === 0 && m.type === 'date_divider' && streamMeta.length > 0) {
        continue;
      }
      tfMessages.push(convertMessageToTheFakeItem(m, nextId++, byId, contactName, slTime, evidenceUris, avatars, expectedBubbleTimes, deletedSenders));
      streamMeta.push({
        kind: m.type === 'date_divider' ? 'scene_divider' : 'scene_msg',
        msg: m,
        isScene: true,
        isPhoto: m.type === 'image',
        timestamp: m.timestamp || null,
        snippet: String(m.content || m.caption || m.date_label || '').slice(0, 18),
      });
    }
  }

  const rawBatt = Number(firstSb.battery_percent != null ? firstSb.battery_percent : 44);
  const batt5 = Math.max(5, Math.min(100, Math.round(rawBatt / 5) * 5));
  const sigBars = Number(firstSb.signal_bars != null ? firstSb.signal_bars : 4);
  const netPower = Math.max(25, Math.min(100, Math.round((sigBars / 4) * 100)));
  const statusBarClock = String(firstSb.time || '22:15');

  return {
    os: String(dev.os || 'android').toLowerCase() === 'ios' ? 'ios' : 'android',
    darkMode: String(dev.theme || 'dark').toLowerCase() !== 'light',
    shareFormat: 'short_video',
    statusBarClock,
    expectedBubbleTimes,
    deletedSenders,
    streamMeta,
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
      networkType: String(firstSb.network || '4G'),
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

/**
 * Kunci dimensi fisik bingkai ponsel 9:16 (`~405x720 CSS`) & `scrollContainer` (`~570 CSS px`)
 * saat daftar pesan masih pendek (2 bubble kalibrasi), sehingga saat 75-90 bubble disuntikkan,
 * kartu ponsel TIDAK PERNAH melar menjadi 5.000px!
 */
async function lockNative916PhoneFrame(page, unifiedPayload) {
  await page.evaluate((payload) => {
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
    if (!chatApi) return;

    const st = chatApi.getState();
    if (typeof st.setPlatformAndMode === 'function') st.setPlatformAndMode('whatsapp', 'chat');
    if (typeof st.setOs === 'function') st.setOs(payload.os);
    if (typeof st.setDeviceType === 'function') st.setDeviceType('mobile');
    if (typeof st.setShowMockup === 'function') st.setShowMockup(false);
    if (typeof st.setChatShareFormat === 'function') st.setChatShareFormat('short_video');
    if (typeof st.setIsGroupChat === 'function') st.setIsGroupChat(false, []);
    st.setHeader(payload.header);
    st.setSettings((prev) => ({ ...(prev || {}), ...payload.settingsPatch }));
    // Suntik 2 pesan pendek dulu agar tinggi layar 9:16 terukur murni 1 layar smartphone (~405x720 CSS)!
    st.setMessages([
      { id: 1, type: 'text', text: 'halo', isSender: false, status: 'read', time: '20:00', timestamp: '20:00', customTime: '20:00', timeEdited: true },
      { id: 2, type: 'text', text: 'iya', isSender: true, status: 'read', time: '20:01', timestamp: '20:01', customTime: '20:01', timeEdited: true },
    ]);
    const st2 = chatApi.getState();
    if (typeof st2.setVisibleCount === 'function') st2.setVisibleCount(2);
    if (typeof st2.setIsAnimating === 'function') st2.setIsAnimating(false);
    if (typeof st2.setIsTyping === 'function') st2.setIsTyping(false);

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
  }, unifiedPayload);

  await page.waitForTimeout(450);

  const lockInfo = await page.evaluate(() => {
    const scope = document.querySelector('.preview-render-scope');
    if (!scope) throw new Error('preview-render-scope tidak ditemukan saat lock 9:16');

    let anc = scope;
    while (anc && anc !== document.body) {
      const cs = window.getComputedStyle(anc);
      if (cs.transform && cs.transform !== 'none') {
        anc.style.transform = 'none';
      }
      if (cs.overflow === 'hidden' && anc !== scope && anc.clientHeight < 780) {
        anc.style.overflow = 'visible';
      }
      anc = anc.parentElement;
    }
    void scope.offsetHeight;

    const wantedRatio = 1920 / 1080;
    const candidates = Array.from(scope.querySelectorAll('div')).filter((d) => {
      const r = d.getBoundingClientRect();
      return r.width >= 300 && r.width <= 540 && r.height >= 520 && r.height <= 960;
    });
    candidates.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const da = Math.abs((ra.height / ra.width) - wantedRatio);
      const db = Math.abs((rb.height / rb.width) - wantedRatio);
      if (Math.abs(da - db) > 0.05) return da - db;
      return (rb.width * rb.height) - (ra.width * ra.height);
    });

    const phoneFrame = candidates[0] || scope;
    const pr = phoneFrame.getBoundingClientRect();
    const pW = Math.round(pr.width) || 405;
    const pH = Math.round(pr.height && pr.height <= 960 ? pr.height : Math.round(pW * wantedRatio));

    phoneFrame.setAttribute('data-wacf-phone-frame', '1');
    phoneFrame.style.setProperty('width', `${pW}px`, 'important');
    phoneFrame.style.setProperty('min-width', `${pW}px`, 'important');
    phoneFrame.style.setProperty('max-width', `${pW}px`, 'important');
    phoneFrame.style.setProperty('height', `${pH}px`, 'important');
    phoneFrame.style.setProperty('min-height', `${pH}px`, 'important');
    phoneFrame.style.setProperty('max-height', `${pH}px`, 'important');
    phoneFrame.style.setProperty('overflow', 'hidden', 'important');
    phoneFrame.style.border = 'none';
    phoneFrame.style.outline = 'none';
    phoneFrame.style.boxShadow = 'none';
    phoneFrame.style.borderRadius = '0px';

    // Kunci juga semua wrapper perantara antara phoneFrame dan scrollContainer agar tidak melar melampaui pH!
    let scrollContainer = null;
    for (const d of Array.from(phoneFrame.querySelectorAll('div'))) {
      const cs = window.getComputedStyle(d);
      const dr = d.getBoundingClientRect();
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && dr.height >= 240 && dr.height <= pH - 80) {
        scrollContainer = d;
        break;
      }
    }
    if (!scrollContainer) {
      // Fallback: pilih elemen area tengah antara header atas & bar Ketik pesan bawah
      const midDivs = Array.from(phoneFrame.querySelectorAll('div')).filter((d) => {
        const dr = d.getBoundingClientRect();
        const relTop = dr.top - pr.top;
        return dr.width >= pW * 0.9 && relTop >= 55 && relTop <= 135 && dr.height >= pH * 0.58 && dr.height <= pH - 110;
      });
      midDivs.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height);
      scrollContainer = midDivs[0] || null;
    }
    if (!scrollContainer) {
      throw new Error('Gagal mengunci scrollContainer pada bingkai 9:16 TheFake');
    }

    const scRect = scrollContainer.getBoundingClientRect();
    const scH = Math.round(scRect.height);
    scrollContainer.setAttribute('data-wacf-scroll-vp', '1');
    scrollContainer.style.setProperty('height', `${scH}px`, 'important');
    scrollContainer.style.setProperty('min-height', `${scH}px`, 'important');
    scrollContainer.style.setProperty('max-height', `${scH}px`, 'important');
    scrollContainer.style.setProperty('flex', 'none', 'important');
    scrollContainer.style.setProperty('overflow-y', 'auto', 'important');
    scrollContainer.style.setProperty('overflow-x', 'hidden', 'important');

    let curAnc = scrollContainer.parentElement;
    while (curAnc && curAnc !== phoneFrame) {
      const ar = curAnc.getBoundingClientRect();
      if (ar.height > 0 && ar.height <= pH + 4) {
        const ah = Math.round(ar.height);
        curAnc.style.setProperty('max-height', `${ah}px`, 'important');
        curAnc.style.setProperty('overflow', 'hidden', 'important');
      }
      curAnc = curAnc.parentElement;
    }

    return { phoneW: pW, phoneH: pH, vpCssH: scH };
  });

  return lockInfo;
}

async function injectUnifiedThreadAndPlanViewports(page, unifiedPayload) {
  await page.mouse.move(0, 0).catch(() => {});
  const lockInfo = await lockNative916PhoneFrame(page, unifiedPayload);

  // Sekarang suntikkan seluruh 75-90 pesan ke dalam bingkai 9:16 yang sudah terkunci rapat!
  const injectRes = await page.evaluate((payload) => {
    const stores = Array.isArray(window.__WACF_ZUSTAND_STORES__) ? window.__WACF_ZUSTAND_STORES__ : [];
    let chatApi = null;
    for (const api of stores) {
      try {
        const st = api && typeof api.getState === 'function' ? api.getState() : null;
        if (st && typeof st.setMessages === 'function' && typeof st.setHeader === 'function') {
          chatApi = api;
          break;
        }
      } catch (_) {}
    }
    if (!chatApi) {
      return { method: 'no-zustand-api-captured', storesCaptured: stores.length };
    }
    const st = chatApi.getState();
    st.setMessages(payload.messages);
    const st2 = chatApi.getState();
    if (typeof st2.setVisibleCount === 'function') st2.setVisibleCount((st2.messages || []).length);
    if (typeof st2.setIsAnimating === 'function') st2.setIsAnimating(false);
    if (typeof st2.setIsTyping === 'function') st2.setIsTyping(false);
    return {
      method: 'zustand-direct-api',
      msgCount: (chatApi.getState().messages || []).length,
    };
  }, unifiedPayload);

  if (injectRes.method !== 'zustand-direct-api') {
    throw new Error(`Zustand store API tidak tertangkap: ${JSON.stringify(injectRes)}`);
  }

  await page.waitForTimeout(550);
  await page.evaluate(async () => {
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch (_) {}
    const scope = document.querySelector('.preview-render-scope');
    if (!scope) return;
    const imgs = Array.from(scope.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalHeight > 0) {
          return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
        }
        return new Promise((resolve) => {
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 2500);
        });
      })
    );
  });
  await page.waitForTimeout(160);

  const plan = await page.evaluate((args) => {
    const { payload, lockedVpH } = args;
    const scope = document.querySelector('.preview-render-scope');
    if (!scope) throw new Error('preview-render-scope tidak ditemukan');
    const phoneFrame = scope.querySelector('[data-wacf-phone-frame="1"]') || scope;
    const scrollContainer = scope.querySelector('[data-wacf-scroll-vp="1"]');
    if (!scrollContainer) throw new Error('scrollContainer terkunci tidak ditemukan');

    // Pastikan kunci tinggi scrollContainer tetap tegak sesudah re-render React
    scrollContainer.style.setProperty('height', `${lockedVpH}px`, 'important');
    scrollContainer.style.setProperty('min-height', `${lockedVpH}px`, 'important');
    scrollContainer.style.setProperty('max-height', `${lockedVpH}px`, 'important');
    scrollContainer.style.setProperty('flex', 'none', 'important');
    scrollContainer.style.setProperty('overflow-y', 'auto', 'important');
    scrollContainer.scrollTop = 0;

    const pRect = phoneFrame.getBoundingClientRect();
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

    const walker = document.createTreeWalker(phoneFrame, NodeFilter.SHOW_TEXT, null);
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

    for (const inp of Array.from(phoneFrame.querySelectorAll('input[placeholder], textarea[placeholder]'))) {
      const ph = (inp.getAttribute('placeholder') || '').trim();
      if (ph === 'Message' || ph.startsWith('Type a message')) {
        inp.setAttribute('placeholder', 'Ketik pesan');
        translatedCount += 1;
      }
    }

    for (const oldClock of Array.from(phoneFrame.querySelectorAll('[data-wacf-status-clock]'))) {
      oldClock.removeAttribute('data-wacf-status-clock');
    }

    const bubbleClockNodes = [];
    for (const tn of textNodes) {
      const trimmed = (tn.nodeValue || '').trim();
      if (!/^\d{1,2}:\d{2}$/.test(trimmed)) continue;
      const parent = tn.parentElement;
      if (!parent) continue;
      const inScroll = scrollContainer.contains(tn);
      if (!inScroll) {
        const r = parent.getBoundingClientRect();
        if (r.width > 0 && (r.top - pRect.top) < 56 && !phoneFrame.querySelector('[data-wacf-status-clock="1"]')) {
          parent.setAttribute('data-wacf-status-clock', '1');
          tn.nodeValue = (tn.nodeValue || '').replace(/\d{1,2}:\d{2}/, payload.statusBarClock);
        }
      } else {
        bubbleClockNodes.push({ tn, parent });
      }
    }

    let avatarCirclesPatched = 0;
    for (const el of Array.from(phoneFrame.querySelectorAll('div, span'))) {
      if (el.children.length !== 0) continue;
      const txt = (el.textContent || '').trim();
      if (!/^[A-Z]{1,2}$/.test(txt)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 18 || r.width > 72 || Math.abs(r.width - r.height) > 6) continue;
      const cs = window.getComputedStyle(el);
      const br = parseFloat(cs.borderRadius || '0');
      if (br < r.width * 0.35 && cs.borderRadius !== '9999px' && cs.borderRadius !== '50%') continue;

      const inScroll = scrollContainer.contains(el);
      const relCenter = (r.left - pRect.left) + r.width / 2;
      const avatarUri = !inScroll
        ? payload.contactAvatar
        : (relCenter > pRect.width * 0.58 ? payload.myAvatar : payload.contactAvatar);
      if (!avatarUri) continue;

      el.textContent = '';
      el.style.backgroundImage = `url("${avatarUri}")`;
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.style.overflow = 'hidden';
      avatarCirclesPatched += 1;
    }

    // Temukan track daftar pesan (LCA dari seluruh bubbleClockNodes di dalam scrollContainer)
    const targetRowCount = (payload.messages || []).length;
    let rowContainer = null;
    if (bubbleClockNodes.length >= 2) {
      let track = bubbleClockNodes[0].parent;
      const lastEl = bubbleClockNodes[bubbleClockNodes.length - 1].parent;
      while (track && track !== scrollContainer && !track.contains(lastEl)) {
        track = track.parentElement;
      }
      rowContainer = track || scrollContainer;
    } else {
      rowContainer = scrollContainer;
    }
    rowContainer.setAttribute('data-wacf-styled', '1');
    rowContainer.setAttribute('data-wacf-row-track', '1');
    rowContainer.style.paddingBottom = '32px';
    void rowContainer.offsetHeight;

    scrollContainer.scrollTop = 0;
    const scRect = scrollContainer.getBoundingClientRect();
    const vpCssH = scrollContainer.clientHeight || lockedVpH || 570;
    const scale = vpCssH > 0 ? (scRect.height / vpCssH) : 1;

    // Ratakan 1 lapis bila TheFake membungkus beberapa bubble beruntun pengirim yang sama dalam 1 grup <div>
    const topChildren = Array.from(rowContainer.children).filter((c) => c.getBoundingClientRect().height > 2);
    let rowEls = [];
    if (topChildren.length >= Math.floor(targetRowCount * 0.85)) {
      const off = Math.max(0, topChildren.length - targetRowCount);
      rowEls = topChildren.slice(off);
    } else {
      for (const grp of topChildren) {
        const subs = Array.from(grp.children).filter((c) => {
          const r = c.getBoundingClientRect();
          return r.height >= 18 && r.width >= 36;
        });
        const isVerticalStack = subs.length >= 2 && subs[1].getBoundingClientRect().top >= subs[0].getBoundingClientRect().bottom - 4;
        if (isVerticalStack) {
          rowEls.push(...subs);
        } else {
          rowEls.push(grp);
        }
      }
    }
    if (rowEls.length === 0) {
      rowEls = topChildren;
    }
    const R = rowEls.length;
    if (R === 0) {
      throw new Error('Tidak ada baris bubble terdeteksi di dalam rowContainer');
    }

    // Petakan setiap streamMeta[i] ke indeks baris rowEls[r] secara monoton maju menggunakan pencocokan teks/urutan
    const streamMeta = Array.isArray(payload.streamMeta) ? payload.streamMeta : [];
    const F = streamMeta.length;
    const streamToRowIdx = new Array(F).fill(0);
    if (R === F) {
      for (let i = 0; i < F; i++) streamToRowIdx[i] = i;
    } else {
      let curR = 0;
      for (let i = 0; i < F; i++) {
        const snip = String((streamMeta[i] && streamMeta[i].snippet) || '').trim().toLowerCase();
        let matched = -1;
        if (snip.length >= 3) {
          const searchCap = Math.min(R - 1, curR + 6);
          for (let candR = curR; candR <= searchCap; candR++) {
            const rTxt = String(rowEls[candR].textContent || '').toLowerCase();
            if (rTxt.includes(snip)) {
              matched = candR;
              break;
            }
          }
        }
        if (matched !== -1) {
          streamToRowIdx[i] = matched;
          curR = matched;
        } else {
          const approx = Math.min(R - 1, Math.max(curR, Math.round((i * (R - 1)) / Math.max(1, F - 1))));
          streamToRowIdx[i] = approx;
          curR = approx;
        }
      }
    }

    // Patch jam masing-masing bubble sesuai streamToRowIdx
    let bubbleTimesPatched = 0;
    const patchedNodes = new Set();
    for (let i = 0; i < F; i++) {
      const wantedTs = streamMeta[i] && streamMeta[i].timestamp;
      if (!wantedTs) continue;
      const hostRow = rowEls[streamToRowIdx[i]];
      if (!hostRow) continue;
      const rw = document.createTreeWalker(hostRow, NodeFilter.SHOW_TEXT, null);
      let chosen = null;
      let tNode;
      while ((tNode = rw.nextNode())) {
        if (!patchedNodes.has(tNode) && /^\d{1,2}:\d{2}$/.test((tNode.nodeValue || '').trim())) {
          chosen = tNode;
          break;
        }
      }
      if (chosen) {
        chosen.nodeValue = (chosen.nodeValue || '').replace(/\d{1,2}:\d{2}/, wantedTs);
        patchedNodes.add(chosen);
        bubbleTimesPatched += 1;
      }
    }

    const measureRows = () => {
      scrollContainer.scrollTop = 0;
      const baseTop = scrollContainer.getBoundingClientRect().top;
      const tops = [];
      const bots = [];
      const heights = [];
      for (let i = 0; i < R; i++) {
        const rect = rowEls[i].getBoundingClientRect();
        const t = (rect.top - baseTop) / scale;
        const b = (rect.bottom - baseTop) / scale;
        tops.push(t);
        bots.push(b);
        heights.push(b - t);
      }
      return { tops, bots, heights };
    };

    let m0 = measureRows();
    const bottomMarginTarget = 10;
    const naturalTotalH = m0.bots[R - 1] + bottomMarginTarget;

    const minSeam = 10;
    const idealSeam = 26;
    const maxStep = Math.max(200, vpCssH - minSeam);
    const idealStep = Math.max(180, vpCssH - idealSeam);

    let K = 1;
    let extraGapApplied = 0;
    if (naturalTotalH > vpCssH + 18) {
      K = Math.max(2, Math.ceil((naturalTotalH - vpCssH) / maxStep) + 1);
      const targetTotalH = vpCssH + (K - 1) * idealStep;
      if (targetTotalH > naturalTotalH && R > 2) {
        extraGapApplied = Math.min(7.2, (targetTotalH - naturalTotalH) / (R - 1));
        if (extraGapApplied >= 0.15) {
          for (let i = 0; i < R - 1; i++) {
            const curMb = parseFloat(window.getComputedStyle(rowEls[i]).marginBottom || '0') || 0;
            rowEls[i].setAttribute('data-wacf-styled', '1');
            rowEls[i].style.marginBottom = `${(curMb + extraGapApplied).toFixed(2)}px`;
          }
          void rowContainer.offsetHeight;
          m0 = measureRows();
        }
      }
    }

    const { tops, bots, heights } = m0;
    const scrollTops = new Array(K).fill(0);

    const computeNextSeamTop = (prevTop) => {
      const prevBot = prevTop + vpCssH;
      let r = R - 1;
      for (let i = 0; i < R; i++) {
        if (bots[i] > prevBot - 3) {
          r = i;
          break;
        }
      }
      const shownPx = Math.max(0, prevBot - tops[r]);
      const hiddenPx = Math.max(0, bots[r] - prevBot);
      let nextTop;
      if (heights[r] > 135) {
        if (shownPx <= 56) {
          nextTop = tops[r] - 8;
        } else if (hiddenPx >= 18) {
          nextTop = prevBot - 20;
        } else {
          nextTop = bots[r] - 14;
        }
      } else if (hiddenPx >= 14) {
        nextTop = tops[r] - 10;
      } else {
        nextTop = bots[r] - 14;
      }
      const minAllowed = Math.max(prevTop + 120, prevBot - 72);
      const maxAllowed = prevBot;
      return Math.max(minAllowed, Math.min(maxAllowed, nextTop));
    };

    if (K > 1) {
      let st0 = 0;
      const wb0 = vpCssH;
      let cutsBubble = false;
      for (let i = 0; i < R; i++) {
        if (tops[i] + 12 <= wb0 && bots[i] - 12 >= wb0) {
          cutsBubble = true;
          break;
        }
      }
      if (!cutsBubble) {
        for (let i = 0; i < R - 1; i++) {
          if (bots[i] - 12 < wb0 && tops[i + 1] + 12 > wb0) {
            const nudge = Math.round((tops[i + 1] + 22) - vpCssH);
            if (nudge > 0 && nudge <= 26 && (bots[R - 1] + bottomMarginTarget - nudge) >= vpCssH) {
              st0 = nudge;
            }
            break;
          }
        }
      }
      scrollTops[0] = st0;

      for (let s = 1; s < K; s++) {
        scrollTops[s] = Math.round(computeNextSeamTop(scrollTops[s - 1]));
      }

      const bottomAnchoredTop = Math.max(0, Math.round((bots[R - 1] + bottomMarginTarget) - vpCssH));
      const forwardFinalTop = scrollTops[K - 1];
      const deltaFinal = forwardFinalTop - bottomAnchoredTop;

      if (deltaFinal > 0) {
        const excess = Math.max(0, deltaFinal - 24);
        if (excess > 0 && K > 2) {
          for (let j = 1; j < K - 1; j++) {
            scrollTops[j] = Math.max(0, Math.round(scrollTops[j] - (excess * j) / (K - 1)));
          }
        }
        scrollTops[K - 1] = bottomAnchoredTop;
      } else if (deltaFinal < 0) {
        const deficit = bottomAnchoredTop - forwardFinalTop;
        for (let j = 1; j < K - 1; j++) {
          scrollTops[j] = Math.round(scrollTops[j] + (deficit * j) / (K - 1));
        }
        scrollTops[K - 1] = bottomAnchoredTop;
      }
    } else {
      scrollTops[0] = Math.max(0, Math.round((bots[R - 1] + bottomMarginTarget) - vpCssH));
    }

    const streamTops = streamToRowIdx.map((ri) => tops[ri] || 0);
    const streamBots = streamToRowIdx.map((ri) => bots[ri] || 0);

    return {
      vpCssH,
      rowCount: R,
      streamCount: F,
      naturalTotalH: Math.round(naturalTotalH),
      calibratedTotalH: Math.round(bots[R - 1] + bottomMarginTarget),
      extraGapApplied: Number(extraGapApplied.toFixed(2)),
      K,
      scrollTops,
      tops,
      bots,
      heights,
      streamTops,
      streamBots,
      translatedCount,
      bubbleTimesPatched,
      avatarCirclesPatched,
    };
  }, { payload: unifiedPayload, lockedVpH: lockInfo.vpCssH });

  return plan;
}

async function positionUnifiedViewportForSlide(page, targetScrollTop, statusBarClock, isFinalSlide, contentBottomCss, vpCssH) {
  const posInfo = await page.evaluate((args) => {
    const scope = document.querySelector('.preview-render-scope');
    if (!scope) return { ok: false };
    const scrollContainer = scope.querySelector('[data-wacf-scroll-vp="1"]');
    const rowContainer = scope.querySelector('[data-wacf-row-track="1"]');
    if (!scrollContainer) return { ok: false };

    const clockHost = scope.querySelector('[data-wacf-status-clock="1"]');
    if (clockHost) {
      const cw = document.createTreeWalker(clockHost, NodeFilter.SHOW_TEXT, null);
      let cNode;
      while ((cNode = cw.nextNode())) {
        if (/\d{1,2}:\d{2}/.test(cNode.nodeValue || '')) {
          cNode.nodeValue = (cNode.nodeValue || '').replace(/\d{1,2}:\d{2}/, args.statusBarClock);
          break;
        }
      }
    }

    if (rowContainer) {
      rowContainer.style.transform = '';
    }
    scrollContainer.scrollTop = Math.round(args.targetScrollTop);
    const actualScroll = scrollContainer.scrollTop;

    if (args.isFinalSlide && rowContainer && args.contentBottomCss < args.vpCssH - 22 && args.targetScrollTop === 0) {
      const shiftDown = Math.round((args.vpCssH - 12) - args.contentBottomCss);
      if (shiftDown > 12) {
        rowContainer.style.transform = `translateY(${shiftDown}px)`;
      }
    } else if (rowContainer && Math.abs(actualScroll - args.targetScrollTop) > 2) {
      const residual = Math.round(actualScroll - args.targetScrollTop);
      rowContainer.style.transform = `translateY(${residual}px)`;
    }

    return {
      ok: true,
      targetScroll: Math.round(args.targetScrollTop),
      actualScroll: Math.round(actualScroll),
      clock: args.statusBarClock,
    };
  }, { targetScrollTop, statusBarClock, isFinalSlide, contentBottomCss, vpCssH });

  await page.waitForTimeout(50);
  return posInfo;
}

function buildReflowedScriptFromViewportPlan(script, unifiedPayload, plan) {
  const origSlides = (script && script.slides) || [];
  const K = plan.K;
  const vpCssH = plan.vpCssH;
  const sTops = plan.streamTops || plan.tops;
  const sBots = plan.streamBots || plan.bots;
  const scrollTops = plan.scrollTops;
  const streamMeta = unifiedPayload.streamMeta || [];
  const F = streamMeta.length;

  const sceneIndices = [];
  for (let i = 0; i < F; i++) {
    if (streamMeta[i] && streamMeta[i].isScene) {
      sceneIndices.push(i);
    }
  }

  const assignedSlide = new Array(sceneIndices.length).fill(0);
  let minSlideAllowed = 0;
  for (let idx = 0; idx < sceneIndices.length; idx++) {
    const fIdx = sceneIndices[idx];
    const rTop = sTops[fIdx] || 0;
    const rBot = sBots[fIdx] || (rTop + 48);
    let bestS = minSlideAllowed;
    let bestVis = -Infinity;
    for (let s = minSlideAllowed; s < K; s++) {
      const wTop = scrollTops[s];
      const wBot = wTop + vpCssH;
      const vis = Math.max(0, Math.min(rBot, wBot) - Math.max(rTop, wTop));
      if (vis > bestVis + 0.5) {
        bestVis = vis;
        bestS = s;
      }
    }
    assignedSlide[idx] = bestS;
    minSlideAllowed = bestS;
  }

  const buckets = Array.from({ length: K }, () => []);
  for (let idx = 0; idx < sceneIndices.length; idx++) {
    buckets[assignedSlide[idx]].push(sceneIndices[idx]);
  }
  for (let s = 0; s < K; s++) {
    if (buckets[s].length === 0) {
      let donor = -1;
      for (let d = 1; d < K; d++) {
        if (s - d >= 0 && buckets[s - d].length >= 2) { donor = s - d; break; }
        if (s + d < K && buckets[s + d].length >= 2) { donor = s + d; break; }
      }
      if (donor !== -1) {
        if (donor < s) {
          for (let cur = donor; cur < s; cur++) {
            buckets[cur + 1].unshift(buckets[cur].pop());
          }
        } else {
          for (let cur = donor; cur > s; cur--) {
            buckets[cur - 1].push(buckets[cur].shift());
          }
        }
      }
    }
  }

  const firstOrig = origSlides[0] || {};
  const lastOrig = [...origSlides].reverse().find((s) => !s.ig_extension) || origSlides[origSlides.length - 1] || firstOrig;
  const firstSb = firstOrig.status_bar || {};
  const lastSb = lastOrig.status_bar || firstSb;
  const startBatt = Number(firstSb.battery_percent != null ? firstSb.battery_percent : 44);
  const endBatt = Math.min(startBatt, Number(lastSb.battery_percent != null ? lastSb.battery_percent : Math.max(15, startBatt - 5)));
  const netType = String(firstSb.network || '4G');
  const sigBars = Number(firstSb.signal_bars != null ? firstSb.signal_bars : 4);

  const firstOverlay = firstOrig.overlay_text || null;
  const lastOverlay = lastOrig.overlay_text || null;

  let prevClockAbs = null;
  let dayCarry = 0;
  let prevMsgRawMin = null;
  let prevBatt = startBatt;
  const reflowedSlides = [];

  for (let s = 0; s < K; s++) {
    const wTop = scrollTops[s];
    const wBot = wTop + vpCssH;
    const msgsForSlide = buckets[s].map((fIdx) => streamMeta[fIdx].msg);

    let lastVisHhmm = null;
    for (let i = 0; i < F; i++) {
      const vis = Math.min(sBots[i] || 0, wBot) - Math.max(sTops[i] || 0, wTop);
      if (vis >= 18 && streamMeta[i] && streamMeta[i].timestamp) {
        lastVisHhmm = streamMeta[i].timestamp;
      }
    }
    for (const m of msgsForSlide) {
      if (m && m.timestamp) lastVisHhmm = m.timestamp;
    }

    let rawMin = hhmmToMin(lastVisHhmm || firstSb.time || '22:15');
    if (rawMin == null) rawMin = 22 * 60 + 15;
    if (prevMsgRawMin != null && rawMin < prevMsgRawMin - 600) {
      dayCarry += 1440;
    }
    prevMsgRawMin = rawMin;

    let clockAbs = rawMin + dayCarry + (s % 3 === 1 ? 0 : 1);
    if (prevClockAbs != null && clockAbs < prevClockAbs) {
      clockAbs = prevClockAbs;
    }
    prevClockAbs = clockAbs;
    const clockStr = minToHhmm(clockAbs);

    let targetBatt = K > 1
      ? Math.round(startBatt - ((startBatt - endBatt) * s) / (K - 1))
      : startBatt;
    if (K >= 5 && startBatt - endBatt >= 3 && s > 0 && s < K - 1 && s % 3 === 1) {
      targetBatt = prevBatt;
    }
    targetBatt = Math.max(5, Math.min(prevBatt, targetBatt));
    prevBatt = targetBatt;

    const isFirst = s === 0;
    const isLast = s === K - 1;
    let ov = null;
    if (isFirst && firstOverlay) {
      ov = firstOverlay;
    } else if (isLast && lastOverlay) {
      ov = {
        position: 'bottom_banner',
        text: String(lastOverlay.text || ''),
      };
    }

    reflowedSlides.push({
      slide_number: s + 1,
      status_bar: {
        time: clockStr,
        battery_percent: targetBatt,
        signal_bars: sigBars,
        network: netType,
      },
      overlay_text: ov,
      contains_reveal: isLast,
      ig_extension: false,
      messages: msgsForSlide,
    });
  }

  return {
    ...script,
    slides: reflowedSlides,
  };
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

  const fullStream = [];
  if (convType !== 'first_contact' && history && Array.isArray(history.messages) && history.messages.length > 0) {
    fullStream.push({ item: { type: 'date_divider', date_label: history.date_label || 'Kemarin' }, sIdx: 0 });
    for (const hm of history.messages.slice(-5)) {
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

  const beforeCount = curIdx === 0 ? 0 : 2;
  const afterCount = isFinalSlide ? 0 : 3;
  const winStart = Math.max(0, ownFirst - beforeCount);
  const winEnd = Math.min(fullStream.length, ownLast + 1 + afterCount);
  const rawSeq = fullStream.slice(winStart, winEnd).map((e) => e.item);

  let nextId = 1;
  const expectedBubbleTimes = [];
  const deletedSenders = [];
  const tfMessages = rawSeq.map((m) =>
    convertMessageToTheFakeItem(m, nextId++, byId, contactName, sb.time, evidenceUris, avatars, expectedBubbleTimes, deletedSenders)
  );

  const rawBatt = Number(sb.battery_percent != null ? sb.battery_percent : 40);
  const batt5 = Math.max(5, Math.min(100, Math.round(rawBatt / 5) * 5));
  const sigBars = Number(sb.signal_bars != null ? sb.signal_bars : 4);
  const netPower = Math.max(25, Math.min(100, Math.round((sigBars / 4) * 100)));
  const statusBarClock = String(sb.time || '23:15');

  return {
    os: String(dev.os || 'android').toLowerCase() === 'ios' ? 'ios' : 'android',
    darkMode: String(dev.theme || 'dark').toLowerCase() !== 'light',
    shareFormat: 'short_video',
    statusBarClock,
    expectedBubbleTimes,
    deletedSenders,
    slideIdx: curIdx,
    isFinalSlide,
    focusStartIdx: ownFirst - winStart,
    focusEndIdx: ownLast - winStart,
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

async function captureTheFakePngBuffer(page, tempDir, tag, wantedRatio, stateLatch) {
  if (stateLatch && stateLatch.tryNativeExport) {
    stateLatch.tryNativeExport = false;
  }
  const lockedEl = await page.$('[data-wacf-phone-frame="1"]');
  if (lockedEl) {
    const buf = await lockedEl.screenshot({ type: 'png' });
    return { buffer: buf, captureMethod: 'locked-916-phone-frame' };
  }
  const buf = await page.locator('.preview-render-scope').screenshot({ type: 'png' });
  return { buffer: buf, captureMethod: 'preview-render-scope' };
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

async function buildDualSlidesFromBase916(pngBuffer, format, mode45) {
  const meta = await sharp(pngBuffer).metadata();
  const srcW = meta.width || 1080;
  const srcH = meta.height || 1920;

  const pad = (srcW > 600 && srcH > 900) ? 4 : 0;
  const cleanInput = pad > 0
    ? await sharp(pngBuffer).extract({ left: pad, top: pad, width: srcW - pad * 2, height: srcH - pad * 2 }).png().toBuffer()
    : pngBuffer;

  const master916Png = await sharp(cleanInput)
    .resize({ width: 1080, height: 1920, fit: 'cover', position: 'center', kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();
  const buf916 = await encodeWithMinBytes(master916Png, 1080, 1920, format);

  let canvas45Png;
  if (mode45 === 'ig_crop') {
    canvas45Png = await sharp(master916Png)
      .extract({ left: 0, top: 0, width: 1080, height: 1350 })
      .png()
      .toBuffer();
  } else if (mode45 === 'pillar_blur') {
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
  if (!slideFilter) {
    for (const sub of ['9_16', '4_5']) {
      const existing = await fsp.readdir(path.join(storyDir, sub)).catch(() => []);
      for (const fn of existing) {
        if (/^slide-\d+\.(jpg|jpeg|png)$/i.test(fn)) {
          await fsp.unlink(path.join(storyDir, sub, fn)).catch(() => {});
        }
      }
    }
  }

  const evidenceUris = await prepareEvidenceDataUris(script, images, allowPlaceholders);
  const avatars = await prepareAvatarDataUris(script, images);

  const execPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;
  const browser = await chromium.launch({
    executablePath: execPath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--font-render-hinting=none',
      '--enable-font-antialiasing',
    ],
  });

  const filesBySize = { '9_16': [], '4_5': [] };
  const telemetry = [];
  const stateLatch = { tryNativeExport: false };
  let finalScriptToSave = script;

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

    const unifiedPayload = buildUnifiedConversationPayload(script, evidenceUris, avatars);
    const plan = await injectUnifiedThreadAndPlanViewports(page, unifiedPayload);
    finalScriptToSave = buildReflowedScriptFromViewportPlan(script, unifiedPayload, plan);
    const reflowedSlides = finalScriptToSave.slides || [];
    const contentBottomCss = plan.bots[plan.rowCount - 1] || plan.vpCssH;

    for (let s = 0; s < reflowedSlides.length; s++) {
      const slideObj = reflowedSlides[s];
      const slideNum = s + 1;
      if (slideFilter && !slideFilter.has(slideNum)) continue;

      const t0 = Date.now();
      const targetScroll = plan.scrollTops[s] || 0;
      const prevBottom = s > 0 ? (plan.scrollTops[s - 1] + plan.vpCssH) : 0;
      const seamOverlapPx = s > 0 ? (prevBottom - targetScroll) : 0;

      const posInfo = await positionUnifiedViewportForSlide(
        page,
        targetScroll,
        slideObj.status_bar.time,
        s === reflowedSlides.length - 1,
        contentBottomCss,
        plan.vpCssH
      );
      const cap = await captureTheFakePngBuffer(page, tempDir, `base916_s${slideNum}`, 1920 / 1080, stateLatch);
      const dual = await buildDualSlidesFromBase916(cap.buffer, format, mode45);

      const out916 = path.join(storyDir, '9_16', `slide-${slideNum}.${ext}`);
      await fsp.writeFile(out916, dual.buf916);
      filesBySize['9_16'].push({
        slide_number: slideNum,
        path: out916,
        bytes: dual.buf916.length,
        source_dimensions: `${dual.sourceWidth}x${dual.sourceHeight}`,
        inject_method: 'zustand-locked916-2pass-pager',
        capture_method: cap.captureMethod,
        scroll_top_css: targetScroll,
        seam_overlap_css: seamOverlapPx,
        elapsed_ms: Date.now() - t0,
      });

      const out45 = path.join(storyDir, '4_5', `slide-${slideNum}.${ext}`);
      await fsp.writeFile(out45, dual.buf45);
      filesBySize['4_5'].push({
        slide_number: slideNum,
        path: out45,
        bytes: dual.buf45.length,
        source_dimensions: `${dual.sourceWidth}x${dual.sourceHeight}`,
        mode_4_5: mode45,
        inject_method: 'zustand-locked916-2pass-pager',
        capture_method: cap.captureMethod,
        scroll_top_css: targetScroll,
        seam_overlap_css: seamOverlapPx,
        elapsed_ms: Date.now() - t0,
      });

      telemetry.push({
        slide: slideNum,
        total_slides: reflowedSlides.length,
        source_dim: `${dual.sourceWidth}x${dual.sourceHeight}`,
        bytes_9_16: dual.buf916.length,
        bytes_4_5: dual.buf45.length,
        mode_4_5: mode45,
        avatar_mode: avatars.mode,
        scroll_top_css: targetScroll,
        seam_overlap_css: seamOverlapPx,
        vp_css_h: plan.vpCssH,
        extra_gap_css: plan.extraGapApplied,
        pos: posInfo,
        capture: cap.captureMethod,
        ms: Date.now() - t0,
      });
    }

    await fsp.writeFile(path.join(storyDir, 'script.json'), JSON.stringify(finalScriptToSave, null, 2), 'utf8');
  } finally {
    await browser.close().catch(() => {});
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }

  return {
    engine: 'thefake-playwright-web',
    pager_version: 'v16.8.3-locked916-zero-repetition-seam-slicer',
    mode_4_5: mode45,
    avatar_mode: avatars.mode,
    story_code: storyCode,
    part_number: part,
    format,
    slide_count: (finalScriptToSave.slides || []).length,
    output_dir: storyDir,
    files: filesBySize,
    telemetry,
  };
}

module.exports = {
  renderCarouselViaTheFake,
  buildTheFakeSlideState,
  buildUnifiedConversationPayload,
  THEFAKE_EDITOR_URL,
};
