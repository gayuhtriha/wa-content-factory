'use strict';

/**
 * cli_render.js — Pembungkus CLI di atas ./render.js (internal) & ./thefake_render.js (TheFake Web)
 * agar DAG Runner Python maupun GitHub Actions dapat merender dual-viewport
 * (1080x1920 & 1080x1350) menggunakan mesin internal atau otomasi web TheFake.
 *
 * Pemakaian:
 *   node src/cli_render.js --script ../samples/KAS-001/script.json \
 *       [--engine internal|thefake] [--slides 1,4,6,8] \
 *       [--images /tmp/images.json] [--output ./output] [--format jpeg] [--dry-run]
 */

const fs = require('fs');
const path = require('path');
const { renderCarousel } = require('./render');
const { renderCarouselViaTheFake } = require('./thefake_render');

function parseArgs(argv) {
  const out = {
    scriptPath: null,
    imagesPath: null,
    outputRoot: path.join(__dirname, '..', 'output'),
    format: 'jpeg',
    engine: (process.env.RENDERER_ENGINE || 'internal').toLowerCase(),
    slides: null,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--script' && argv[i + 1]) { out.scriptPath = argv[++i]; }
    else if (a === '--images' && argv[i + 1]) { out.imagesPath = argv[++i]; }
    else if (a === '--output' && argv[i + 1]) { out.outputRoot = argv[++i]; }
    else if (a === '--format' && argv[i + 1]) { out.format = String(argv[++i]).toLowerCase(); }
    else if (a === '--engine' && argv[i + 1]) { out.engine = String(argv[++i]).toLowerCase(); }
    else if (a === '--slides' && argv[i + 1]) {
      out.slides = String(argv[++i]).split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0);
    }
    else if (a === '--dry-run') { out.dryRun = true; }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.scriptPath) {
    process.stderr.write('Argumen --script wajib diisi\n');
    process.exit(2);
  }
  const script = JSON.parse(fs.readFileSync(args.scriptPath, 'utf8'));
  const images = args.imagesPath && fs.existsSync(args.imagesPath)
    ? JSON.parse(fs.readFileSync(args.imagesPath, 'utf8'))
    : {};

  let result;
  if (args.engine === 'thefake') {
    result = await renderCarouselViaTheFake(script, images, {
      outputRoot: args.outputRoot,
      format: args.format,
      allowPlaceholders: args.dryRun,
      slideNumbers: args.slides,
    });
  } else {
    result = await renderCarousel(script, images, {
      outputRoot: args.outputRoot,
      format: args.format,
      allowPlaceholders: args.dryRun,
    });
  }
  process.stdout.write(JSON.stringify({ status: 'RENDER_OK', ...result }) + '\n');
}

main().catch((err) => {
  process.stderr.write(
    JSON.stringify({
      status: 'RENDER_FAILED',
      error: err && err.message ? err.message : String(err),
      details: (err && err.details) || null,
    }) + '\n'
  );
  process.exit(1);
});
