'use strict';

/**
 * thefake_render.js — Penggerak Headless Playwright ke Editor Web TheFake
 * (https://www.thefake.design/app?platform=whatsapp&mode=chat&panel=editor)
 *
 * Mengubah Script JSON + foto bukti menjadi set slide dual-viewport:
 *   - 9_16 : 1080x1920 (chatShareFormat = "short_video", slide inti ig_extension !== true)
 *   - 4_5  : 1080x1350 (chatShareFormat = "post", seluruh slide)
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
const EVIDENCE_JPEG_QUALITY = 62;

const SIZES = [
  { key: '9_16', folder: '9_16', shareFormat: 'short_video', width: 1080, height: 1920 },
  { key: '4_5', folder: '4_5', shareFormat: 'post', width: 1080, height: 1350 },
];

function sanitizeCode(value, fallback) {
  const cleaned = String(value == null ? '' : value).replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function makeNoiseRaw(width, height, alpha) {
  const buf = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const g = 96 + Math.floor(Math.random() * 96);
    const o = i * 4;
    buf[o] = g;
    buf[o + 1] = g;
    buf[o + 2] = g;
    buf[o + 3] = alpha;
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

async function prepareEvidenceDataUris(script, images, allowPlaceholders) {
  const imageMap = images || {};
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
    const resized = await sharp(raw)
      .rotate()
      .resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    const meta = await sharp(resized).metadata();
    const noisePng = await sharp(makeNoiseRaw(meta.width || 720, meta.height || 900, 22), {
      raw: { width: meta.width || 720, height: meta.height || 900, channels: 4 },
    }).png().toBuffer();
    const processed = await sharp(resized)
      .composite([{ input: noisePng, blend: 'over' }])
      .jpeg({ quality: EVIDENCE_JPEG_QUALITY, chromaSubsampling: '4:2:0' })
      .toBuffer();
    dataUris[imageId] = 'data:image/jpeg;base64,' + processed.toString('base64');
  }
  return dataUris;
}

function buildTheFakeSlideState(script, slide, evidenceUris, shareFormat) {
  const meta = (script && script.story_meta) || {};
  const dev = (script && script.device_config) || {};
  const sb = (slide && slide.status_bar) || {};
  const convType = meta.conversation_type || 'established';
  const history = script && script.conversation_history;
  const contactName = String(dev.contact_name || 'Kontak');

  const byId = new Map();
  if (history && Array.isArray(history.messages)) {
    for (const hm of history.messages) if (hm && hm.id) byId.set(hm.id, hm);
  }
  for (const s of (script && script.slides) || []) {
    for (const m of s.messages || []) if (m && m.id) byId.set(m.id, m);
  }

  const rawSeq = [];
  if (Number(slide.slide_number) === 1 && convType !== 'first_contact' && history && Array.isArray(history.messages) && history.messages.length > 0) {
    rawSeq.push({ type: 'date_divider', date_label: history.date_label || 'Kemarin' });
    const tailHist = history.messages.slice(-3);
    for (const hm of tailHist) rawSeq.push(hm);
    rawSeq.push({ type: 'date_divider', date_label: 'Hari ini' });
  }
  for (const m of slide.messages || []) rawSeq.push(m);

  let nextId = 1;
  const tfMessages = [];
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
        text: '',
      });
    } else if (mtype === 'deleted') {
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
  const firstMsgWithTime = tfMessages.find((x) => x.time) || { time: sb.time || '23:05' };

  return {
    os: String(dev.os || 'android').toLowerCase() === 'ios' ? 'ios' : 'android',
    darkMode: String(dev.theme || 'dark').toLowerCase() !== 'light',
    shareFormat,
    header: {
      name: contactName,
      status: String(dev.contact_status || 'online'),
      avatar: '',
      time: String(sb.time || '23:15'),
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
      hasCustomConversationStart: true,
      autoStepTimes: false,
      conversationStart: '2026-12-09T' + String(firstMsgWithTime.time || '23:05'),
      replyTimingPreset: 'instant',
      conversationSpeed: 2,
    },
    messages: tfMessages,
  };
}

async function injectSlideIntoTheFakePage(page, slidePayload) {
  const fiberResult = await page.evaluate((payload) => {
    try {
      localStorage.setItem('thefake:feedback-intro:v1', 'seen');
      localStorage.setItem('thefake:feedback-prompt:v1', JSON.stringify({ responded: true }));
      localStorage.setItem('thefake:first-visit-control-hint:v4', '1');
      localStorage.setItem('thefake:dark-mode-hint:v1', '1');
      localStorage.setItem('thefake:export-nudge:v1', '1');
      localStorage.setItem('thefake:message-tap-hint:v1', '1');
    } catch (_) {}

    const seen = new Set();
    let storeSlice = null;
    let storeApi = null;

    function inspectVal(val) {
      if (!val || (typeof val !== 'object' && typeof val !== 'function')) return;
      if (typeof val.getState === 'function' && typeof val.setState === 'function') {
        try {
          const st = val.getState();
          if (st && typeof st.setMessages === 'function' && typeof st.setHeader === 'function') {
            storeApi = val;
            storeSlice = st;
          }
        } catch (_) {}
      }
      if (typeof val.setMessages === 'function' && typeof val.setHeader === 'function' && typeof val.setSettings === 'function') {
        storeSlice = val;
      }
    }

    function walkHooks(memoState) {
      let cur = memoState;
      let guard = 0;
      while (cur && guard++ < 60) {
        inspectVal(cur.memoizedState);
        if (cur.memoizedState && typeof cur.memoizedState === 'object') {
          inspectVal(cur.memoizedState.value);
          inspectVal(cur.memoizedState.getSnapshot);
          if (Array.isArray(cur.memoizedState)) {
            for (const item of cur.memoizedState) inspectVal(item);
          }
        }
        if (cur.queue) inspectVal(cur.queue.lastRenderedState);
        cur = cur.next;
      }
    }

    const allEls = Array.from(document.querySelectorAll('.preview-render-scope, [data-preview-theme], main, body > div'));
    const queue = [];
    for (const el of allEls) {
      const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactContainer$'));
      if (fk && el[fk]) queue.push(el[fk]);
    }

    let steps = 0;
    while (queue.length > 0 && steps++ < 4000 && !storeSlice) {
      const fib = queue.shift();
      if (!fib || seen.has(fib)) continue;
      seen.add(fib);
      inspectVal(fib.memoizedProps);
      inspectVal(fib.stateNode);
      walkHooks(fib.memoizedState);
      if (fib.return && !seen.has(fib.return)) queue.push(fib.return);
      if (fib.child && !seen.has(fib.child)) queue.push(fib.child);
      if (fib.sibling && !seen.has(fib.sibling)) queue.push(fib.sibling);
    }

    if (storeSlice) {
      if (typeof storeSlice.setPlatformAndMode === 'function') storeSlice.setPlatformAndMode('whatsapp', 'chat');
      if (typeof storeSlice.setOs === 'function') storeSlice.setOs(payload.os);
      if (typeof storeSlice.setShowMockup === 'function') storeSlice.setShowMockup(false);
      if (typeof storeSlice.setChatShareFormat === 'function') storeSlice.setChatShareFormat(payload.shareFormat);
      if (typeof storeSlice.setIsGroupChat === 'function') storeSlice.setIsGroupChat(false, []);
      storeSlice.setHeader(payload.header);
      storeSlice.setSettings((prev) => ({ ...(prev || {}), ...payload.settingsPatch }));
      storeSlice.setMessages(payload.messages);
      if (typeof storeSlice.setVisibleCount === 'function') storeSlice.setVisibleCount(payload.messages.length);
      if (typeof storeSlice.setIsAnimating === 'function') storeSlice.setIsAnimating(false);
      if (typeof storeSlice.setIsTyping === 'function') storeSlice.setIsTyping(false);
      if (storeApi) {
        const nowSt = storeApi.getState();
        return {
          method: 'fiber-zustand',
          msgCount: (nowSt.messages || []).length,
          shareFormat: nowSt.chatShareFormat,
          hasApi: true,
        };
      }
      return { method: 'fiber-slice', msgCount: payload.messages.length, shareFormat: payload.shareFormat };
    }

    const raw = localStorage.getItem('thefake-chat-store') || sessionStorage.getItem('thefake-chat-store');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.state) {
        const st = parsed.state;
        st.platform = 'whatsapp';
        st.mode = 'chat';
        st.os = payload.os;
        st.showMockup = false;
        st.chatShareFormat = payload.shareFormat;
        st.sharedChatEdited = true;
        st.isGroupChat = false;
        st.participants = [];
        st.header = payload.header;
        st.settings = { ...(st.settings || {}), ...payload.settingsPatch };
        st.messages = payload.messages;
        st.visibleCount = payload.messages.length;
        if (st.modeStates && st.modeStates.chat) {
          st.modeStates.chat = {
            ...st.modeStates.chat,
            platform: 'whatsapp',
            os: payload.os,
            isGroupChat: false,
            participants: [],
            header: payload.header,
            settings: st.settings,
            messages: payload.messages,
          };
        }
        const serialized = JSON.stringify(parsed);
        localStorage.setItem('thefake-chat-store', serialized);
        sessionStorage.setItem('thefake-chat-store', serialized);
        return { method: 'storage-reload', msgCount: payload.messages.length };
      }
    }
    return { method: 'failed' };
  }, slidePayload);

  if (fiberResult.method === 'storage-reload') {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('.preview-render-scope', { timeout: 20000 });
    await page.waitForTimeout(1100);
  } else if (fiberResult.method === 'failed') {
    throw new Error('Gagal menemukan store Zustand maupun thefake-chat-store di halaman TheFake');
  } else {
    await page.waitForTimeout(550);
  }
  return fiberResult;
}

async function captureTheFakePngBuffer(page, tempDir, tag, targetRatio, stateLatch) {
  if (stateLatch.tryNativeExport) {
    try {
      const dlPromise = page.waitForEvent('download', { timeout: 8000 });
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
          return { buffer: buf, captureMethod: triggered };
        }
      }
      stateLatch.tryNativeExport = false;
    } catch (_) {
      stateLatch.tryNativeExport = false;
    }
  }

  // Layer 2: Tangkap elemen komposisi Remotion yang rasionya paling mendekati targetRatio
  const targetHandle = await page.evaluateHandle((wantedRatio) => {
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
        const da = Math.abs((ra.height / ra.width) - wantedRatio);
        const db = Math.abs((rb.height / rb.width) - wantedRatio);
        if (Math.abs(da - db) > 0.06) return da - db;
        return (rb.width * rb.height) - (ra.width * ra.height);
      });
      return candidates[0];
    }
    return scope;
  }, targetRatio);
  const el = targetHandle.asElement();
  const buf = el ? await el.screenshot({ type: 'png' }) : await page.locator('.preview-render-scope').screenshot({ type: 'png' });
  return { buffer: buf, captureMethod: 'preview-dom-element' };
}

async function normalizeCapturedSlide(pngBuffer, targetW, targetH, format) {
  const meta = await sharp(pngBuffer).metadata();
  const srcW = meta.width || targetW;
  const srcH = meta.height || targetH;

  const pipeline = sharp(pngBuffer).resize({
    width: targetW,
    height: targetH,
    fit: 'cover',
    position: 'center',
    kernel: sharp.kernel.lanczos3,
  });

  let outBuf;
  if (format === 'jpeg') {
    outBuf = await pipeline.jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer();
    if (outBuf.length <= MIN_FILE_BYTES) {
      const grain = await sharp(makeNoiseRaw(targetW, targetH, 7), {
        raw: { width: targetW, height: targetH, channels: 4 },
      }).png().toBuffer();
      outBuf = await sharp(pngBuffer)
        .resize({ width: targetW, height: targetH, fit: 'cover', kernel: sharp.kernel.lanczos3 })
        .composite([{ input: grain, blend: 'over' }])
        .jpeg({ quality: 97, chromaSubsampling: '4:4:4' })
        .toBuffer();
    }
  } else {
    outBuf = await pipeline.png({ compressionLevel: 2 }).toBuffer();
  }

  return {
    buffer: outBuf,
    sourceWidth: srcW,
    sourceHeight: srcH,
  };
}

async function renderCarouselViaTheFake(script, images, options) {
  const opts = options || {};
  const format = String(opts.format || 'jpeg').toLowerCase() === 'png' ? 'png' : 'jpeg';
  const ext = format === 'jpeg' ? 'jpg' : 'png';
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

  for (const sz of SIZES) {
    await fsp.mkdir(path.join(storyDir, sz.folder), { recursive: true });
  }
  await fsp.writeFile(path.join(storyDir, 'script.json'), JSON.stringify(script, null, 2), 'utf8');

  const evidenceUris = await prepareEvidenceDataUris(script, images, allowPlaceholders);

  const execPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;
  const browser = await chromium.launch({
    executablePath: execPath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  const filesBySize = { '9_16': [], '4_5': [] };
  const telemetry = [];
  const stateLatch = { tryNativeExport: true };

  try {
    const context = await browser.newContext({
      userAgent: USER_AGENT,
      viewport: { width: 1600, height: 1200 },
      deviceScaleFactor: 2,
      acceptDownloads: true,
    });
    const page = await context.newPage();
    await page.goto(THEFAKE_EDITOR_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector('.preview-render-scope', { timeout: 30000 });
    await page.waitForTimeout(2200);

    const allSlides = (script && script.slides) || [];
    for (let i = 0; i < allSlides.length; i++) {
      const slide = allSlides[i];
      const slideNum = Number.isInteger(slide.slide_number) ? slide.slide_number : i + 1;
      if (slideFilter && !slideFilter.has(slideNum)) continue;

      const isIgExt = slide.ig_extension === true;
      for (const sz of SIZES) {
        if (sz.key === '9_16' && isIgExt) continue;
        const t0 = Date.now();
        const tfState = buildTheFakeSlideState(script, slide, evidenceUris, sz.shareFormat);
        const inj = await injectSlideIntoTheFakePage(page, tfState);
        const cap = await captureTheFakePngBuffer(page, tempDir, `${sz.key}_s${slideNum}`, sz.height / sz.width, stateLatch);
        const norm = await normalizeCapturedSlide(cap.buffer, sz.width, sz.height, format);

        const outPath = path.join(storyDir, sz.folder, `slide-${slideNum}.${ext}`);
        await fsp.writeFile(outPath, norm.buffer);
        filesBySize[sz.key].push({
          slide_number: slideNum,
          path: outPath,
          bytes: norm.buffer.length,
          source_dimensions: `${norm.sourceWidth}x${norm.sourceHeight}`,
          inject_method: inj.method,
          capture_method: cap.captureMethod,
          elapsed_ms: Date.now() - t0,
        });
        telemetry.push({
          slide: slideNum,
          ratio: sz.key,
          source_dim: `${norm.sourceWidth}x${norm.sourceHeight}`,
          bytes: norm.buffer.length,
          inject: inj.method,
          capture: cap.captureMethod,
          ms: Date.now() - t0,
        });
      }
    }
  } finally {
    await browser.close().catch(() => {});
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }

  return {
    engine: 'thefake-playwright-web',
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
