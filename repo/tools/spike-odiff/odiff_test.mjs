// Uji odiff-bin: (a) gambar vs dirinya, (b) TheFake vs dry_render,
// (c) perubahan terprogram (geser bubble, petak halus), (d) lantai derau
// kompresi JPEG, plus pengaruh opsi threshold & antialiasing.
import { compare } from 'odiff-bin';

const TF = new URL('../../output/thefake/KAS-001', import.meta.url).pathname;
const HERE = new URL('.', import.meta.url).pathname;

async function run(label, a, b, opts = {}) {
  const diffPath = `${HERE}diff_${label.replace(/[^a-z0-9]+/gi, '_')}.png`;
  try {
    const r = await compare(a, b, diffPath, { diffColor: '#ff00ff', ...opts });
    if (r.match) {
      console.log(`${label}: MATCH (beda 0%)`);
    } else if (r.reason === 'pixel-diff') {
      console.log(`${label}: BEDA diffCount=${r.diffCount} diffPercentage=${r.diffPercentage.toFixed(4)}%`);
    } else {
      console.log(`${label}: TIDAK MATCH, reason=${r.reason}`);
    }
    return r;
  } catch (e) {
    console.log(`${label}: ERROR ${e.message}`);
    return null;
  }
}

// (a) identitas
await run('a_identik', `${TF}/slide_01.png`, `${TF}/slide_01.png`);
// (b) TheFake vs dry, ukuran asli berbeda
await run('b_beda_ukuran', `${TF}/slide_01.png`, new URL('../../output/KAS-001_Part1/tiktok/slide-1.jpg', import.meta.url).pathname);
// (b2) TheFake vs dry setelah dry diskalakan ke ukuran TheFake
await run('b2_thefake_vs_dry', `${TF}/slide_01.png`, `${HERE}dry1_resized.png`);
// (c1) geser wilayah bubble 6px
await run('c1_geser6', `${TF}/slide_02.png`, `${HERE}mod_shift.png`);
// (c2) perubahan lokal halus (petak 200x60, -8% cerah)
await run('c2_lokal_halus', `${TF}/slide_02.png`, `${HERE}mod_local.png`);
// (c2) variasi threshold & antialiasing pada perubahan halus
await run('c2_thr005', `${TF}/slide_02.png`, `${HERE}mod_local.png`, { threshold: 0.05 });
await run('c2_thr030', `${TF}/slide_02.png`, `${HERE}mod_local.png`, { threshold: 0.3 });
await run('c2_aa_off', `${TF}/slide_02.png`, `${HERE}mod_local.png`, { antialiasing: false });
// (d) lantai derau: JPEG disimpan ulang q80, isi identik
await run('d_jpeg_q80', `${HERE}dry2_orig.png`, `${HERE}dry2_resaved.png`);
await run('d_jpeg_q80_aa', `${HERE}dry2_orig.png`, `${HERE}dry2_resaved.png`, { antialiasing: true });
await run('d_jpeg_q80_thr02', `${HERE}dry2_orig.png`, `${HERE}dry2_resaved.png`, { threshold: 0.2 });
