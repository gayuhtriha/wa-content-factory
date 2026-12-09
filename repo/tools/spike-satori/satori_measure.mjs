// Uji Satori: ukur tinggi bubble chat WA dari naskah KAS-001.
// Model bubble diskalakan dari metrik dry_render proyek (kanvas 1080):
//   skala k = 330/1080; font 44->13.44; lineHeight 57/44; PAD 20/14;
//   lebar bubble maks 842->257.3. Jam (timestamp) TIDAK dimodelkan di
//   Satori -- aturan +34px bila jam turun baris ditambahkan di analisis
//   Python memakai perhitungan PIL yang sama dengan dry_render.
import satori from 'satori';
import { readFileSync, writeFileSync } from 'node:fs';

const K = 330 / 1080;
const NOTO = '/usr/share/fonts/truetype/noto';
const fonts = [
  { name: 'Noto Sans', data: readFileSync(`${NOTO}/NotoSans-Regular.ttf`), weight: 400, style: 'normal' },
  { name: 'Noto Sans', data: readFileSync(`${NOTO}/NotoSans-Bold.ttf`), weight: 700, style: 'normal' },
  { name: 'Noto Sans', data: readFileSync(`${NOTO}/NotoSans-Italic.ttf`), weight: 400, style: 'italic' },
];

const IN = '#202c33', OUT = '#005c4b';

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
            maxWidth: 842 * K,
            padding: `${14 * K}px ${20 * K}px`,
            backgroundColor: me ? OUT : IN, borderRadius: 6,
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

const script = JSON.parse(readFileSync(new URL('../../samples/KAS-001/script.json', import.meta.url), 'utf8'));
const out = {};
for (const sl of script.slides) {
  for (const msg of sl.messages) {
    if (!['text', 'deleted'].includes(msg.type || 'text')) continue;
    const svg = await satori(bubbleEl(msg), { width: 330, fonts });
    const h330 = svgHeight(svg);
    out[msg.id] = { slide: sl.slide_number, h330, h1080: h330 / K };
  }
}
writeFileSync(new URL('./satori_results.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('terukur', Object.keys(out).length, 'pesan teks');
for (const [id, r] of Object.entries(out)) console.log(id, 'h330=', r.h330.toFixed(2), 'h1080=', r.h1080.toFixed(1));
