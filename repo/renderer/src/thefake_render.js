'use strict';

/**
 * thefake_render.js — Penggerak Headless Playwright ke Editor Web TheFake
 * (https://www.thefake.design/app?platform=whatsapp&mode=chat&panel=editor)
 *
 * Arsitektur v16.8.4 (Sliding-Cursor 18-Message Window Zero-Repetition Continuous-Scroll + Roboto Skia 3x):
 *   1. Setiap slide menyuntikkan jendela 15-19 pesan (100% berada di zona stabil TheFake seperti v16.7.4
 *      tanpa membuat kartu preview melar atau memicu batas pesan editor).
 *   2. Kursor sambungan layar (`cursorStreamIdx`) diukur langsung dari piksel DOM Chromium pada slide sebelumnya:
 *      - Slide 1 dimulai dari atas (`scrollTop = 0`, atau geser mikro 12-22px bila batas bawah jatuh di celah kosong)
 *        dan mencatat indeks persis bubble yang terpotong di batas atas bar `Ketik pesan`.
 *      - Slide s+1 hanya membawa 1 bubble konteks di atas `cursorStreamIdx` dan langsung memposisikan
 *        `scrollContainer.scrollTop` tepat pada `cursorStreamIdx` (`topCss - 10` bila melanjutkan bubble yang
 *        terpotong di tengah, atau `botCss - 14` bila hanya menampilkan pinggir bawah bubble sebelumnya).
 *        Hasilnya: 0 bubble utuh dari slide sebelumnya yang diulang di setengah layar atas!
 *      - Menjelang akhir utas (1-2 slide terakhir), spasi mikro positif (`0..+7px` per baris) dikalibrasi
 *        otomatis agar Slide terakhir berlabuh tepat ~10px di atas bar `Ketik pesan` (0% ruang kosong bawah
 *        sekaligus 0 pengulangan setengah layar atas!).
 *   3. Menulis kembali `storyDir/script.json` yang tersinkronisasi 1:1 dengan `1..K` layar hasil render.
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
const WINDOW_SIZE = 18;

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

function buildMasterConversationStream(script) {
  const meta = (script && script.story_meta) || {};
  const convType = meta.conversation_type || 'established';
  const history = script && script.conversation_history;
  const allSlides = (script && script.slides) || [];

  const byId = new Map();
  if (history && Array.isArray(history.messages)) {
    for (const hm of history.messages) if (hm && hm.id) byId.set(hm.id, hm);
  }
  for (const s of allSlides) {
    for (const m of s.messages || []) if (m && m.id) byId.set(m.id, m);
  }

  const entries = [];
  if (convType !== 'first_contact' && history && Array.isArray(history.messages) && history.messages.length > 0) {
    const d1 = { type: 'date_divider', date_label: history.date_label || 'Kemarin' };
    entries.push({ msg: d1, isScene: false, timestamp: null, snippet: String(d1.date_label) });
    for (const hm of history.messages.slice(-5)) {
      entries.push({ msg: hm, isScene: false, timestamp: hm.timestamp || null, snippet: String(hm.content || '').slice(0, 18) });
    }
    const d2 = { type: 'date_divider', date_label: 'Hari ini' };
    entries.push({ msg: d2, isScene: false, timestamp: null, snippet: 'Hari ini' });
  }

  for (let si = 0; si < allSlides.length; si++) {
    const slMsgs = (allSlides[si] && allSlides[si].messages) || [];
    for (let mi = 0; mi < slMsgs.length; mi++) {
      const m = slMsgs[mi];
      if (!m) continue;
      if (si === 0 && mi === 0 && m.type === 'date_divider' && entries.length > 0) continue;
      entries.push({
        msg: m,
        isScene: true,
        isPhoto: m.type === 'image',
        timestamp: m.timestamp || null,
        snippet: String(m.content || m.caption || m.date_label || '').slice(0, 18),
      });
    }
  }

  return { entries, byId };
}

function buildWindowPayloadForCursor(script, streamEntries, byId, evidenceUris, avatars, cursorOpts) {
  const dev = (script && script.device_config) || {};
  const allSlides = (script && script.slides) || [];
  const firstSb = (allSlides[0] && allSlides[0].status_bar) || {};
  const contactName = String(dev.contact_name || 'Kontak');
  const F = streamEntries.length;

  const cursorIdx = Math.max(0, Math.min(F - 1, Number(cursorOpts.cursorIdx || 0)));
  const remaining = F - cursorIdx;
  const isNearEnd = remaining <= 15;
  const contextBefore = cursorIdx === 0 ? 0 : (isNearEnd ? Math.min(4, cursorIdx) : 1);
  const winStart = Math.max(0, cursorIdx - contextBefore);
  const winEnd = isNearEnd ? F : Math.min(F, winStart + WINDOW_SIZE);
  const slice = streamEntries.slice(winStart, winEnd);
  const localCursorIdx = cursorIdx - winStart;

  let nextId = 1;
  const expectedBubbleTimes = [];
  const deletedSenders = [];
  const tfMessages = slice.map((e) =>
    convertMessageToTheFakeItem(e.msg, nextId++, byId, contactName, firstSb.time, evidenceUris, avatars, expectedBubbleTimes, deletedSenders)
  );

  const rawBatt = Number(cursorOpts.batteryPercent != null ? cursorOpts.batteryPercent : (firstSb.battery_percent ?? 44));
  const batt5 = Math.max(5, Math.min(100, Math.round(rawBatt / 5) * 5));
  const sigBars = Number(firstSb.signal_bars != null ? firstSb.signal_bars : 4);
  const netPower = Math.max(25, Math.min(100, Math.round((sigBars / 4) * 100)));
  const initialClock = String(cursorOpts.initialClock || firstSb.time || '22:15');

  return {
    os: String(dev.os || 'android').toLowerCase() === 'ios' ? 'ios' : 'android',
    darkMode: String(dev.theme || 'dark').toLowerCase() !== 'light',
    shareFormat: 'short_video',
    statusBarClock: initialClock,
    expectedBubbleTimes,
    deletedSenders,
    windowMeta: slice,
    winStart,
    winEnd,
    totalStreamLen: F,
    localCursorIdx,
    cutMode: String(cursorOpts.cutMode || 'start_of_thread'),
    photoSkipOffsetPx: Number(cursorOpts.photoSkipOffsetPx || 0),
    forcedExtraGapPx: Number(cursorOpts.forcedExtraGapPx || 0),
    contactAvatar: avatars.contactAvatar,
    myAvatar: avatars.myAvatar,
    header: {
      name: contactName,
      status: String(dev.contact_status || 'online'),
      avatar: avatars.contactAvatar,
      time: initialClock,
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
 * Suntikkan jendela <= 19 pesan (100% stabil di TheFake seperti v16.7.4!), posisikan scrollTop
 * tepat di kursor sambungan tanpa mengulang bubble atas, perbarui jam status bar sesuai pesan terakhir
 * yang tampak di layar, dan kembalikan kursor eksak untuk slide berikutnya.
 */
async function injectWindowAndAdvanceCursor(page, windowPayload) {
  await page.mouse.move(0, 0).catch(() => {});
  await page.evaluate(() => {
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
      el.style.marginBottom = '';
      el.style.paddingBottom = '';
      el.style.overflow = '';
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
      msgCount: (finalSt.messages || []).length,
    };
  }, windowPayload);

  if (res.method !== 'zustand-direct-api') {
    throw new Error(`Zustand store API tidak tertangkap: ${JSON.stringify(res)}`);
  }

  await page.waitForTimeout(650);
  await page.evaluate(async () => {
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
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
          setTimeout(done, 2200);
        });
      })
    );
  });
  await page.waitForTimeout(80);

  const stepResult = await page.evaluate((payload) => {
    const scope = document.querySelector('.preview-render-scope');
    if (!scope) throw new Error('preview-render-scope hilang');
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

    for (const inp of Array.from(scope.querySelectorAll('input[placeholder], textarea[placeholder]'))) {
      const ph = (inp.getAttribute('placeholder') || '').trim();
      if (ph === 'Message' || ph.startsWith('Type a message')) {
        inp.setAttribute('placeholder', 'Ketik pesan');
        translatedCount += 1;
      }
    }

    let scrollContainer = null;
    for (const d of Array.from(scope.querySelectorAll('div'))) {
      const cs = window.getComputedStyle(d);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && d.clientHeight >= 240) {
        scrollContainer = d;
        break;
      }
    }
    if (scrollContainer) {
      scrollContainer.scrollTop = 0;
    }

    let statusClockNode = null;
    const bubbleClockNodes = [];
    for (const tn of textNodes) {
      const trimmed = (tn.nodeValue || '').trim();
      if (!/^\d{1,2}:\d{2}$/.test(trimmed)) continue;
      const parent = tn.parentElement;
      if (!parent) continue;
      const inScroll = scrollContainer ? scrollContainer.contains(tn) : ((parent.getBoundingClientRect().top - sRect.top) >= 72);
      if (!inScroll) {
        const r = parent.getBoundingClientRect();
        if (r.width > 0 && (r.top - sRect.top) < 56 && !statusClockNode) {
          statusClockNode = tn;
          tn.nodeValue = (tn.nodeValue || '').replace(/\d{1,2}:\d{2}/, payload.statusBarClock);
        }
      } else {
        bubbleClockNodes.push({ tn, parent });
      }
    }

    const expected = Array.isArray(payload.expectedBubbleTimes) ? payload.expectedBubbleTimes : [];
    const nMap = Math.min(bubbleClockNodes.length, expected.length);
    for (let i = 0; i < nMap; i++) {
      bubbleClockNodes[i].tn.nodeValue = expected[i];
    }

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

    if (!scrollContainer || bubbleClockNodes.length < 1) {
      return {
        reachedEnd: true,
        nextCursorGlobal: payload.totalStreamLen,
        nextCutMode: 'done',
        nextPhotoSkipPx: 0,
        nextForcedGapPx: 0,
        visibleLocalRange: [payload.localCursorIdx, (payload.windowMeta || []).length - 1],
        lastVisibleTimestamp: null,
        scrollDebug: { fallbackNoScroll: true },
      };
    }

    scrollContainer.scrollTop = 0;
    const scRect = scrollContainer.getBoundingClientRect();
    const vpCssH = scrollContainer.clientHeight || 570;
    const scale = vpCssH > 0 ? (scRect.height / vpCssH) : 1;

    let track = bubbleClockNodes[0].parent;
    const lastClockEl = bubbleClockNodes[bubbleClockNodes.length - 1].parent;
    while (track && track !== scrollContainer && !track.contains(lastClockEl)) {
      track = track.parentElement;
    }
    const rowContainer = track || scrollContainer;
    rowContainer.setAttribute('data-wacf-styled', '1');
    rowContainer.style.paddingBottom = '36px';
    void rowContainer.offsetHeight;

    const targetCount = (payload.windowMeta || []).length;
    const topChildren = Array.from(rowContainer.children).filter((c) => c.getBoundingClientRect().height > 2);
    let rowEls = [];
    if (topChildren.length >= Math.floor(targetCount * 0.85)) {
      const off = Math.max(0, topChildren.length - targetCount);
      rowEls = topChildren.slice(off);
    } else {
      for (const grp of topChildren) {
        const subs = Array.from(grp.children).filter((c) => {
          const r = c.getBoundingClientRect();
          return r.height >= 18 && r.width >= 36;
        });
        const isStack = subs.length >= 2 && subs[1].getBoundingClientRect().top >= subs[0].getBoundingClientRect().bottom - 4;
        if (isStack) rowEls.push(...subs);
        else rowEls.push(grp);
      }
    }
    if (rowEls.length === 0) rowEls = topChildren;
    const R = rowEls.length;

    // Petakan indeks windowMeta[0..W-1] ke indeks rowEls[0..R-1]
    const winMeta = payload.windowMeta || [];
    const W = winMeta.length;
    const metaToRow = new Array(W).fill(0);
    const rowToMeta = new Array(R).fill(0);
    if (R === W) {
      for (let i = 0; i < W; i++) { metaToRow[i] = i; rowToMeta[i] = i; }
    } else {
      let curR = 0;
      for (let i = 0; i < W; i++) {
        const snip = String((winMeta[i] && winMeta[i].snippet) || '').trim().toLowerCase();
        let found = -1;
        if (snip.length >= 3) {
          for (let cr = curR; cr <= Math.min(R - 1, curR + 5); cr++) {
            if (String(rowEls[cr].textContent || '').toLowerCase().includes(snip)) {
              found = cr;
              break;
            }
          }
        }
        const pickR = found !== -1 ? found : Math.min(R - 1, Math.max(curR, Math.round((i * (R - 1)) / Math.max(1, W - 1))));
        metaToRow[i] = pickR;
        curR = pickR;
      }
      for (let r = 0; r < R; r++) {
        let bestM = 0;
        let bestD = Infinity;
        for (let i = 0; i < W; i++) {
          const d = Math.abs(metaToRow[i] - r);
          if (d < bestD) { bestD = d; bestM = i; }
        }
        rowToMeta[r] = bestM;
      }
    }

    const measure = () => {
      scrollContainer.scrollTop = 0;
      const baseT = scrollContainer.getBoundingClientRect().top;
      const tops = [];
      const bots = [];
      const heights = [];
      for (let r = 0; r < R; r++) {
        const rc = rowEls[r].getBoundingClientRect();
        const t = (rc.top - baseT) / scale;
        const b = (rc.bottom - baseT) / scale;
        tops.push(t);
        bots.push(b);
        heights.push(b - t);
      }
      return { tops, bots, heights };
    };

    const applyExtraRowGap = (fromRow, gapPx) => {
      if (gapPx < 0.15) return;
      for (let r = Math.max(0, fromRow); r < R - 1; r++) {
        const curMb = parseFloat(window.getComputedStyle(rowEls[r]).marginBottom || '0') || 0;
        rowEls[r].setAttribute('data-wacf-styled', '1');
        rowEls[r].style.marginBottom = `${(curMb + gapPx).toFixed(2)}px`;
      }
      void rowContainer.offsetHeight;
    };

    const cursorRow = metaToRow[Math.max(0, Math.min(W - 1, payload.localCursorIdx))];
    if (payload.forcedExtraGapPx > 0.15) {
      applyExtraRowGap(cursorRow, payload.forcedExtraGapPx);
    }

    let { tops, bots, heights } = measure();
    const windowReachesStreamEnd = payload.winEnd >= payload.totalStreamLen;

    const computeDesiredTop = () => {
      if (payload.cutMode === 'start_of_thread') {
        let st0 = 0;
        if (!windowReachesStreamEnd || (bots[R - 1] + 10) > vpCssH + 18) {
          let cuts = false;
          for (let r = 0; r < R; r++) {
            if (tops[r] + 12 <= vpCssH && bots[r] - 12 >= vpCssH) { cuts = true; break; }
          }
          if (!cuts) {
            for (let r = 0; r < R - 1; r++) {
              if (bots[r] - 12 < vpCssH && tops[r + 1] + 12 > vpCssH) {
                const nudge = Math.round((tops[r + 1] + 22) - vpCssH);
                if (nudge > 0 && nudge <= 26) st0 = nudge;
                break;
              }
            }
          }
        }
        return st0;
      }
      if (payload.cutMode === 'continue_mid_photo') {
        return Math.max(0, Math.round(tops[cursorRow] + payload.photoSkipOffsetPx));
      }
      if (payload.cutMode === 'clip_prev_tail' && cursorRow > 0) {
        return Math.max(0, Math.round(bots[cursorRow - 1] - 14));
      }
      return Math.max(0, Math.round(tops[cursorRow] - 10));
    };

    let targetScroll = computeDesiredTop();
    let nextForcedGapPx = 0;
    let isFinalSlide = false;

    if (windowReachesStreamEnd) {
      const remUnreadH = (bots[R - 1] + 10) - targetScroll;
      const unreadRows = Math.max(1, (R - 1) - cursorRow);
      if (remUnreadH <= vpCssH + 22) {
        isFinalSlide = true;
        if (remUnreadH < vpCssH - 16 && payload.forcedExtraGapPx <= 0.15 && unreadRows >= 1) {
          const addGap = Math.min(7.5, (vpCssH - 12 - remUnreadH) / unreadRows);
          applyExtraRowGap(cursorRow, addGap);
          ({ tops, bots, heights } = measure());
        }
        targetScroll = Math.max(0, Math.round((bots[R - 1] + 10) - vpCssH));
      } else if (remUnreadH < 2 * vpCssH - 36 && payload.forcedExtraGapPx <= 0.15 && unreadRows >= 2) {
        // Tersisa tepat 2 layar (slide ini + 1 slide penutup): kalibrasi spasi mikro merata di kedua layar
        const pairGap = Math.min(7.0, (2 * vpCssH - 36 - remUnreadH) / unreadRows);
        applyExtraRowGap(cursorRow, pairGap);
        ({ tops, bots, heights } = measure());
        nextForcedGapPx = pairGap;
        targetScroll = computeDesiredTop();
      }
    }

    scrollContainer.scrollTop = Math.round(targetScroll);
    scrollContainer.setAttribute('data-wacf-styled', '1');
    scrollContainer.style.overflowY = 'hidden';
    const actualScroll = scrollContainer.scrollTop;

    // Bila slide terakhir sangat pendek (totalH < vpCssH), rapatkan ke atas bar Ketik pesan via translateY
    if (isFinalSlide) {
      const lastBottomNow = (rowEls[R - 1].getBoundingClientRect().bottom - scRect.top) / scale;
      const gapBottom = (vpCssH - 12) - lastBottomNow;
      if (gapBottom > 20) {
        rowContainer.style.transform = `translateY(${Math.round(gapBottom)}px)`;
      }
    } else if (Math.abs(actualScroll - targetScroll) > 2) {
      rowContainer.style.transform = `translateY(${Math.round(actualScroll - targetScroll)}px)`;
    }

    const winTop = targetScroll;
    const winBot = targetScroll + vpCssH;

    // Cari jam pesan terakhir yang benar-benar tampak di layar ini untuk disinkronkan ke jam Status Bar atas!
    let lastVisTs = null;
    let firstDomMeta = payload.localCursorIdx;
    let lastDomMeta = payload.localCursorIdx;
    let seenAny = false;
    for (let i = 0; i < W; i++) {
      const r = metaToRow[i];
      const vis = Math.min(bots[r], winBot) - Math.max(tops[r], winTop);
      if (vis >= 18) {
        if (winMeta[i] && winMeta[i].timestamp) lastVisTs = winMeta[i].timestamp;
        if (winMeta[i] && winMeta[i].isScene && vis >= 22) {
          if (!seenAny) { firstDomMeta = i; seenAny = true; }
          lastDomMeta = i;
        }
      }
    }

    if (isFinalSlide) {
      return {
        reachedEnd: true,
        nextCursorGlobal: payload.totalStreamLen,
        nextCutMode: 'done',
        nextPhotoSkipPx: 0,
        nextForcedGapPx: 0,
        visibleLocalRange: [payload.localCursorIdx, W - 1],
        lastVisibleTimestamp: lastVisTs,
        statusClockNodeExists: Boolean(statusClockNode),
        scrollDebug: { vpCssH, targetScroll, actualScroll, R, isFinalSlide: true },
      };
    }

    // Tentukan baris r yang memotong tepi bawah winBot untuk kursor slide berikutnya (0 pengulangan chat atas!)
    let cutRow = R - 1;
    for (let r = Math.max(0, cursorRow); r < R; r++) {
      if (bots[r] > winBot - 3) {
        cutRow = r;
        break;
      }
    }
    const shownPx = Math.max(0, winBot - tops[cutRow]);
    const hiddenPx = Math.max(0, bots[cutRow] - winBot);
    const cutMetaLocal = rowToMeta[cutRow];

    let nextLocalCursor;
    let nextCutMode;
    let nextPhotoSkipPx = 0;

    if (heights[cutRow] > 135) {
      if (shownPx <= 56) {
        nextLocalCursor = cutMetaLocal;
        nextCutMode = 'resume_cut_bubble';
      } else if (hiddenPx >= 18) {
        nextLocalCursor = cutMetaLocal;
        nextCutMode = 'continue_mid_photo';
        nextPhotoSkipPx = Math.max(0, Math.round(shownPx - 20));
      } else {
        nextLocalCursor = cutMetaLocal + 1;
        nextCutMode = 'clip_prev_tail';
      }
    } else if (hiddenPx >= 14) {
      nextLocalCursor = cutMetaLocal;
      nextCutMode = 'resume_cut_bubble';
    } else {
      nextLocalCursor = cutMetaLocal + 1;
      nextCutMode = 'clip_prev_tail';
    }

    // Jaminan kemajuan monoton minimal +1 baris agar tidak pernah berputar di tempat
    if (nextLocalCursor <= payload.localCursorIdx && !(nextCutMode === 'continue_mid_photo' && nextPhotoSkipPx > payload.photoSkipOffsetPx + 40)) {
      nextLocalCursor = payload.localCursorIdx + 1;
      nextCutMode = 'clip_prev_tail';
      nextPhotoSkipPx = 0;
    }

    const nextCursorGlobal = payload.winStart + nextLocalCursor;
    const endLocalExclusive = Math.max(payload.localCursorIdx + 1, nextLocalCursor);

    return {
      reachedEnd: nextCursorGlobal >= payload.totalStreamLen,
      nextCursorGlobal,
      nextCutMode,
      nextPhotoSkipPx,
      nextForcedGapPx,
      visibleLocalRange: [firstDomMeta, Math.min(W - 1, Math.max(firstDomMeta, endLocalExclusive - 1))],
      lastVisibleTimestamp: lastVisTs,
      statusClockNodeExists: Boolean(statusClockNode),
      scrollDebug: { vpCssH, targetScroll, actualScroll, R, cutRow, shownPx: Math.round(shownPx), hiddenPx: Math.round(hiddenPx), nextCutMode },
    };
  }, windowPayload);

  return stepResult;
}

async function patchStatusClockBeforeCapture(page, clockStr) {
  await page.evaluate((wantedClock) => {
    const scope = document.querySelector('.preview-render-scope');
    if (!scope) return;
    const sRect = scope.getBoundingClientRect();
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, null);
    let tn;
    while ((tn = walker.nextNode())) {
      const trimmed = (tn.nodeValue || '').trim();
      if (!/^\d{1,2}:\d{2}$/.test(trimmed)) continue;
      const p = tn.parentElement;
      if (!p) continue;
      const r = p.getBoundingClientRect();
      if (r.width > 0 && (r.top - sRect.top) < 56) {
        tn.nodeValue = (tn.nodeValue || '').replace(/\d{1,2}:\d{2}/, wantedClock);
        break;
      }
    }
  }, clockStr);
  await page.waitForTimeout(35);
}

// ============================================================================
// Fungsi legacy (dipertahankan untuk kompatibilitas ekspor modul)
// ============================================================================
function buildTheFakeSlideState(script, slide, evidenceUris, avatars, slideIdx, allSlidesArg) {
  const { entries, byId } = buildMasterConversationStream(script);
  return buildWindowPayloadForCursor(script, entries, byId, evidenceUris, avatars, {
    cursorIdx: 0,
    cutMode: 'start_of_thread',
  });
}

async function captureTheFakePngBuffer(page, tempDir, tag, wantedRatio, stateLatch) {
  if (stateLatch && stateLatch.tryNativeExport) {
    stateLatch.tryNativeExport = false;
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
  const origSlides = (script && script.slides) || [];
  const firstOrig = origSlides[0] || {};
  const lastOrig = [...origSlides].reverse().find((s) => !s.ig_extension) || origSlides[origSlides.length - 1] || firstOrig;
  const firstSb = firstOrig.status_bar || {};
  const lastSb = lastOrig.status_bar || firstSb;
  const startBatt = Number(firstSb.battery_percent != null ? firstSb.battery_percent : 44);
  const endBatt = Math.min(startBatt, Number(lastSb.battery_percent != null ? lastSb.battery_percent : Math.max(15, startBatt - 5)));
  const netType = String(firstSb.network || '4G');
  const sigBars = Number(firstSb.signal_bars != null ? firstSb.signal_bars : 4);

  const { entries: streamEntries, byId } = buildMasterConversationStream(script);
  const reflowedSlides = [];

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

    let cursorIdx = 0;
    let cutMode = 'start_of_thread';
    let photoSkipOffsetPx = 0;
    let forcedExtraGapPx = 0;
    let prevClockAbs = null;
    let dayCarry = 0;
    let prevMsgRawMin = null;
    let prevBatt = startBatt;
    let assignedSceneUpTo = -1;
    const maxSlidesGuard = 16;

    for (let s = 0; s < maxSlidesGuard && cursorIdx < streamEntries.length; s++) {
      const slideNum = s + 1;
      const t0 = Date.now();
      const approxProgress = Math.min(1, s / Math.max(1, (origSlides.length || 9) - 1));
      let curBatt = Math.round(startBatt - (startBatt - endBatt) * approxProgress);
      if (s > 0 && s % 3 === 1) curBatt = prevBatt;
      curBatt = Math.max(5, Math.min(prevBatt, curBatt));
      prevBatt = curBatt;

      const winPayload = buildWindowPayloadForCursor(script, streamEntries, byId, evidenceUris, avatars, {
        cursorIdx,
        cutMode,
        photoSkipOffsetPx,
        forcedExtraGapPx,
        batteryPercent: curBatt,
        initialClock: firstSb.time || '22:15',
      });

      const stepRes = await injectWindowAndAdvanceCursor(page, winPayload);

      // Kumpulkan pesan adegan utama (isScene) yang tampil di layar ini tanpa duplikasi antar-slide
      const nextGlobal = stepRes.reachedEnd ? streamEntries.length : stepRes.nextCursorGlobal;
      const sliceEndGlobal = Math.max(cursorIdx + 1, nextGlobal);
      const slideMsgs = [];
      for (let g = Math.max(cursorIdx, assignedSceneUpTo + 1); g < Math.min(streamEntries.length, sliceEndGlobal); g++) {
        if (streamEntries[g] && streamEntries[g].isScene) {
          slideMsgs.push(streamEntries[g].msg);
          assignedSceneUpTo = g;
        }
      }
      if (slideMsgs.length === 0) {
        // Fallback apabila foto tinggi dibagi 2 layar (`continue_mid_photo`): pinjam pesan konteks terdekat agar schema minItems:1 terpenuhi
        for (let g = Math.min(streamEntries.length - 1, cursorIdx); g >= 0; g--) {
          if (streamEntries[g] && streamEntries[g].isScene) {
            slideMsgs.push(streamEntries[g].msg);
            break;
          }
        }
      }

      // Hitung jam status bar atas dari pesan terakhir yang benar-benar tampak di layar ini
      let lastTs = stepRes.lastVisibleTimestamp;
      for (const m of slideMsgs) {
        if (m && m.timestamp) lastTs = m.timestamp;
      }
      let rawMin = hhmmToMin(lastTs || firstSb.time || '22:15');
      if (rawMin == null) rawMin = 22 * 60 + 15;
      if (prevMsgRawMin != null && rawMin < prevMsgRawMin - 600) {
        dayCarry += 1440;
      }
      prevMsgRawMin = rawMin;
      let clockAbs = rawMin + dayCarry + (s % 3 === 1 ? 0 : 1);
      if (prevClockAbs != null && clockAbs < prevClockAbs) clockAbs = prevClockAbs;
      prevClockAbs = clockAbs;
      const clockStr = minToHhmm(clockAbs);

      await patchStatusClockBeforeCapture(page, clockStr);

      if (!slideFilter || slideFilter.has(slideNum)) {
        const cap = await captureTheFakePngBuffer(page, tempDir, `base916_s${slideNum}`, 1920 / 1080, stateLatch);
        const dual = await buildDualSlidesFromBase916(cap.buffer, format, mode45);

        const out916 = path.join(storyDir, '9_16', `slide-${slideNum}.${ext}`);
        await fsp.writeFile(out916, dual.buf916);
        filesBySize['9_16'].push({
          slide_number: slideNum,
          path: out916,
          bytes: dual.buf916.length,
          source_dimensions: `${dual.sourceWidth}x${dual.sourceHeight}`,
          inject_method: 'zustand-sliding-18msg-cursor',
          capture_method: cap.captureMethod,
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
          inject_method: 'zustand-sliding-18msg-cursor',
          capture_method: cap.captureMethod,
          elapsed_ms: Date.now() - t0,
        });

        telemetry.push({
          slide: slideNum,
          source_dim: `${dual.sourceWidth}x${dual.sourceHeight}`,
          bytes_9_16: dual.buf916.length,
          bytes_4_5: dual.buf45.length,
          cursor_start: cursorIdx,
          cursor_next: stepRes.nextCursorGlobal,
          scroll: stepRes.scrollDebug,
          clock: clockStr,
          ms: Date.now() - t0,
        });
      }

      reflowedSlides.push({
        slide_number: slideNum,
        status_bar: {
          time: clockStr,
          battery_percent: curBatt,
          signal_bars: sigBars,
          network: netType,
        },
        overlay_text: null,
        contains_reveal: false,
        ig_extension: false,
        messages: slideMsgs,
      });

      if (stepRes.reachedEnd) break;
      cursorIdx = stepRes.nextCursorGlobal;
      cutMode = stepRes.nextCutMode;
      photoSkipOffsetPx = stepRes.nextPhotoSkipPx;
      forcedExtraGapPx = stepRes.nextForcedGapPx;
    }

    if (reflowedSlides.length > 0) {
      if (firstOrig.overlay_text) {
        reflowedSlides[0].overlay_text = firstOrig.overlay_text;
      }
      const lastRef = reflowedSlides[reflowedSlides.length - 1];
      lastRef.contains_reveal = true;
      if (lastOrig.overlay_text) {
        lastRef.overlay_text = {
          position: 'bottom_banner',
          text: String(lastOrig.overlay_text.text || ''),
        };
      }
    }

    const finalScriptToSave = {
      ...script,
      slides: reflowedSlides,
    };
    await fsp.writeFile(path.join(storyDir, 'script.json'), JSON.stringify(finalScriptToSave, null, 2), 'utf8');
  } finally {
    await browser.close().catch(() => {});
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }

  return {
    engine: 'thefake-playwright-web',
    pager_version: 'v16.8.4-sliding-18msg-zero-repetition',
    mode_4_5: mode45,
    avatar_mode: avatars.mode,
    story_code: storyCode,
    part_number: part,
    format,
    slide_count: reflowedSlides.length,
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
