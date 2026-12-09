'use strict';

/**
 * template.js — Template HTML/CSS WhatsApp presisi untuk Renderer (Agen 6).
 *
 * Menghasilkan SATU dokumen HTML self-contained per slide pada ukuran
 * viewport yang diminta render.js. Renderer memanggil template ini DUA
 * kali per slide (dual-viewport native, anchor A3/A5/A9): viewport
 * 1080x1920 (set 9_16) dan viewport 1080x1350 (set 4_5) — masing-masing
 * render NATIF pada ukurannya, TANPA pillarbox dan TANPA stretch.
 * CSS memakai lebar/tinggi dari parameter ukuran (bukan angka beku),
 * dan mekanisme fit di render.js (fitHistoryBubbles + autoFitMessages)
 * menjaga gelembung muat tanpa teks terpotong di kedua viewport.
 * Tidak ada aset eksternal: font sistem, ikon SVG inline, wallpaper doodle
 * digambar sebagai pola SVG data-URI, dan foto bukti disuntikkan sebagai
 * data-URI JPEG yang SUDAH diproses Sharp (lihat render.js).
 *
 * Kontrak data mengikuti contracts/script-schema.json (Script JSON):
 *   script.device_config { os, theme, contact_name, contact_status, wallpaper_style }
 *   script.conversation_history { date_label, messages[] } — dirender di
 *                          slide 1 untuk cerita established (B-02)
 *   slide.status_bar     { time, battery_percent, signal_bars, network } (WAJIB, tanpa default)
 *   slide.overlay_text   { position, text } | null
 *   slide.messages[]     { id, sender: 'me'|'them', type, content, timestamp,
 *                          read_status, reply_to, ... }
 *   tipe pesan: text | image | deleted | missed_call | voice_note | date_divider
 *   Field kanonis: durasi VN = duration_seconds (D-01), label divider =
 *   date_label (D-02). Field lama (duration / content pada divider) TIDAK dibaca.
 */

// ---------------------------------------------------------------- utilitas

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function initialsOf(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** Hash string sederhana & deterministik (untuk warna avatar & waveform). */
function hashString(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

const AVATAR_COLORS = ['#00a884', '#25d366', '#128c7e', '#7c5cd6', '#e91e63', '#3f7fbf', '#c2571b', '#5f7a2a'];

function avatarColor(name) {
  return AVATAR_COLORS[hashString(name) % AVATAR_COLORS.length];
}

/** Pola doodle wallpaper WhatsApp sebagai SVG data-URI (bentuk tipis, SANGAT samar). */
function doodlePatternDataUri(strokeColor, strokeOpacity) {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240' viewBox='0 0 240 240'>" +
    "<g fill='none' stroke='" + strokeColor + "' stroke-opacity='" + (strokeOpacity || 0.05) + "' stroke-width='2'>" +
    "<circle cx='40' cy='40' r='14'/>" +
    "<path d='M90 20 l10 18 20 2 -14 14 3 20 -19 -9 -19 9 3 -20 -14 -14 20 -2 z'/>" +
    "<rect x='170' y='30' width='26' height='26' rx='5'/>" +
    "<path d='M20 120 q14 -18 28 0 q14 18 28 0'/>" +
    "<circle cx='130' cy='120' r='8'/>" +
    "<path d='M180 105 l22 22 M202 105 l-22 22'/>" +
    "<path d='M35 185 c10 -14 30 -14 40 0 c-10 12 -30 12 -40 0 z'/>" +
    "<circle cx='120' cy='195' r='13'/>" +
    "<path d='M175 180 h34 M192 163 v34'/>" +
    "<rect x='215' y='205' width='16' height='16' rx='8'/>" +
    '</g></svg>';
  return "url(\"data:image/svg+xml;utf8," + encodeURIComponent(svg) + '")';
}

/** Lapisan grain halus agar screenshot tidak terlihat terlalu "bersih digital". */
function noiseDataUri() {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'>" +
    "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/>" +
    "<feColorMatrix type='saturate' values='0'/></filter>" +
    "<rect width='160' height='160' filter='url(#n)' opacity='0.55'/></svg>";
  return "url(\"data:image/svg+xml;utf8," + encodeURIComponent(svg) + '")';
}

// ------------------------------------------------------------------- ikon

const ICON_PHONE =
  '<svg viewBox="0 0 24 24" width="46" height="46" aria-hidden="true"><path fill="#ea0038" d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24 11.4 11.4 0 0 0 3.57.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .57 3.57 1 1 0 0 1-.25 1.02l-2.2 2.2z"/></svg>';

const ICON_VIDEO =
  '<svg viewBox="0 0 24 24" width="52" height="52" aria-hidden="true"><path fill="currentColor" d="M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z"/></svg>';

const ICON_CALL =
  '<svg viewBox="0 0 24 24" width="46" height="46" aria-hidden="true"><path fill="currentColor" d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24 11.4 11.4 0 0 0 3.57.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .57 3.57 1 1 0 0 1-.25 1.02l-2.2 2.2z"/></svg>';

const TICK_DOUBLE_SVG =
  '<svg viewBox="0 0 26 16" width="36" height="22" aria-hidden="true">' +
  '<path d="M1.5 9.5 L6 14 L15 3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<path d="M10 9.5 L14.5 14 L23.5 3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TICK_SINGLE_SVG =
  '<svg viewBox="0 0 16 16" width="24" height="22" aria-hidden="true">' +
  '<path d="M2 9.5 L6.5 14 L14.5 3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function ticksHtml(readStatus) {
  // Centang SELALU SVG inline (bukan glyph font) — glyph ✓ pernah tampil
  // tidak konsisten antar mesin render (lihat cek keras visual #8).
  if (readStatus === 'read') {
    return '<span class="ticks read" title="Dibaca">' + TICK_DOUBLE_SVG + '</span>';
  }
  if (readStatus === 'delivered') {
    return '<span class="ticks delivered" title="Tersampaikan">' + TICK_DOUBLE_SVG + '</span>';
  }
  if (readStatus === 'sent') {
    return '<span class="ticks delivered" title="Terkirim">' + TICK_SINGLE_SVG + '</span>';
  }
  return '';
}

/** Format durasi voice note "M:SS" dari duration_seconds (kontrak D-01:
 *  satu-satunya sumber durasi adalah field integer duration_seconds). */
function formatDurationSeconds(msg) {
  const secs = Number(msg && msg.duration_seconds);
  if (!Number.isFinite(secs) || secs < 1) {
    throw new Error('voice_note ' + (msg && msg.id ? msg.id : '?') +
      ' tanpa duration_seconds yang sah — kontrak mewajibkannya (D-01)');
  }
  return Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
}

// -------------------------------------------------------------- komponen

function statusBarHtml(statusBar, device) {
  const sb = statusBar || {};
  const time = escapeHtml(sb.time || '23:15');
  const battery = Math.max(0, Math.min(100, Number(sb.battery_percent != null ? sb.battery_percent : 50)));
  const bars = Math.max(0, Math.min(4, Number(sb.signal_bars != null ? sb.signal_bars : 4)));
  const network = escapeHtml(sb.network || '4G');
  const isIos = String((device && device.os) || 'android').toLowerCase() === 'ios';

  let barsHtml = '';
  for (let i = 0; i < 4; i++) {
    barsHtml += '<span class="sbar' + (i < bars ? ' on' : '') + '" style="height:' + (12 + i * 5) + 'px"></span>';
  }

  return (
    '<div class="status-bar">' +
    '<div class="sb-left"><span class="sb-time">' + time + '</span>' + (isIos ? '' : '<span class="sb-net">' + network + '</span>') + '</div>' +
    '<div class="sb-right">' +
    '<span class="sb-signal">' + barsHtml + '</span>' +
    (isIos ? '<span class="sb-net">' + network + '</span>' : '') +
    '<span class="sb-wifi"><svg viewBox="0 0 24 24" width="34" height="34"><path fill="currentColor" d="M12 18.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM12 13c1.9 0 3.6.73 4.9 1.93l-1.9 2.1A4.4 4.4 0 0 0 12 15.9c-1.15 0-2.2.43-3 1.13l-1.9-2.1A6.9 6.9 0 0 1 12 13zm0-5c3.03 0 5.8 1.16 7.87 3.06l-1.92 2.12A8.6 8.6 0 0 0 12 10.4c-2.27 0-4.34 1.03-5.95 2.78l-1.92-2.12A11.4 11.4 0 0 1 12 8z" transform="translate(0 -2)"/></svg></span>' +
    '<span class="sb-batt"><span class="sb-batt-body"><span class="sb-batt-fill" style="width:' + battery + '%"></span></span><span class="sb-batt-cap"></span></span>' +
    '<span class="sb-batt-pct">' + battery + '%</span>' +
    '</div></div>'
  );
}

function headerHtml(device) {
  const name = (device && device.contact_name) || 'Kontak';
  const rawStatus = String((device && device.contact_status) || 'online');
  const statusText = rawStatus === 'online' ? 'online' : rawStatus;
  return (
    '<div class="chat-header">' +
    '<span class="ch-back">&#8249;</span>' +
    '<span class="ch-avatar" style="background:' + avatarColor(name) + '">' + escapeHtml(initialsOf(name)) + '</span>' +
    '<span class="ch-id"><span class="ch-name">' + escapeHtml(name) + '</span>' +
    '<span class="ch-status">' + escapeHtml(statusText) + '</span></span>' +
    '<span class="ch-icons"><span class="ch-icon">' + ICON_VIDEO + '</span><span class="ch-icon">' + ICON_CALL + '</span><span class="ch-more">&#8942;</span></span>' +
    '</div>'
  );
}

function quoteHtml(msg, byId) {
  if (!msg.reply_to) return '';
  const rt = msg.reply_to;
  const target = rt.target_id && byId ? byId.get(rt.target_id) : null;
  const sender = rt.preview_sender || (target ? (target.sender === 'me' ? 'Anda' : '') : '');
  const text = rt.preview_text || (target ? previewOfMessage(target) : '');
  return (
    '<div class="quote"><div class="quote-sender">' + escapeHtml(sender || 'Pesan') + '</div>' +
    '<div class="quote-text">' + escapeHtml(text) + '</div></div>'
  );
}

function previewOfMessage(msg) {
  if (!msg) return '';
  switch (msg.type) {
    case 'image': return 'Foto';
    case 'voice_note': return 'Pesan suara';
    case 'missed_call': return 'Panggilan tak terjawab';
    case 'deleted': return 'Pesan ini telah dihapus';
    default: return String(msg.content || '');
  }
}

function metaHtml(msg) {
  const ticks = msg.sender === 'me' ? ticksHtml(msg.read_status) : '';
  return '<span class="bubble-meta"><span class="bubble-time">' + escapeHtml(msg.timestamp || '') + '</span>' + ticks + '</span>';
}

function waveformHtml(msg) {
  const seed = hashString((msg.id || '') + (msg.content || '') + (msg.duration_seconds || ''));
  let bars = '';
  const count = 30;
  for (let i = 0; i < count; i++) {
    const v = ((seed >> (i % 24)) & 15) / 15; // 0..1 pseudo-acak deterministik
    const h = 12 + Math.round(v * 38) + ((i * 7) % 9);
    bars += '<span class="wf-bar" style="height:' + h + 'px"></span>';
  }
  return '<span class="waveform">' + bars + '</span>';
}

function messageHtml(msg, ctx, extraClass) {
  const byId = ctx.byId;

  if (msg.type === 'date_divider') {
    // Kontrak D-02: satu-satunya sumber label divider adalah date_label.
    if (!msg.date_label) {
      throw new Error('date_divider ' + (msg.id || '?') +
        ' tanpa date_label — kontrak mewajibkannya (D-02)');
    }
    return '<div class="date-divider' + (extraClass ? ' ' + extraClass : '') +
      '"><span class="date-pill">' + escapeHtml(msg.date_label) + '</span></div>';
  }

  const side = msg.sender === 'me' ? 'me' : 'them';
  let inner = quoteHtml(msg, byId);

  switch (msg.type) {
    case 'image': {
      const dataUri = msg.image_id && ctx.evidence ? ctx.evidence[msg.image_id] : null;
      const img = dataUri
        ? '<img class="bubble-img" src="' + dataUri + '" alt="foto bukti"/>'
        : '<div class="bubble-img placeholder"></div>';
      inner += img;
      if (msg.caption) inner += '<div class="bubble-text caption">' + escapeHtml(msg.caption) + '</div>';
      break;
    }
    case 'deleted': {
      inner += '<div class="bubble-text deleted"><span class="deleted-icon">&#8856;</span><em>Pesan ini telah dihapus</em></div>';
      break;
    }
    case 'missed_call': {
      const label = msg.label || (msg.call_type === 'video' ? 'Panggilan video tak terjawab' : 'Panggilan suara tak terjawab');
      inner +=
        '<div class="missed-call"><span class="mc-icon">' + ICON_PHONE + '</span>' +
        '<span class="mc-texts"><span class="mc-label">' + escapeHtml(label) + '</span>' +
        '<span class="mc-sub">Ketuk untuk menelepon kembali</span></span></div>';
      break;
    }
    case 'voice_note': {
      const duration = formatDurationSeconds(msg);
      inner +=
        '<div class="voice-note"><span class="vn-play"><span class="vn-triangle"></span></span>' +
        waveformHtml(msg) +
        '<span class="vn-duration">' + escapeHtml(duration) + '</span></div>';
      break;
    }
    case 'text':
    default: {
      inner += '<div class="bubble-text">' + escapeHtml(msg.content || '') + '</div>';
      break;
    }
  }

  inner += metaHtml(msg);

  return (
    '<div class="row ' + side + (extraClass ? ' ' + extraClass : '') +
    '"><div class="bubble ' + side + ' type-' + escapeHtml(msg.type || 'text') + '">' +
    '<span class="tail ' + side + '"></span>' + inner + '</div></div>'
  );
}

function overlayHtml(overlay) {
  if (!overlay || !overlay.text) return '';
  const pos = String(overlay.position || 'top_banner');
  const cls = pos.indexOf('bottom') >= 0 ? 'overlay bottom' : 'overlay top';
  return '<div class="' + cls + '"><span>' + escapeHtml(overlay.text) + '</span></div>';
}

const ICON_SMILEY =
  '<svg viewBox="0 0 24 24" width="52" height="52" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M8.2 14.2c.9 1.3 2.2 2 3.8 2s2.9-.7 3.8-2" stroke-linecap="round"/></g><circle cx="8.6" cy="9.6" r="1.25" fill="currentColor"/><circle cx="15.4" cy="9.6" r="1.25" fill="currentColor"/></svg>';

const ICON_PAPERCLIP =
  '<svg viewBox="0 0 24 24" width="48" height="48" aria-hidden="true"><path fill="currentColor" d="M21.4 11.1l-8.2 8.2a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.4 8.4a1.85 1.85 0 0 1-2.6-2.6l7.7-7.7 1.3 1.3-7.7 7.7a.55.55 0 0 0 .8.8l8.4-8.4a2.4 2.4 0 1 0-3.4-3.4l-8.5 8.5a4.2 4.2 0 1 0 5.9 5.9l8.2-8.2z"/></svg>';

const ICON_MIC =
  '<svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path fill="#fff" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2z"/></svg>';

function inputBarHtml() {
  // Ikon SELALU SVG inline (bukan glyph font) agar tidak pernah berubah bentuk
  // menjadi karakter lain (mis. mic menjadi not musik) di mesin render lain.
  return (
    '<div class="input-bar">' +
    '<span class="input-pill"><span class="input-emoji">' + ICON_SMILEY + '</span><span class="input-placeholder">Ketik pesan</span>' +
    '<span class="input-attach">' + ICON_PAPERCLIP + '</span></span>' +
    '<span class="input-mic">' + ICON_MIC + '</span>' +
    '</div>'
  );
}

// -------------------------------------------------------------------- CSS

function buildCss(theme, size) {
  const dark = theme !== 'light';
  // Palet WhatsApp Android dark ASLI (referensi screenshot WA modern):
  // latar #0b141a, bubble masuk #202c33, bubble keluar #005c4b,
  // teks #e9edef, sekunder #8696a0, quote block #182229, centang read #53bdeb.
  const v = dark
    ? {
        headerBg: '#1f2c34', headerText: '#e9edef', headerSub: '#8696a0',
        bg: '#0b141a', bubbleIn: '#202c33', bubbleOut: '#005c4b',
        text: '#e9edef', sub: '#8696a0', quoteBg: '#182229',
        quoteBar: '#00a884', dividerBg: '#182229', dividerText: '#8696a0',
        inputBg: '#0b141a', inputPill: '#1f2c34', doodleOpacity: 0.05,
        overlayBg: 'rgba(0,0,0,0.88)', vnPlay: '#8696a0',
      }
    : {
        headerBg: '#008069', headerText: '#ffffff', headerSub: 'rgba(255,255,255,0.85)',
        bg: '#efeae2', bubbleIn: '#ffffff', bubbleOut: '#d9fdd3',
        text: '#111b21', sub: '#667781', quoteBg: 'rgba(0,0,0,0.05)',
        quoteBar: '#00a884', dividerBg: '#ffffff', dividerText: '#54656f',
        inputBg: '#f0f2f5', inputPill: '#ffffff', doodleOpacity: 0.05,
        overlayBg: 'rgba(0,0,0,0.88)', vnPlay: '#667781',
      };

  // Skala tipografi mengikuti lebar 1080px (screenshot HP resolusi penuh).
  return `
* { margin:0; padding:0; box-sizing:border-box; }
html, body { width:${size.width}px; height:${size.height}px; overflow:hidden; }
body {
  font-family: 'Roboto', 'Noto Sans', -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif;
  background:${v.bg}; color:${v.text};
  display:flex; flex-direction:column; position:relative;
}
.noise { position:absolute; inset:0; background-image:${noiseDataUri()}; opacity:0.05; pointer-events:none; z-index:5; }
.status-bar {
  height:78px; flex:0 0 78px; background:${v.headerBg}; color:${v.headerText};
  display:flex; align-items:center; justify-content:space-between; padding:10px 34px 0 44px;
  font-size:32px; z-index:3;
}
.sb-left, .sb-right { display:flex; align-items:center; gap:18px; }
.sb-time { font-weight:600; letter-spacing:.5px; }
.sb-net { font-size:28px; opacity:.9; }
.sb-signal { display:flex; align-items:flex-end; gap:3px; height:30px; }
.sbar { width:7px; background:currentColor; opacity:.28; border-radius:2px; }
.sbar.on { opacity:1; }
.sb-wifi { display:flex; opacity:.95; }
.sb-batt { display:flex; align-items:center; gap:3px; }
.sb-batt-body { width:52px; height:26px; border:3px solid currentColor; border-radius:7px; padding:2px; display:block; }
.sb-batt-fill { display:block; height:100%; background:currentColor; border-radius:3px; }
.sb-batt-cap { width:5px; height:12px; background:currentColor; border-radius:0 3px 3px 0; opacity:.7; }
.sb-batt-pct { font-size:28px; }
.chat-header {
  height:148px; flex:0 0 148px; background:${v.headerBg}; color:${v.headerText};
  display:flex; align-items:center; padding:0 26px; gap:16px; z-index:3;
  box-shadow:0 2px 6px rgba(0,0,0,.25);
}
.ch-back { font-size:64px; line-height:1; font-weight:300; margin-right:-4px; }
.ch-avatar {
  width:92px; height:92px; flex:0 0 92px; border-radius:50%; color:#fff;
  display:flex; align-items:center; justify-content:center; font-size:38px; font-weight:600;
}
.ch-id { display:flex; flex-direction:column; flex:1; min-width:0; }
.ch-name { font-size:43px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ch-status { font-size:31px; color:${v.headerSub}; margin-top:3px; }
.ch-icons { display:flex; align-items:center; gap:30px; color:${v.headerText}; }
.ch-icon { display:flex; }
.ch-more { font-size:52px; line-height:1; }
.chat-area {
  flex:1; position:relative; overflow:hidden;
  background-color:${v.bg}; background-image:${doodlePatternDataUri(dark ? '#ffffff' : '#000000', v.doodleOpacity)};
}
.messages {
  position:absolute; inset:0; padding:26px 26px 18px 26px; overflow:hidden;
  display:flex; flex-direction:column; gap:7px; transform-origin:top center;
}
.row { display:flex; width:100%; }
.row.me { justify-content:flex-end; }
.row.them { justify-content:flex-start; }
.bubble {
  position:relative; max-width:79%; min-width:170px; border-radius:20px;
  padding:14px 18px 10px 18px; font-size:41px; line-height:1.34; color:${v.text};
  box-shadow:0 1px 2px rgba(0,0,0,.28); word-break:break-word;
}
.bubble.them { background:${v.bubbleIn}; border-top-left-radius:4px; }
.bubble.me { background:${v.bubbleOut}; border-top-right-radius:4px; }
.tail { position:absolute; top:0; width:22px; height:26px; }
.tail.them { left:-10px; background:${v.bubbleIn}; clip-path:polygon(100% 0, 0 0, 100% 100%); }
.tail.me { right:-10px; background:${v.bubbleOut}; clip-path:polygon(0 0, 100% 0, 0 100%); }
.bubble-text { white-space:pre-wrap; }
.bubble-text.caption { margin-top:10px; }
.bubble-text.deleted { color:${v.sub}; display:flex; gap:12px; align-items:center; }
.deleted-icon { font-size:38px; }
.bubble-meta { display:flex; justify-content:flex-end; align-items:center; gap:7px; margin-top:5px; }
.bubble-time { font-size:27px; color:${v.sub}; }
.ticks { display:inline-flex; align-items:center; margin-right:2px; }
.ticks svg { display:block; }
.ticks.read { color:#53bdeb; }
.ticks.delivered { color:${v.sub}; }
.quote {
  background:${v.quoteBg}; border-left:7px solid ${v.quoteBar}; border-radius:10px;
  padding:10px 14px; margin-bottom:10px;
}
.quote-sender { font-size:31px; font-weight:700; color:${v.quoteBar}; }
.quote-text { font-size:33px; color:${v.sub}; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.bubble-img { display:block; width:600px; max-width:100%; height:560px; object-fit:cover; border-radius:14px; background:#222; }
.bubble-img.placeholder { background:linear-gradient(135deg,#3a3a3a,#151515); }
.missed-call { display:flex; align-items:center; gap:20px; min-width:430px; }
.mc-icon { display:flex; }
.mc-texts { display:flex; flex-direction:column; }
.mc-label { font-size:39px; font-weight:600; }
.mc-sub { font-size:30px; color:${v.sub}; margin-top:3px; }
.voice-note { display:flex; align-items:center; gap:18px; min-width:470px; padding:4px 2px; }
.vn-play { width:78px; height:78px; flex:0 0 78px; border-radius:50%; background:${v.vnPlay}; display:flex; align-items:center; justify-content:center; }
.vn-triangle { width:0; height:0; border-left:26px solid #fff; border-top:16px solid transparent; border-bottom:16px solid transparent; margin-left:6px; }
.waveform { display:flex; align-items:center; gap:4px; flex:1; }
.wf-bar { width:6px; border-radius:3px; background:${v.sub}; display:block; }
.vn-duration { font-size:30px; color:${v.sub}; }
.date-divider { display:flex; justify-content:center; margin:16px 0 12px 0; }
.date-pill {
  background:${v.dividerBg}; color:${v.dividerText}; font-size:30px; font-weight:500;
  padding:12px 26px; border-radius:14px; box-shadow:0 1px 2px rgba(0,0,0,.25);
}
.overlay {
  position:absolute; left:0; right:0; z-index:4; background:${v.overlayBg};
  padding:30px 44px; text-align:center;
}
.overlay.top { top:0; }
.overlay.bottom { bottom:0; }
.overlay span { color:#ffd60a; font-size:45px; font-weight:800; line-height:1.3; }
.input-bar {
  height:150px; flex:0 0 150px; background:${v.inputBg};
  display:flex; align-items:center; gap:18px; padding:16px 20px; z-index:3;
}
.input-pill {
  flex:1; height:104px; background:${v.inputPill}; border-radius:56px;
  display:flex; align-items:center; gap:16px; padding:0 30px;
}
.input-emoji { display:flex; color:${v.sub}; }
.input-placeholder { flex:1; font-size:40px; color:${v.sub}; }
.input-attach { display:flex; color:${v.sub}; transform:rotate(42deg); }
.input-mic {
  width:104px; height:104px; flex:0 0 104px; border-radius:50%; background:#00a884;
  display:flex; align-items:center; justify-content:center;
}`;
}

// ------------------------------------------------------------- HTML utama

/**
 * Bangun HTML lengkap untuk satu slide pada satu ukuran target.
 *
 * @param {object} script  Script JSON utuh (kontrak brief bagian 4)
 * @param {object} slide   Elemen script.slides[i]
 * @param {object} opts    { width, height, evidence: { image_id: dataUri } }
 * @returns {string} HTML self-contained siap page.setContent()
 */
function buildSlideHtml(script, slide, opts) {
  const options = opts || {};
  // Kanvas mengikuti viewport yang diminta render.js: 1080x1920 (set 9_16)
  // atau 1080x1350 (set 4_5). Keduanya dirender NATIF — tidak ada turunan
  // pillarbox/stretch dari ukuran lain.
  const size = { width: options.width || 1080, height: options.height || 1920 };
  const device = (script && script.device_config) || {};
  const theme = String(device.theme || 'dark').toLowerCase() === 'light' ? 'light' : 'dark';

  // B-03: field wajib status_bar TIDAK boleh diganti default diam-diam —
  // jam/baterai karangan pada screenshot adalah ketidakjujuran data.
  const sb = (slide && slide.status_bar) || {};
  for (const field of ['time', 'battery_percent', 'signal_bars', 'network']) {
    if (sb[field] == null || sb[field] === '') {
      throw new Error('slide ' + (slide && slide.slide_number) +
        ': status_bar.' + field + ' wajib ada (B-03, tanpa default diam-diam)');
    }
  }

  const byId = new Map();
  const allSlides = (script && script.slides) || [];
  for (const s of allSlides) {
    for (const m of s.messages || []) {
      if (m && m.id) byId.set(m.id, m);
    }
  }
  // Indeks juga mencakup pesan riwayat: reply_to boleh menarget mereka.
  const history = (script && script.conversation_history) || null;
  if (history && Array.isArray(history.messages)) {
    for (const m of history.messages) {
      if (m && m.id) byId.set(m.id, m);
    }
  }

  const ctx = { byId, evidence: options.evidence || {} };
  const messages = slide.messages || [];

  let body = '';
  // B-02: slide 1 cerita established menampilkan ekor conversation_history
  // di bagian atas — divider label riwayat, bubble riwayat, lalu divider
  // "Hari ini" — setara tools/dry_render.py, agar chat tidak terlihat
  // seperti percakapan pertama kali (cek keras visual #10). Bubble
  // riwayat diberi kelas hist-msg: render.js menyembunyikan yang terawal
  // satu per satu bila konten meluber (divider ganda selalu dipertahankan).
  const meta = (script && script.story_meta) || {};
  const convType = meta.conversation_type || 'established';
  if (Number(slide.slide_number) === 1 && convType !== 'first_contact' &&
      history && Array.isArray(history.messages) && history.messages.length > 0) {
    body += '<div class="date-divider hist-div"><span class="date-pill">' +
      escapeHtml(history.date_label || 'Kemarin') + '</span></div>';
    for (const m of history.messages) {
      body += messageHtml(m, ctx, 'hist-msg');
    }
    body += '<div class="date-divider hist-div"><span class="date-pill">Hari ini</span></div>';
  }
  for (const msg of messages) {
    body += messageHtml(msg, ctx);
  }

  const overlay = slide.overlay_text ? overlayHtml(slide.overlay_text) : '';

  return (
    '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"/>' +
    '<meta name="viewport" content="width=' + size.width + ', height=' + size.height + '"/>' +
    '<style>' + buildCss(theme, size) + '</style></head><body>' +
    statusBarHtml(slide.status_bar, device) +
    headerHtml(device) +
    '<div class="chat-area"><div class="messages">' + body + '</div>' + overlay + '</div>' +
    inputBarHtml() +
    '<div class="noise"></div>' +
    '</body></html>'
  );
}

module.exports = {
  buildSlideHtml,
  buildCss,
  escapeHtml,
  initialsOf,
  previewOfMessage,
  formatDurationSeconds,
};
