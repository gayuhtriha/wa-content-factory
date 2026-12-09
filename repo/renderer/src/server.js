'use strict';

/**
 * server.js — Renderer Microservice (Agen 6: Renderer & Archivist).
 *
 * Endpoint:
 *   GET  /health           -> status layanan. TANPA X-API-Key yang valid
 *                             hanya mengembalikan { "status": "ok" } —
 *                             tanpa output_dir / konfigurasi internal
 *                             apa pun (pengerasan U-07). Info tambahan
 *                             hanya tampil bila X-API-Key valid.
 *   POST /render-carousel  -> render Script JSON menjadi carousel
 *                             dual-viewport native (9_16 + 4_5)
 *                             WAJIB header: X-API-Key: <RENDERER_API_KEY>
 *
 * Body POST (JSON, maks 50 MB):
 *   {
 *     "script": { ...Script JSON kontrak brief bagian 4... },
 *     "images": { "IMG_KAS001_01": "/path/foto.jpg" | "data:image/jpeg;base64,..." | { "path": "..." } }
 *   }
 *   Bentuk alternatif yang diterima: body langsung berisi Script JSON
 *   (field slides di root), atau field "script_json" menggantikan "script",
 *   dan "evidence_images" / "image_map" menggantikan "images".
 *   Field opsional "dry_run": true mengizinkan placeholder foto bukti
 *   (mode Fase 1 tanpa Gemini); tanpa itu placeholder = RENDER_FAILED (B-13).
 *   Field opsional "format": "png" (bawaan) atau "jpeg" — "jpeg"
 *   menghasilkan berkas slide-N.jpg quality 94 (untuk Instagram Graph
 *   API Fase 3); nilai lain ditolak 400 INVALID_FORMAT.
 *
 * Sukses : 200 { status: "RENDER_OK", story_code, part_number, format, slide_count,
 *                sizes: { "9_16": {...files}, "4_5": {...files} }, files: [...], validation }
 * Gagal  : 401 { error: "UNAUTHORIZED" }              — X-API-Key salah/absen
 *          400 { status: "INVALID_SCRIPT", error }    — payload tidak valid
 *          400 { status: "INVALID_FORMAT", error }    — format selain png/jpeg
 *          500 { status: "RENDER_FAILED", error, details } — circuit breaker / render gagal
 */

const crypto = require('crypto');
const path = require('path');
const express = require('express');
const { renderCarousel, SIZES, MIN_FILE_BYTES } = require('./render');

const PORT = Number(process.env.PORT || 8080);
const OUTPUT_ROOT = process.env.OUTPUT_DIR || path.join(__dirname, '..', 'output');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '50mb' }));

// --------------------------------------------------------------- middleware

/** True hanya bila header X-API-Key cocok dengan RENDERER_API_KEY.
 *  Fail-closed: bila kunci server belum disetel, TIDAK ada kunci yang valid. */
function hasValidApiKey(req) {
  const expected = process.env.RENDERER_API_KEY || '';
  if (!expected) return false;
  const provided = String(req.get('X-API-Key') || '');
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function apiKeyAuth(req, res, next) {
  const expected = process.env.RENDERER_API_KEY || '';
  if (!expected) {
    return res.status(500).json({
      status: 'SERVER_MISCONFIGURED',
      error: 'RENDERER_API_KEY belum diatur di environment server',
    });
  }
  if (!hasValidApiKey(req)) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Header X-API-Key salah atau tidak ada' });
  }
  return next();
}

// ------------------------------------------------------------------- rute

app.get('/health', (req, res) => {
  // U-07: tanpa kunci valid, /health HANYA membocorkan status hidup —
  // tanpa output_dir, port, daftar ukuran, atau konfigurasi internal.
  if (!hasValidApiKey(req)) {
    return res.json({ status: 'ok' });
  }
  return res.json({
    status: 'ok',
    service: 'wa-content-factory-renderer',
    version: '1.0.0',
    time: new Date().toISOString(),
    port: PORT,
    output_dir: OUTPUT_ROOT,
    api_key_configured: Boolean(process.env.RENDERER_API_KEY),
    sizes: SIZES.map((s) => ({ key: s.key, width: s.width, height: s.height, folder: s.folder })),
    min_file_bytes: MIN_FILE_BYTES,
  });
});

app.post('/render-carousel', apiKeyAuth, async (req, res) => {
  const startedAt = Date.now();
  const payload = req.body || {};

  const script = payload.script || payload.script_json || (Array.isArray(payload.slides) ? payload : null);
  const images = payload.images || payload.evidence_images || payload.image_map || payload.evidence || {};

  if (!script || !Array.isArray(script.slides) || script.slides.length === 0) {
    return res.status(400).json({
      status: 'INVALID_SCRIPT',
      error: 'Body harus berisi Script JSON dengan field "slides" (array, minimal 1 slide)',
    });
  }

  // Format keluaran opsional: bawaan "png"; hanya "png"/"jpeg" yang sah.
  const format = payload.format == null || payload.format === ''
    ? 'png'
    : String(payload.format).toLowerCase();
  if (format !== 'png' && format !== 'jpeg') {
    return res.status(400).json({
      status: 'INVALID_FORMAT',
      error: 'Format tidak didukung: "' + String(payload.format) + '" — format harus "png" atau "jpeg"',
    });
  }

  try {
    const result = await renderCarousel(script, images, {
      outputRoot: OUTPUT_ROOT,
      format,
      // Mode dry-run Fase 1 (tanpa foto bukti asli) harus dinyatakan
      // eksplisit; tanpa flag ini placeholder = RENDER_FAILED (B-13).
      allowPlaceholders: payload.dry_run === true,
    });
    return res.json({
      status: 'RENDER_OK',
      duration_ms: Date.now() - startedAt,
      ...result,
    });
  } catch (err) {
    return res.status(500).json({
      status: 'RENDER_FAILED',
      error: err && err.message ? err.message : 'Render gagal',
      details: (err && err.details) || null,
      duration_ms: Date.now() - startedAt,
    });
  }
});

// 404 + error handler JSON
app.use((req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', path: req.path });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ status: 'PAYLOAD_TOO_LARGE', error: 'Body JSON melebihi 50 MB' });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ status: 'INVALID_JSON', error: 'Body bukan JSON yang valid' });
  }
  return res.status(500).json({ status: 'INTERNAL_ERROR', error: err && err.message ? err.message : 'Error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log('[renderer] WA Content Factory renderer listening on :' + PORT + ' output=' + OUTPUT_ROOT);
    if (!process.env.RENDERER_API_KEY) {
      // eslint-disable-next-line no-console
      console.warn('[renderer] PERINGATAN: RENDERER_API_KEY belum diatur — POST /render-carousel akan menolak semua request');
    }
  });
}

module.exports = app;
