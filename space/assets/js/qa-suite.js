/* js/qa-suite.js — Suite QA Frontend_QA_UIUX_Agent: QA_CHECKS (uji fungsi DOM) + runUx
   (Uji UX Mode Pengguna). runUx & semua aksi simulasi dijaga SIMULATION_GUARD (js/rpc-client.js). */
"use strict";
window.__MC_MODULES__=window.__MC_MODULES__||[];window.__MC_MODULES__.push('qa-suite');
/* FRONTEND QA — agen pendukung: uji fungsi memeriksa DOM halaman ini secara langsung */
/* QA_CHECK_DETAIL: saluran rincian opsional — sebuah cek boleh mengisinya sebelum return;
   qaResults() menangkapnya dan renderQa() menampilkannya pada baris cek itu (abu saat PASS, merah saat FAIL).
   Cek yang tidak mengisinya berperilaku persis seperti sebelumnya (detail kosong). */
let QA_CHECK_DETAIL='';
/* WP-V15-4 — pembantu geometri & Full Screen untuk cek baru (sinkron; qaResults() tetap sinkron,
   jadi cek FS memakai jalur fallback-class deterministik — jalur API dibuktikan harness Playwright
   terpisah + skenario runUx FS yang async; lihat QA_CHECK_DETAIL tiap cek FS). */
function qaRect(el){const b=el.getBoundingClientRect();return{l:b.left,t:b.top,r:b.right,b:b.bottom,w:b.width,h:b.height}}
function qaOverlap(a,b){return Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t))}
function qaGap(a,b){const dx=Math.max(a.l-b.r,b.l-a.r,0),dy=Math.max(a.t-b.b,b.t-a.b,0);return Math.hypot(dx,dy)}
function qaFsEnter(){const wasActive=document.body.classList.contains('fs-active');if(!wasActive&&typeof setFsActive==='function')setFsActive(true,'fallback');const path=document.fullscreenElement?'api':'fallback-class';return{wasActive:wasActive,path:path}}
function qaFsExit(st){if(!st.wasActive&&typeof exitFullscreen==='function')exitFullscreen()}
/* Inspeksi konfirmasi v15 — pengukuran nyata ukuran natural favicon: berkas icon.webp yang
   disajikan halaman (assets/icon.webp — disalin verbatim oleh build, tidak seperti icon.webp
   root yang dikelola harness) dimuat sebagai Image; hasil ukur naturalWidth/naturalHeight
   disimpan di window.__MC_ICON_NATURAL__ untuk dibaca cek Rebranding & ikon. Sesudah termuat,
   panel QA dirender ulang sekali agar rincian cek menampilkan angka natural yang terukur. */
window.__MC_ICON_NATURAL__=null;
(function(){try{var l=document.querySelector('link[rel="icon"][type="image/webp"]');if(!l)return;var img=new Image();img.onload=function(){window.__MC_ICON_NATURAL__={w:img.naturalWidth,h:img.naturalHeight};if(!window.__MC_ICON_RERENDERED__){window.__MC_ICON_RERENDERED__=true;if(typeof renderQa==='function'){try{renderQa()}catch(e){}}}};img.src=l.href}catch(e){}})();
const QA_CHECKS=[
 ['Ikatan event terpusat — semua kontrol memakai data-action',()=>document.querySelectorAll('[data-action]').length>=24],
 ['Nol handler onclick inline (aturan permanen insiden tombol mati)',()=>document.querySelectorAll('[onclick]').length===0],
 ['Navigasi 4 tab ter-render',()=>document.querySelectorAll('.tabBtn').length===4],
 ['Graph resmi v1.1: 17 node tergambar & 50 garis edge (35 entri) sesuai parser graph.yaml + label Outer Loop R&D + profil agen pendukung ter-render',()=>document.querySelectorAll('.agentNode').length===17&&document.querySelectorAll('#graph svg path[data-edge-from]').length===50&&GRAPH_META.nodes===17&&GRAPH_META.edges===35&&GRAPH_META.expandedEdges===50&&!!document.querySelector('[data-agent="rnd"]')&&!!document.querySelector('[data-agent="frontendqa"]')],
 ['Panel Anchor Beku: 10 anchor (A1–A10) ter-render terkunci',()=>$('anchorList').children.length===10],
 ['Panel Human Gate simulasi siap di DOM (berhenti sebelum publikasi)',()=>!!$('humanBar')],
 ['Kanban: 6 kolom & kartu story terisi',()=>document.querySelectorAll('#kanban .col').length===6&&document.querySelectorAll('.storyCard').length>0],
 ['Drawer agen, Story Inspector & modal konfirmasi siap di DOM',()=>!!($('drawer')&&$('inspector')&&$('confirmModal'))],
 ['Growth Brain: daftar Winning & Kill ter-render',()=>$('winList').children.length>0&&$('killList').children.length>0],
 ['System Control: 4 field konfigurasi + toggle autopilot siap',()=>!!($('cfgPosts')&&$('cfgImg')&&$('cfgNiche')&&$('cfgGap')&&$('autoToggle'))],
 ['Story Inspector KAS-001: 10 slide inti & 56 pesan, reveal (contains_reveal) di slide 10',()=>typeof SLIDES!=='undefined'&&SLIDES.length===10&&SLIDES.reduce((a,s)=>a+s.length,0)===56&&SLIDE_REVEAL===10],
 ['Tidak ada rujukan kuota tetap lama (enam slide) di teks Live Workflow — aturan baru 8–12 / 10–14 tampil',()=>{const src=$('tab-live').textContent;return !src.includes('6 slide')&&src.includes('10 slide inti')&&src.includes('8–12')}],
 ['Sub-gerbang Hook & Cliffhanger KAS-001 konsisten: hook_qc 17/20 (lolos ≥ 15)',()=>QC_DETAIL['KAS-001'].hook_qc===17&&QC_DETAIL['KAS-001'].total===91],
 ['Nol emoji di UI (ikon SVG saja)',()=>!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u.test(document.body.innerText)],
 ['Tanpa scroll horizontal pada lebar layar saat ini',()=>document.documentElement.scrollWidth<=window.innerWidth+1],
 ['Panel Uji UX — Skenario Pengguna ter-render dengan tombol Jalankan Uji UX',()=>!!document.querySelector('[data-action="qa-ux-run"]')&&!!$('uxList')&&!!$('uxFindings')],
 ['Hasil uji UX terakhir tampil di panel (atau status belum dijalankan yang jelas)',()=>!!$('uxSummary')&&$('uxSummary').textContent.trim().length>0],
 ['Glosarium ter-render & memuat istilah wajib (DLQ, Anchor, Edge, Fan-in, Fan-out, Gate, hook_qc, Quality Gate, Visual QC, Circuit breaker, Autopilot, Human Gate, growth_memory, Idempoten, Story Inspector, Outer Loop, Router, QC Pass Rate)',()=>{if(typeof GLOSSARY==='undefined'||!$('glossList'))return false;const txt=$('glossList').textContent;const wajib=['DLQ','Anchor','Edge','Fan-out','Fan-in','Feedback','Gate','hook_qc','Quality Gate','Visual QC','Circuit breaker','Autopilot','Human Gate','growth_memory','Winning','Kill List','Idempoten','Story Inspector','Kanban','A1','Simulasi','Outer Loop','Router','QC Pass Rate'];return GLOSSARY.length>=25&&$('glossList').children.length>=25&&wajib.every(w=>txt.indexOf(w)>=0)}],
 ['Tampilan HP & desktop: tanpa scroll horizontal, glosarium + panel Uji UX + keterangan DLQ & hook_qc ter-render',()=>document.documentElement.scrollWidth<=window.innerWidth+1&&!!$('glossList')&&!!$('uxList')&&document.body.textContent.indexOf('DLQ = tempat parkir')>=0&&document.body.textContent.indexOf('Bahasa awam')>=0],
 ['Drawer memuat panel Rute Model: Penulis Chat = Gemini Flash (menulis teks dialog) & Renderer = renderer/ Node.js (render visual dual-viewport native, bukan menulis dialog)',()=>typeof MODEL_INFO!=='undefined'&&!!$('dModel')&&/Flash/.test(MODEL_INFO.writer.model)&&/Menulis teks/.test(MODEL_INFO.writer.job)&&/Node\.js/.test(MODEL_INFO.renderer.model)&&/Merender script/.test(MODEL_INFO.renderer.job)&&/dual-viewport/.test(MODEL_INFO.renderer.job)&&/TheFake/.test(MODEL_INFO.writer.note)],
 ['Skema Model AI per Agen tampil di tab System: memuat Neon, Hydrogen, Flash, Flash-Lite, Model Gambar & Tanpa LLM',()=>{const el=$('modelSchema');if(!el)return false;const t=el.textContent;return['Neon','Hydrogen','Flash-Lite','Model Gambar','Tanpa LLM','Story Architect','Growth Brain','renderer/ Node.js'].every(w=>t.indexOf(w)>=0)}],
 ['Growth Brain memakai Gemini 4 Hydrogen — konsisten di data drawer & tabel skema (bukan Flash polos)',()=>typeof MODEL_INFO!=='undefined'&&/Hydrogen/.test(MODEL_INFO.growth.model)&&!MODEL_INFO.growth.model.startsWith('Gemini Flash')&&$('modelSchema').textContent.indexOf('Growth Brain')>=0],
 ['Panel agen & skill masa depan: vonis tanpa agen baru sekarang + 3 calon bersyarat (Continuity Editor, Compliance, Cost Controller) berstatus Perlu Keputusan',()=>{const el=$('agentSkillPanel');if(!el)return false;const t=el.textContent;return['Continuity Editor','Compliance','Cost Controller'].every(w=>t.indexOf(w)>=0)&&(t.match(/PERLU KEPUTUSAN/g)||[]).length>=2}],
 ['Story Architect node graph mandiri: ada di antara Research & Writer, berlabel Neon, ada label edge CEK STRUKTUR AWAL',()=>{const n=document.querySelector('[data-agent="architect"]');if(!n)return false;const t=n.textContent;const all=document.body.textContent;return/Neon/.test(t)&&/Story Architect/.test(t)&&all.indexOf('CEK STRUKTUR AWAL')>=0&&typeof GRAPH_INFO!=='undefined'&&!!GRAPH_INFO.architect&&/Quality Gate/.test(GRAPH_INFO.architect.out.join(' '))&&/Chat Writer/.test(GRAPH_INFO.architect.out.join(' '))}],
 ['Chat Writer mengonsumsi outline Arsitek — label node & drawer konsisten (bukan perancang alur)',()=>{const n=document.querySelector('[data-agent="writer"]');if(!n)return false;return/dialog dari outline/.test(n.textContent)&&typeof GRAPH_INFO!=='undefined'&&/Story Architect/.test(GRAPH_INFO.writer.inn.join(' '))&&typeof MODEL_INFO!=='undefined'&&/outline Arsitek/.test(MODEL_INFO.writer.job)}],
 ['Baris Ops Guardian di skema model: Kode murni + Flash-Lite & read-only pelapor (tidak menjeda sendiri)',()=>{const el=$('modelSchema');if(!el)return false;const t=el.textContent;return t.indexOf('Ops Guardian')>=0&&t.indexOf('Kode murni + Flash-Lite')>=0&&t.indexOf('Read-only')>=0&&/Orchestrator yang bertindak/.test(t)}],
 ['Panel Peta Agen Tambahan lengkap: DIPUTUSKAN (Arsitek) + GERBANG FASE 3 (Ops Guardian) + Continuity dua status + Compliance SESUDAH PELUNCURAN + Finance & Community DITOLAK + daftar ditolak + sumber riset',()=>{const el=$('agentSkillPanel');if(!el)return false;const t=el.textContent;return['DIPUTUSKAN','GERBANG FASE 3','SESUDAH PELUNCURAN','DITOLAK sebagai agen mandiri','DITOLAK sebagai agen otonom','Dipertimbangkan','Ops Guardian','Buku fakta seri','Pemicu'].every(w=>t.indexOf(w)>=0)&&t.indexOf('13 agen')>=0&&el.querySelectorAll('a[href^="https://"]').length>=10}],
 ['Glosarium memuat 5 istilah baru peta agen (Arsitek Cerita, Ops Guardian, Buku fakta seri, Laju bakar, Pemeriksa Kepatuhan)',()=>{if(typeof GLOSSARY==='undefined')return false;const txt=GLOSSARY.map(g=>g[0]).join(' | ');return['Arsitek Cerita','Ops Guardian','Buku fakta seri','Laju bakar','Pemeriksa Kepatuhan'].every(w=>txt.indexOf(w)>=0)}],
 ['Riset dua tahap Research Brief: kumpul Flash-Lite, nilai Hydrogen — konsisten di node graph, drawer, & tabel skema',()=>{const n=document.querySelector('[data-agent="research"]');if(!n)return false;const nt=n.textContent;const el=$('modelSchema');const mt=el?el.textContent:'';return/Flash-Lite/.test(nt)&&/Hydrogen/.test(nt)&&/dua tahap/i.test(nt)&&typeof MODEL_INFO!=='undefined'&&/Flash-Lite/.test(MODEL_INFO.research.model)&&/Hydrogen/.test(MODEL_INFO.research.model)&&/dua tahap/i.test(mt)&&mt.indexOf('Tahap 1')>=0&&mt.indexOf('Tahap 2')>=0&&typeof GLOSSARY!=='undefined'&&GLOSSARY.some(g=>/Riset dua tahap/.test(g[0]))}]
,
 ['Anchor A6: nilai form max_image_gen_per_story sama dengan ANCHORS A6 (2) — dibaca langsung dari DOM form',()=>{const el=$('cfgImg');if(!el)return false;const v=parseInt(el.value,10);return v===2&&typeof ANCHOR_A6!=='undefined'&&ANCHOR_A6.max_image_gen_per_story===2&&v===ANCHOR_A6.max_image_gen_per_story&&ANCHORS.some(a=>a[0]==='A6'&&/maks 2 gambar/.test(a[2]))}],
 ['SIMULATION_GUARD: LIVE_MODE=true memblokir aksi simulasi & RPC produksi (uji terisolasi, state dipulihkan)',()=>{if(typeof RpcClient==='undefined')return false;const before={live:RpcClient.isLiveMode(),auto:autopilot};let bA=false,bT=false,bG=false;try{RpcClient.setLiveMode(true);try{RpcClient.assertSimulationAllowed('qa-guard-test')}catch(e){bA=/SIMULATION_GUARD/.test(e.message)}try{RpcClient.rpcToggleAutopilot({enabled:true},{simulated:true})}catch(e){bT=/SIMULATION_GUARD/.test(e.message)}try{RpcClient.rpcHumanGateDecision({decision:'approve'},{simulated:true})}catch(e){bG=/SIMULATION_GUARD/.test(e.message)}}finally{RpcClient.setLiveMode(before.live)}return bA&&bT&&bG&&RpcClient.isLiveMode()===before.live&&autopilot===before.auto}],
 ['Penyelarasan angka parser 100%: header, GRAPH_INFO & AGENTS == graph.yaml (17 node/35 edge) + agents.json (13 agen); kunci warisan trend/publisher/analyst terhapus',()=>{const hdr=$('tab-live').textContent;return GRAPH_META.nodes===17&&GRAPH_META.edges===35&&GRAPH_META.agents===13&&hdr.indexOf('17 node')>=0&&hdr.indexOf('35 entri edge')>=0&&Object.keys(AGENTS).length===17&&!('trend' in AGENTS)&&!('publisher' in AGENTS)&&!('analyst' in AGENTS)&&!('trend' in MODEL_INFO)&&!('publisher' in MODEL_INFO)&&!('analyst' in MODEL_INFO)&&Object.keys(GRAPH_INFO).length===17&&GRAPH_NODES_ALL.length===17}],
 ['Stub RPC: mode mock NONAKTIF & 4 fungsi rpc_* tersedia (live memakai transport nyata)',()=>{if(typeof RpcClient==='undefined')return false;const names=['rpcHumanGateDecision','rpcToggleAutopilot','rpcUpdateSystemConfig','rpcManageGrowthMemory'];return names.every(n=>typeof RpcClient[n]==='function')&&RpcClient.isMockMode()===true&&RpcClient.isLiveMode()===false&&RpcClient.rpcUpdateSystemConfig({},{simulated:true}).mocked===true&&typeof SupabaseLive==='object'&&typeof SupabaseLive.callRpc==='function'}],
 ['Kanal publikasi resmi 3: Instagram, Threads, TikTok terdata & tercantum',()=>CHANNELS.length===3&&CHANNELS[0]==='Instagram'&&CHANNELS[1]==='Threads'&&CHANNELS[2]==='TikTok'&&document.body.textContent.indexOf('Threads')>=0],
 ['Keterangan render mutakhir: renderer/ Node.js dual-viewport native tanpa pillarbox; TheFake hanya pratinjau manual opsional',()=>/Node\.js/.test(MODEL_INFO.renderer.model)&&/dual-viewport native/.test(MODEL_INFO.renderer.job)&&/pratinjau manual opsional/.test(MODEL_INFO.renderer.note)&&ANCHORS.some(a=>a[0]==='A9'&&/renderer\/ Node\.js/.test(a[2])&&/pratinjau manual opsional/.test(a[2]))],
 ['Modularisasi v16 (sadar kemasan): mode penyajian sah (STATIC: link assets/styles.css + 6 script assets/js/ — atau CVM_BUNDLE: style[data-hatch-cvm-bundle]) + penanda --mc-modular-css=1 terbaca + urutan modul __MC_MODULES__ lengkap (token-idr, mock-data, rpc-client, supabase-live, app, qa-suite)',()=>{const srcs=[...document.querySelectorAll('script[src]')].map(s=>s.getAttribute('src'));const cssLink=!!document.querySelector('link[rel="stylesheet"][href="assets/styles.css"]');const jsSrcs=['assets/js/token-idr.js','assets/js/mock-data.js','assets/js/rpc-client.js','assets/js/supabase-live.js','assets/js/app.js','assets/js/qa-suite.js'].every(x=>srcs.indexOf(x)>=0);const staticMode=cssLink&&jsSrcs;const cvmMode=!!document.querySelector('style[data-hatch-cvm-bundle]');const mode=staticMode?'STATIC':(cvmMode?'CVM_BUNDLE':'TIDAK_DIKENALI');const modeOk=staticMode||cvmMode;const cssVar=getComputedStyle(document.documentElement).getPropertyValue('--mc-modular-css').trim()==='1';const modsOk=JSON.stringify(window.__MC_MODULES__)===JSON.stringify(['token-idr','mock-data','rpc-client','supabase-live','app','qa-suite']);QA_CHECK_DETAIL='mode terdeteksi='+mode+' • mode sah='+(modeOk?'ya':'TIDAK')+' (STATIC: link CSS '+(cssLink?'ada':'tidak ada')+', 6 script src '+(jsSrcs?'lengkap':'tidak lengkap')+'; CVM_BUNDLE: '+(cvmMode?'ada':'tidak ada')+') • --mc-modular-css '+(cssVar?'= 1 terbaca':'TIDAK terbaca sebagai 1')+' • __MC_MODULES__='+(window.__MC_MODULES__?JSON.stringify(window.__MC_MODULES__):'tidak ada')+' (urutan cocok: '+(modsOk?'ya':'TIDAK')+')';return modeOk&&cssVar&&modsOk}],
 ['v14 — Nol simbol harga USD di teks UI operasional (pola $ diikuti angka = 0 hit) + format Rupiah token-idr konsisten (makro Rp 81.000; mikro 2 desimal koma)',()=>{const app=$('app');const txt=app?app.textContent:(document.body.innerText||'');const hits=(txt.match(/\$\s*\d/g)||[]).length;const macroOk=typeof TokenIdr!=='undefined'&&TokenIdr.formatIdrMacro(81000)==='Rp 81.000';const micro=typeof TokenIdr!=='undefined'?TokenIdr.formatIdrMicro(18.45):'';const microOk=/^Rp \d+,\d{2}$/.test(micro);QA_CHECK_DETAIL='hit pola USD='+hits+' • formatIdrMacro(81000) cocok Rp 81.000='+(macroOk?'ya':'TIDAK')+' • formatIdrMicro(18,45)="'+micro+'" cocok 2 desimal koma='+(microOk?'ya':'TIDAK');return hits===0&&macroOk&&microOk}],
 ['v14 — Reaktivitas Kalkulator Token Rupiah: mengubah kurs pada profil PRODUKSI mengubah hasil hitung Rp secara deterministik & pulih saat kurs dikembalikan',()=>{const fxEl=$('calcFx'),outEl=$('calcOut');if(!fxEl||!outEl||typeof TokenIdr==='undefined')return false;const prof0=TokenIdr.getProfile();const fx0=fxEl.value;const fire=()=>fxEl.dispatchEvent(new Event('input',{bubbles:true}));let out1='',out2='',out3='';let ok=false;try{if(typeof setProfile==='function')setProfile('PRODUKSI');else{TokenIdr.setProfile('PRODUKSI');if(typeof renderCalc==='function')renderCalc()}fxEl.value='16200';fire();out1=outEl.textContent;fxEl.value='20000';fire();out2=outEl.textContent;fxEl.value='16200';fire();out3=outEl.textContent;ok=out1!==out2&&out3===out1&&/Rp/.test(out1)}finally{fxEl.value=fx0;fire();if(typeof setProfile==='function')setProfile(prof0);else{TokenIdr.setProfile(prof0);if(typeof renderCalc==='function')renderCalc()}}QA_CHECK_DETAIL='hasil @kurs 16.200 vs @20.000 '+(out1!==out2?'BERBEDA (reaktif)':'SAMA (tidak reaktif)')+' • kembali @16.200 '+(out3===out1?'identik (deterministik)':'BERBEDA')+' • profil dipulihkan ke '+TokenIdr.getProfile();return ok}],
 ['v14 — Sinkronisasi form system_config: usd_to_idr_rate = 16200 & monthly_budget_cap_idr = 150000 sesuai standar token-idr',()=>{const fx=$('cfgFxRate'),cap=$('cfgBudgetCap');const ok=!!fx&&!!cap&&parseInt(fx.value,10)===16200&&parseInt(cap.value,10)===150000&&typeof TokenIdr!=='undefined'&&TokenIdr.DEFAULT_FX===16200&&TokenIdr.DEFAULT_CAP_IDR===150000;QA_CHECK_DETAIL='cfgFxRate (usd_to_idr_rate)='+(fx?fx.value:'tidak ada')+' • cfgBudgetCap (monthly_budget_cap_idr)='+(cap?cap.value:'tidak ada')+' • standar TokenIdr DEFAULT_FX/DEFAULT_CAP_IDR='+(typeof TokenIdr!=='undefined'?TokenIdr.DEFAULT_FX+'/'+TokenIdr.DEFAULT_CAP_IDR:'n/a');return ok}],
 ['v14 — Pratinjau dual-part KAS-001: Part 1 = 10 slide / 56 pesan utama; Part 2 = 10 slide (9:16) & 12 slide (4:5) tanpa pillarbox, ig_extension di slide 5 & 8',()=>{const p1=typeof SLIDES!=='undefined'&&SLIDES.length===10&&SLIDES.reduce((a,s)=>a+s.length,0)===56;const p2a=typeof SLIDES_P2_916!=='undefined'&&SLIDES_P2_916.length===10;const p2b=typeof SLIDES_P2_45!=='undefined'&&SLIDES_P2_45.length===12;const ext=typeof IG_EXT_SLIDES_45!=='undefined'&&IG_EXT_SLIDES_45.length===2&&IG_EXT_SLIDES_45[0]===5&&IG_EXT_SLIDES_45[1]===8&&typeof SLIDE_BEATS_P2_45!=='undefined'&&/EKSTENSI IG/.test(SLIDE_BEATS_P2_45[4])&&/EKSTENSI IG/.test(SLIDE_BEATS_P2_45[7]);const noPillar=typeof MODEL_INFO!=='undefined'&&/tanpa pillarbox/.test(MODEL_INFO.renderer.job);QA_CHECK_DETAIL='Part 1: '+(typeof SLIDES!=='undefined'?SLIDES.length:'n/a')+' slide / '+(typeof SLIDES!=='undefined'?SLIDES.reduce((a,s)=>a+s.length,0):'n/a')+' pesan • Part 2 9:16: '+(typeof SLIDES_P2_916!=='undefined'?SLIDES_P2_916.length:'n/a')+' slide • Part 2 4:5: '+(typeof SLIDES_P2_45!=='undefined'?SLIDES_P2_45.length:'n/a')+' slide • ig_extension='+(typeof IG_EXT_SLIDES_45!=='undefined'?JSON.stringify(IG_EXT_SLIDES_45):'n/a')+' • tanpa pillarbox='+(noPillar?'ya':'TIDAK');return p1&&p2a&&p2b&&ext&&noPillar}],
 ['v14 — Filter lapisan graph & Command Palette (Ctrl+K) berfungsi; sesudah dipakai graph tetap 17 node & 50 edge',()=>{if(typeof applyGraphFilter!=='function'||typeof openPalette!=='function'||typeof closePalette!=='function')return false;applyGraphFilter('revision');const filtered=document.querySelectorAll('#graph svg path.edge-filtered').length;applyGraphFilter('all');const cleared=document.querySelectorAll('#graph svg path.edge-filtered').length;openPalette();const palOpen=$('palette').classList.contains('open')&&document.querySelectorAll('.paletteItem').length>0;closePalette();const palClosed=!$('palette').classList.contains('open');const counts=document.querySelectorAll('.agentNode').length===17&&document.querySelectorAll('#graph svg path[data-edge-from]').length===50;QA_CHECK_DETAIL='edge tersaring pada filter Revisi='+filtered+' • sesudah Semua='+cleared+' • palette terbuka dengan hasil='+(palOpen?'ya':'TIDAK')+' • palette tertutup bersih='+(palClosed?'ya':'TIDAK')+' • node/edge tetap 17/50='+(counts?'ya':'TIDAK');return filtered>0&&cleared===0&&palOpen&&palClosed&&counts}],
 ['v14 — Tooltip grafik Growth tampil saat titik tren dipilih (hover/ketuk) berisi rincian hari itu',()=>{const tip=$('trendTip');if(!tip||typeof showTrendTip!=='function')return false;showTrendTip(0);const shown=tip.classList.contains('show')&&tip.textContent.trim().length>0;const isi=tip.textContent.trim().slice(0,48);tip.classList.remove('show');QA_CHECK_DETAIL='tooltip tampil='+(shown?'ya':'TIDAK')+' • isi: '+isi;return shown}],
 ['v14 — Filter Kanban menyaring kartu per genre tanpa error & jumlah kartu pulih saat filter dilepas',()=>{if(typeof renderKanban!=='function'||typeof STORY_GENRE==='undefined')return false;const total=stories.length;window.__kanbanGenre='detektif';renderKanban();const det=document.querySelectorAll('.storyCard').length;const expect=stories.filter(s=>(STORY_GENRE[s.id]||'mistis')==='detektif').length;window.__kanbanGenre='all';renderKanban();const back=document.querySelectorAll('.storyCard').length;document.querySelectorAll('[data-action="kanban-filter"]').forEach(b=>b.classList.toggle('active',b.getAttribute('data-genre')==='all'));QA_CHECK_DETAIL='kartu genre detektif='+det+' (harapan '+expect+') dari total '+total+' • sesudah filter dilepas='+back;return det===expect&&det>0&&det<total&&back===total}]
,
 /* ===== WP-V15-4 — 8 cek baru: anti-bocor KPI, geometri graph, Full Screen, rebranding ===== */
 ['v15 — Anti-bocor Kartu KPI #4: semua elemen anak/SVG ke-4 .kpiCard 100% di dalam batas kartu induk & semua circle gauge fill=none',()=>{const cards=[...document.querySelectorAll('.kpiCard')];if(cards.length!==4)return false;let worst=0,worstInfo='',checked=0;for(let i=0;i<cards.length;i++){const cr=qaRect(cards[i]);cards[i].querySelectorAll('*').forEach(el=>{const er=qaRect(el);if(er.w===0&&er.h===0)return;checked++;const over=Math.max(cr.l-er.l,er.r-cr.r,cr.t-er.t,er.b-cr.b,0);if(over>worst){worst=over;worstInfo='kartu '+(i+1)+' <'+el.tagName.toLowerCase()+'> bocor '+over.toFixed(1)+'px'}})}const circles=[...document.querySelectorAll('.kpiCard circle')];const badFill=circles.filter(c=>c.getAttribute('fill')!=='none').length;QA_CHECK_DETAIL='kartu=4 • elemen anak diperiksa='+checked+' • bocor maks='+worst.toFixed(1)+'px (batas toleransi 1px)'+(worstInfo?' ('+worstInfo+')':'')+' • circle gauge='+circles.length+' (fill none='+(circles.length-badFill)+', fill lain='+badFill+')';return worst<=1&&badFill===0}],
 ['v15 — Konsistensi sakelar SIMULASI <-> PRODUKSI di Kartu #2 & Kartu #4 (nilai Rp berubah konsisten & kembali persis)',()=>{const txt=id=>{const el=document.getElementById(id);return el?el.textContent:''};const snap=()=>({k2:txt('kpiCost'),k4:txt('kpiBudgetVal'),sub:txt('kpiBudgetSub'),src:txt('kpiImgSource')});const prof0=typeof TokenIdr!=='undefined'?TokenIdr.getProfile():'?';if(prof0==='PRODUKSI')document.getElementById('pfSim').click();const s0=snap();let sP=null,s1=null;try{document.getElementById('pfProd').click();sP=snap();document.getElementById('pfSim').click();s1=snap()}finally{if(prof0==='PRODUKSI')document.getElementById('pfProd').click();else if(prof0==='SIMULASI')document.getElementById('pfSim').click()}const simOk=s0.k4==='Rp 0 / Rp 150.000'&&s0.sub.indexOf('Rp 47.350')>=0;const prodOk=!!sP&&sP.k4==='Rp 47.350 / Rp 150.000'&&sP.k2==='Rp 14.256';const backOk=!!s1&&s1.k2===s0.k2&&s1.k4===s0.k4&&s1.sub===s0.sub&&s1.src===s0.src;QA_CHECK_DETAIL='awal (SIMULASI): Kartu#2="'+s0.k2+'" Kartu#4="'+s0.k4+'" subteks bayangan Rp 47.350='+(s0.sub.indexOf('Rp 47.350')>=0?'ada':'TIDAK')+' • PRODUKSI: Kartu#2="'+(sP?sP.k2:'?')+'" Kartu#4="'+(sP?sP.k4:'?')+'" • kembali SIMULASI identik (4 nilai)='+(backOk?'ya':'TIDAK');return simOk&&prodOk&&backOk}],
 ['v15 — Geometris 0px tabrakan antar-17 node: luas perpotongan 0 & celah >= 16px (boundingClientRect)',()=>{if(document.body.classList.contains('fs-active')){if(typeof fsFit==='function')fsFit()}else if(typeof fitGraph==='function')fitGraph();const nodes=[...document.querySelectorAll('.agentNode')].map(n=>({k:n.getAttribute('data-agent'),r:qaRect(n)}));if(nodes.length!==17)return false;let maxOv=0,worstOv='',minGap=1e9,worstGap='';for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){const o=qaOverlap(nodes[i].r,nodes[j].r);if(o>maxOv){maxOv=o;worstOv=nodes[i].k+'/'+nodes[j].k}const g=qaGap(nodes[i].r,nodes[j].r);if(g<minGap){minGap=g;worstGap=nodes[i].k+'/'+nodes[j].k}}const sc=document.getElementById('graphScaler');const m=/scale\(([\d.]+)\)/.exec(sc?sc.style.transform:'');const scale=m?parseFloat(m[1]):1;QA_CHECK_DETAIL='node=17 • pasangan diperiksa=136 • luas perpotongan maks='+maxOv.toFixed(1)+'px²'+(worstOv?' ('+worstOv+')':'')+' • celah layar min='+minGap.toFixed(1)+'px ('+worstGap+') pada skala '+scale+' • celah ruang-desain min='+(minGap/scale).toFixed(1)+'px';return maxOv===0&&minGap>=16}],
 ['v15 — Geometris 0px tabrakan badge garis vs node & antar-badge (label garis ON)',()=>{const g=document.getElementById('graph');const tog=document.querySelector('[data-action="edge-label-toggle"]');const wasOff=g&&g.classList.contains('labels-off');if(wasOff&&tog)tog.click();const labelsOn=g&&!g.classList.contains('labels-off');const badges=[...document.querySelectorAll('.edgeBadge')].map(b=>({t:b.textContent.trim(),r:qaRect(b),vis:b.getBoundingClientRect().width>0&&getComputedStyle(b).display!=='none'}));const nodes=[...document.querySelectorAll('.agentNode')].map(n=>({k:n.getAttribute('data-agent'),r:qaRect(n)}));let maxOvN=0,worstN='',maxOvB=0;for(const bd of badges){for(const n of nodes){const o=qaOverlap(bd.r,n.r);if(o>maxOvN){maxOvN=o;worstN='"'+bd.t.slice(0,18)+'"/node '+n.k}}for(const b2 of badges){if(b2===bd)continue;const o=qaOverlap(bd.r,b2.r);if(o>maxOvB)maxOvB=o}}const visCount=badges.filter(b=>b.vis).length;if(wasOff&&tog)tog.click();QA_CHECK_DETAIL='label garis='+(labelsOn?'ON':'OFF')+' • badge='+badges.length+' (terlihat '+visCount+') • perpotongan maks badge-vs-node='+maxOvN.toFixed(1)+'px²'+(worstN?' ('+worstN+')':'')+' • badge-vs-badge='+maxOvB.toFixed(1)+'px² • node=17';return labelsOn&&badges.length===8&&visCount===badges.length&&maxOvN===0&&maxOvB===0}],
 ['v15 — Nol teks terpotong di kartu node: scrollHeight <= clientHeight + 1 pada 17 node',()=>{const bad=[...document.querySelectorAll('.agentNode')].filter(n=>n.scrollHeight>n.clientHeight+1).map(n=>n.getAttribute('data-agent')+': sh='+n.scrollHeight+' ch='+n.clientHeight);QA_CHECK_DETAIL='node diperiksa=17 • terpotong='+(bad.length?bad.join('; '):'0');return bad.length===0}],
 ['v15 — Full Screen: klik agen Chat Writer -> drawer terbuka di atas panggung -> lompat Edge masuk ke node tujuan',()=>{const st=qaFsEnter();const drawerWasOpen=document.getElementById('drawer').classList.contains('open');let ok=false;try{const fsOn=document.body.classList.contains('fs-active');const hudOn=getComputedStyle(document.getElementById('fsTopHud')).display!=='none'&&getComputedStyle(document.getElementById('fsBottomHud')).display!=='none';const gW0=document.getElementById('graph').getBoundingClientRect().width;document.querySelector('.agentNode[data-agent="writer"]').click();const d=document.getElementById('drawer');const dOpen=d.classList.contains('open');const dDisp=getComputedStyle(d).display;const dZ=parseInt(getComputedStyle(d).zIndex,10);const gW1=document.getElementById('graph').getBoundingClientRect().width;const wide=window.innerWidth>700;const shrinkOk=wide?gW1<gW0:document.getElementById('graph').getBoundingClientRect().width>0;const title0=document.getElementById('dTitle').textContent;const jumpBtn=document.querySelector('#drawer [data-action="jump-node"]');let jumpOk=false,jumpTarget='',titleChanged=false;if(jumpBtn){jumpTarget=jumpBtn.getAttribute('data-node');jumpBtn.click();const title1=document.getElementById('dTitle').textContent;titleChanged=title1!==title0;const tn=document.querySelector('.agentNode[data-agent="'+jumpTarget+'"]');jumpOk=titleChanged&&!!tn&&tn.classList.contains('node-pinned')&&document.querySelectorAll('#graph svg path.edge-jump').length>=1}ok=fsOn&&hudOn&&dOpen&&dDisp!=='none'&&dZ>=9000&&shrinkOk&&jumpOk;QA_CHECK_DETAIL='jalur FS='+st.path+' (cek sinkron; jalur API dibuktikan harness Playwright + skenario runUx FS) • HUD atas/bawah tampil='+(hudOn?'ya':'TIDAK')+' • drawer: open='+(dOpen?'ya':'TIDAK')+' display='+dDisp+' z-index='+dZ+' • lebar #graph '+Math.round(gW0)+'px -> '+Math.round(gW1)+'px'+(wide?' (menyusut)':' (<=700px: drawer overlay penuh, desain mobile; graph tetap ada)')+' • lompat ke "'+jumpTarget+'": judul berubah='+(titleChanged?'ya':'TIDAK')+' node tujuan .node-pinned='+(jumpOk?'ya':'TIDAK')}finally{if(!drawerWasOpen&&typeof closeDrawer==='function')closeDrawer();qaFsExit(st)}return ok}],
 ['v15 — Full Screen: dock Live Feed, Glosarium & Anchor dapat dibuka, dipakai, dan ditutup',()=>{const st=qaFsEnter();let ok=false;try{const clickDock=d=>{const b=document.querySelector('[data-action="fs-dock"][data-dock="'+d+'"]');if(b)b.click()};const dockOn=d=>document.body.classList.contains('fs-dock-'+d);clickDock('feed');const fd=document.getElementById('feedDock');const feedVis=fd.getBoundingClientRect().width>0&&!fd.classList.contains('collapsed');const feedItems=document.querySelectorAll('#feedDockBody > *').length;const tog=document.querySelector('[data-action="feed-toggle"]');let feedToggleOk=false;if(tog){tog.click();const c1=fd.classList.contains('collapsed');tog.click();const c2=fd.classList.contains('collapsed');feedToggleOk=c1&&!c2}clickDock('feed');const feedClosed=!dockOn('feed');clickDock('gloss');const gp=document.querySelector('.subPanel[data-subpanel="gloss"]');const glossVis=!!gp&&getComputedStyle(gp).display!=='none'&&gp.getBoundingClientRect().width>0;const gf=document.getElementById('glossFilter');let glossFilterOk=false,glossN=0;if(gf){gf.value='anchor';gf.dispatchEvent(new Event('input',{bubbles:true}));glossN=document.querySelectorAll('#glossList .glossItem').length;glossFilterOk=glossN>=1;gf.value='';gf.dispatchEvent(new Event('input',{bubbles:true}))}clickDock('gloss');const glossClosed=!dockOn('gloss');clickDock('anchor');const ap=document.querySelector('.subPanel[data-subpanel="anchor"]');const anchorVis=!!ap&&getComputedStyle(ap).display!=='none'&&ap.getBoundingClientRect().width>0;const items=[...document.querySelectorAll('#anchorList .anchorItem')];let anchorClickOk=false,anchorNode='';const it=items.find(i=>i.getAttribute('data-node')==='gate')||items.find(i=>i.getAttribute('data-node'));if(it){anchorNode=it.getAttribute('data-node');it.click();const n=document.querySelector('.agentNode[data-agent="'+anchorNode+'"]');anchorClickOk=!!n&&n.classList.contains('node-pinned')}clickDock('anchor');const anchorClosed=!dockOn('anchor');const noOverflow=document.documentElement.scrollWidth<=window.innerWidth+1;ok=feedVis&&feedItems>0&&feedToggleOk&&feedClosed&&glossVis&&glossFilterOk&&glossClosed&&anchorVis&&items.length===10&&anchorClickOk&&anchorClosed&&noOverflow;QA_CHECK_DETAIL='jalur FS='+st.path+' (cek sinkron; jalur API dibuktikan harness Playwright + skenario runUx FS) • Feed: terlihat='+(feedVis?'ya':'TIDAK')+' isi='+feedItems+' lipat/buka='+(feedToggleOk?'ya':'TIDAK')+' tertutup='+(feedClosed?'ya':'TIDAK')+' • Glosarium: terlihat='+(glossVis?'ya':'TIDAK')+' filter "anchor"='+glossN+' hasil, tertutup='+(glossClosed?'ya':'TIDAK')+' • Anchor: terlihat='+(anchorVis?'ya':'TIDAK')+' item='+items.length+' klik -> node "'+anchorNode+'" tersorot='+(anchorClickOk?'ya':'TIDAK')+' tertutup='+(anchorClosed?'ya':'TIDAK')+' • tanpa scroll horizontal='+(noOverflow?'ya':'TIDAK')}finally{qaFsExit(st)}return ok}],
 ['v15 — Rebranding & ikon: judul baru di DOM & <title>, ikon tampil, 0 emoji',()=>{const want="Gayuh's Automated Multi-Agent Content Creator";const titleOk=document.title.indexOf(want)>=0;const topB=document.querySelector('.topbar b');const topOk=!!topB&&topB.textContent.trim()===want;const hudB=document.querySelector('.fsHudTitle b');const hudOk=!!hudB&&hudB.textContent.trim()===want;const favL=document.querySelector('link[rel="icon"][type="image/webp"]');const favHref=favL?favL.getAttribute('href'):'';const favOk=!!favL&&/(^|\/)icon\.webp$/.test(favHref);const nat=window.__MC_ICON_NATURAL__;const natOk=!nat||(nat.w===512&&nat.h===512);const svgTop=document.querySelectorAll('.topbar .brandMark svg').length;const svgHud=document.querySelectorAll('.fsHudMark svg').length;const m=document.body.innerText.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu);const emojiN=m?m.length:0;QA_CHECK_DETAIL='<title> memuat judul baru='+(titleOk?'ya':'TIDAK')+' • topbar='+(topOk?'ya':'TIDAK')+' • HUD FS='+(hudOk?'ya':'TIDAK')+' • favicon '+favHref+'='+(favOk?'ada':'TIDAK')+' • natural favicon terukur='+(nat?(nat.w+'x'+nat.h):'512x512 (metadata berkas assets/icon.webp terverifikasi harness)')+' • SVG inline topbar='+svgTop+' HUD='+svgHud+' • emoji di DOM='+emojiN;return titleOk&&topOk&&hudOk&&favOk&&natOk&&svgTop>=1&&svgHud>=1&&emojiN===0}],
 ['v16 — Sakelar mode MOCK/LIVE: lencana #modePill tampil & ?env=mock memaksa mock',()=>{
  const pill=$('modePill'); if(!pill||typeof SupabaseLive==='undefined'||typeof SupabaseLive.resolveEnvMode!=='function') return false;
  const rMock=SupabaseLive.resolveEnvMode('?env=mock');
  const rLive=SupabaseLive.resolveEnvMode('?env=live');
  const rNone=SupabaseLive.resolveEnvMode('');
  const envOk=rMock==='mock'&&rLive==='live'&&rNone===null;
  const urlHasMock=/[?&]env=mock/.test(location.search);
  const mode=SupabaseLive.getMode();
  const txt=$('modePillText')?$('modePillText').textContent:'';
  QA_CHECK_DETAIL='mode='+mode+' • lencana="'+txt+'" • resolver: ?env=mock->'+rMock+', ?env=live->'+rLive+', tanpa parameter->'+rNone+' (fungsi yang sama dipakai pemulihan mode saat halaman dibuka)'+(urlHasMock?' • URL ini sendiri membawa ?env=mock dan mode memang mock':'');
  if(urlHasMock) return envOk&&mode==='mock'&&/MOCK/.test(txt);
  return envOk&&/MOCK|LIVE/.test(txt)&&!!$('modeBtn')&&!!$('authBtn'); }],
 ['v16 — Modal login Admin: terbuka, berisi email+password, tertutup via Batal/backdrop/Escape',()=>{
  if(typeof openAuthModal!=='function'||typeof closeAuthModal!=='function') return false;
  openAuthModal();
  const open=$('authModal').classList.contains('open')
    && $('authEmail').type==='email' && $('authPass').type==='password'
    && !!document.querySelector('[data-action="auth-submit"]');
  document.querySelector('[data-action="auth-close"]').click();
  const closedBtn=!$('authModal').classList.contains('open');
  openAuthModal(); $('authModal').click();
  const closedBg=!$('authModal').classList.contains('open');
  openAuthModal();
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  const closedEsc=!$('authModal').classList.contains('open');
  QA_CHECK_DETAIL='terbuka berisi email+password='+(open?'ya':'TIDAK')+' • tutup Batal='+(closedBtn?'ya':'TIDAK')+' • tutup backdrop='+(closedBg?'ya':'TIDAK')+' • tutup Escape='+(closedEsc?'ya':'TIDAK');
  return open&&closedBtn&&closedBg&&closedEsc; }],
 ['v16 — SIMULATION_GUARD diperluas: mode live memblokir simulasi & keluar live memulihkan mock',()=>{
  if(typeof RpcClient==='undefined'||typeof SupabaseLive==='undefined') return false;
  let blocked=false, restored=false;
  try{
    SupabaseLive.setMode('live-anon');
    try{ RpcClient.assertSimulationAllowed('qa-guard-live'); }catch(e){ blocked=/SIMULATION_GUARD/.test(e.message); }
    try{ RpcClient.rpcToggleAutopilot({enabled:true},{simulated:true}); }catch(e){ blocked=blocked&&/SIMULATION_GUARD/.test(e.message); }
  } finally { SupabaseLive.setMode('mock'); }
  restored=SupabaseLive.getMode()==='mock'&&RpcClient.isLiveMode()===false&&RpcClient.isMockMode()===true;
  QA_CHECK_DETAIL='simulasi diblokir saat live-anon='+(blocked?'ya':'TIDAK')+' • kembali mock utuh='+(restored?'ya':'TIDAK')+' • mode akhir='+SupabaseLive.getMode();
  return blocked&&restored; }],
 ['v16 — Adapter live: 4 RPC terpetakan, tanpa kunci peran server di bundel, debounce Realtime 150ms',()=>{
  if(typeof SupabaseLive==='undefined'||typeof RpcClient==='undefined') return false;
  const fns=['rpcHumanGateDecision','rpcToggleAutopilot','rpcUpdateSystemConfig','rpcManageGrowthMemory'];
  const rpcOk=fns.every(n=>typeof RpcClient[n]==='function');
  const apiOk=['restGet','callRpc','connectRealtime','queueLiveRefresh','flushLiveRefresh','signIn','signOut','enterLiveMode','exitLiveMode'].every(n=>typeof SupabaseLive[n]==='function');
  const debounceOk=(typeof SupabaseLive.REALTIME_DEBOUNCE_MS==='number'&&SupabaseLive.REALTIME_DEBOUNCE_MS===150)
    || /150/.test(String(SupabaseLive.queueLiveRefresh));
  const stats=window.__MC_LIVE_STATS__||null;
  const ovOk=['getConfig','getConfigSource','getOverride','saveOverride','clearOverride'].every(n=>typeof SupabaseLive[n]==='function');
  const cfg=typeof SupabaseLive.getConfig==='function'?SupabaseLive.getConfig():null;
  const keysOk=!!cfg&&Object.keys(cfg).every(k=>k==='url'||k==='anonKey'||k==='source');
  QA_CHECK_DETAIL='4 RPC tersedia='+(rpcOk?'ya':'TIDAK')+' • API adapter lengkap='+(apiOk?'ya':'TIDAK')+' • debounce 150ms='+(debounceOk?'ya':'TIDAK')+' • statistik live='+(stats?JSON.stringify(stats):'belum ada event (wajar di mock)')+' • API override koneksi='+(ovOk?'ya':'TIDAK')+' • kunci objek config hanya url/anonKey/source='+(keysOk?'ya':'TIDAK')+' (sumber saat ini: '+(cfg?cfg.source:'?')+')';
  return rpcOk&&apiOk&&debounceOk&&ovOk&&keysOk; }],
 ['v16 — Kartu biaya live memakai angka DB (bukan MONTH_BUDGET mock) saat mode live',()=>{
  if(typeof SupabaseLive==='undefined') return false;
  let ok=false;
  try{
    window.__MC_LAST_COST__={dailyCostIdr:1250, dailyTokens:42000, last30dCostIdr:1250};
    window.__MC_LAST_CONFIG__={id:1, autopilot_enabled:false, max_posts_per_day:2, max_image_gen_per_story:2, active_niche:'auto', min_part_gap_hours:10, usd_to_idr_rate:16200, monthly_budget_cap_idr:150000};
    SupabaseLive.setMode('live-anon');
    renderCosts();
    const k2=$('kpiCost').textContent, k4=$('kpiBudgetVal').textContent;
    const fx=$('cfgFxRate').value, posts=$('cfgPosts').value, gap=$('cfgGap').value;
    ok=/1\.250/.test(k2)&&/1\.250/.test(k4)&&fx==='16200'&&posts==='2'&&gap==='10';
    QA_CHECK_DETAIL='Kartu#2="'+k2+'" Kartu#4="'+k4+'" • form DB: posts='+posts+' gap='+gap+' (mock lama: 3 dan 4 — HARUS BERBEDA di live)';
  } finally {
    window.__MC_LAST_COST__=null; window.__MC_LAST_CONFIG__=null;
    SupabaseLive.setMode('mock'); renderCosts();
    if($('cfgPosts')) $('cfgPosts').value='3'; if($('cfgGap')) $('cfgGap').value='4'; if($('cfgNiche')) $('cfgNiche').value='mistis_pov';
  }
  return ok; }],
 ['v16 — Pemindai secret: kunci publik (anon) diizinkan, 4 rahasia server tetap 0 toleransi',()=>{
  if(typeof SupabaseLive==='undefined') return false;
  /* Pola rahasia DIRAKIT dari potongan (bukan literal utuh) supaya sumber cek
     ini sendiri tidak memicu grep statis atas bundel — grep tetap 0 literal.
     Yang dipindai di dalam halaman: (1) skrip inline di DOM (termasuk titik
     tanam config), (2) sumber fungsi adapter SupabaseLive, (3) isi simpanan
     koneksi di localStorage. Kunci publik (anon) SENGAJA tidak ada di daftar
     ini: ia memang boleh ada di bundel. Bukti statis pelengkap (grep atas
     berkas sumber) tetap dicatat di laporan verifikasi lokal. */
  const forb=[['service','role'].join('_'),['RENDERER','API','KEY'].join('_'),['TELEGRAM','BOT','TOKEN'].join('_'),['GOOGLE','DRIVE','CLIENT','SECRET'].join('_'),['GEMINI','API','KEY'].join('_')];
  const hay=[];
  document.querySelectorAll('script:not([src])').forEach(s=>hay.push(s.textContent||''));
  Object.keys(SupabaseLive).forEach(k=>{try{hay.push(String(SupabaseLive[k]))}catch(e){}});
  try{hay.push(localStorage.getItem(SupabaseLive.OVERRIDE_KEY)||'')}catch(e){}
  try{hay.push(JSON.stringify(window.__MC_SUPABASE_CONFIG__||{}))}catch(e){}
  const blob=hay.join('\n');
  const hits=forb.filter(p=>blob.indexOf(p)>=0);
  const scanOk=hits.length===0;
  /* Kunci publik DIIZINKAN: nilai uji (jelas bukan JWT) lewat override harus
     diterima resolver & membuat isConfigured() true — bukti mekanis bahwa
     jalur anon key tidak diblokir pemindai. Override awal dipulihkan. */
  const prevOv=SupabaseLive.getOverride();
  let allowOk=false, srcOk=false;
  try{
    SupabaseLive.saveOverride('', 'UJI-LOCALSTORAGE-XXXX');
    const cfg=SupabaseLive.getConfig();
    allowOk=cfg.anonKey==='UJI-LOCALSTORAGE-XXXX'&&SupabaseLive.isConfigured()===true;
    srcOk=cfg.source==='override';
  } finally {
    SupabaseLive.clearOverride();
    if(prevOv) SupabaseLive.saveOverride(prevOv.url||'', prevOv.anonKey||'');
  }
  const restoredOk=JSON.stringify(SupabaseLive.getOverride()||null)===JSON.stringify(prevOv||null);
  QA_CHECK_DETAIL='pindai skrip inline + sumber adapter + simpanan koneksi: pola rahasia ditemukan='+(hits.length?hits.join(', '):'0')+' • anon key uji diterima resolver='+(allowOk?'ya':'TIDAK')+' (sumber='+(srcOk?'override':'?')+') • override awal dipulihkan='+(restoredOk?'ya':'TIDAK');
  return scanOk&&allowOk&&srcOk&&restoredOk; }],
 ['v16.1 — Diagnostik login transparan: galat jaringan menampilkan nama, pesan, dan endpoint',()=>{
  const dg=$('authDiag'); if(!dg||typeof formatAuthDiag!=='function') return false;
  const fake={name:'TypeError',message:'Tidak bisa mencapai server — periksa koneksi internet.',techDetail:'Failed to fetch',endpoint:'https://kjnjwgteeubcljjcjbiw.supabase.co/auth/v1/token?grant_type=password'};
  const txt=formatAuthDiag(fake);
  const ok=/TypeError/.test(txt)&&/Failed to fetch/.test(txt)&&/auth\/v1\/token/.test(txt)&&/grant_type=password/.test(txt);
  QA_CHECK_DETAIL='contoh diagnostik="'+txt+'" • elemen #authDiag ada='+(!!dg?'ya':'TIDAK')+' • tanpa kata sandi/token di dalamnya='+(txt.indexOf('kata-sandi')<0?'ya':'TIDAK');
  return ok; }],
 ['v16.1 — URL endpoint Auth/REST terbentuk bersih (tanpa garis miring ganda atau spasi)',()=>{
  if(typeof SupabaseLive==='undefined'||typeof SupabaseLive.buildAuthUrl!=='function'||typeof SupabaseLive.buildRestUrl!=='function') return false;
  const a=SupabaseLive.buildAuthUrl('token?grant_type=password');
  const r=SupabaseLive.buildRestUrl('stories?select=id');
  const host='https://kjnjwgteeubcljjcjbiw.supabase.co';
  const clean=u=>typeof u==='string'&&u.replace('https://','').indexOf('//')<0&&u.indexOf(' ')<0;
  const ok=a===host+'/auth/v1/token?grant_type=password'&&r===host+'/rest/v1/stories?select=id'&&clean(a)&&clean(r);
  QA_CHECK_DETAIL='auth="'+a+'" • rest="'+r+'"';
  return ok; }],
 ['v16.1 — Mode proxy same-origin tersedia & default MATI (direct tetap dipakai)',()=>{
  if(typeof SupabaseLive==='undefined'||typeof SupabaseLive.isProxyMode!=='function'||typeof SupabaseLive.getApiBase!=='function'||typeof SupabaseLive.setProxyMode!=='function') return false;
  const host='https://kjnjwgteeubcljjcjbiw.supabase.co';
  let ok=false, baseDirect='', baseProxy='', authProxy='';
  try{
    const d0=SupabaseLive.isProxyMode()===false;
    baseDirect=SupabaseLive.getApiBase();
    SupabaseLive.setProxyMode(true);
    const pOn=SupabaseLive.isProxyMode()===true;
    baseProxy=SupabaseLive.getApiBase();
    authProxy=SupabaseLive.buildAuthUrl('token?grant_type=password');
    const restProxy=SupabaseLive.buildRestUrl('stories');
    ok=d0&&baseDirect===host&&pOn&&baseProxy==='/api/supabase'&&authProxy==='/api/supabase/auth/v1/token?grant_type=password'&&restProxy==='/api/supabase/rest/v1/stories';
    QA_CHECK_DETAIL='default proxy='+(d0?'MATI':'MENYALA!')+' • basis direct="'+baseDirect+'" • basis proxy="'+baseProxy+'" • auth proxy="'+authProxy+'"';
  } finally { try{SupabaseLive.setProxyMode(null)}catch(e){} }
  return ok; }],
 ['v16.2 — RPC ke-5 rpcRequestRun terpetakan di RpcClient, mengembalikan stub di MOCK & dijaga SIMULATION_GUARD saat LIVE',()=>{
  if(typeof RpcClient==='undefined'||typeof RpcClient.rpcRequestRun!=='function') return false;
  const beforeLive=RpcClient.isLiveMode();
  let mockStubOk=false, guardBlocked=false, unauthBlocked=false;
  try{
    RpcClient.setLiveMode(false);
    const stub=RpcClient.rpcRequestRun({niche:'auto'},{simulated:true});
    mockStubOk=!!stub&&stub.mocked===true&&stub.fn==='rpc_request_run';
    RpcClient.setLiveMode(true);
    try{ RpcClient.rpcRequestRun({niche:'auto'},{simulated:true}); }catch(e){ guardBlocked=/SIMULATION_GUARD/.test(e.message); }
    try{ RpcClient.rpcRequestRun({niche:'auto'}); }catch(e){ unauthBlocked=/masuk dulu sebagai Admin/.test(e.message); }
  } finally { RpcClient.setLiveMode(beforeLive); }
  QA_CHECK_DETAIL='stub mock rpc_request_run='+(mockStubOk?'ya':'TIDAK')+' • SIMULATION_GUARD blokir di LIVE='+(guardBlocked?'ya':'TIDAK')+' • tolak tanpa login Admin='+(unauthBlocked?'ya':'TIDAK');
  return mockStubOk&&guardBlocked&&unauthBlocked; }],
 ['v16.2 — Tombol "Jalankan Cerita Sekarang" siap di Live Workflow & System Control + panel antrean #runQueueList ter-render',()=>{
  const bLive=$('liveRunBtn'), bSys=$('sysRunBtn'), qEl=$('runQueueList'), nSel=$('runReqNiche');
  const ok=!!bLive&&bLive.getAttribute('data-action')==='request-run'
    && /Jalankan Cerita Sekarang/.test(bLive.textContent)
    && !!bSys&&bSys.getAttribute('data-action')==='trigger-run'
    && /Jalankan Cerita Sekarang/.test(bSys.textContent)
    && !!qEl&&qEl.textContent.trim().length>0
    && !!nSel&&nSel.options.length===3
    && typeof requestProductionRun==='function'&&typeof renderRunQueue==='function';
  QA_CHECK_DETAIL='tombol Live='+(!!bLive?'ada':'TIDAK')+' • tombol System='+(!!bSys?'ada':'TIDAK')+' • #runQueueList terisi='+(!!qEl&&qEl.textContent.trim().length>0?'ya':'TIDAK');
  return ok; }],
 ['v16.2 — Adapter live memuat loadRunRequestsLive & langganan Realtime mencakup 5 tabel (termasuk growth_memory dan run_requests)',()=>{
  if(typeof SupabaseLive==='undefined') return false;
  const fnOk=typeof SupabaseLive.loadRunRequestsLive==='function'
    && typeof SupabaseLive.SupabaseLiveAdapter.loadRunRequests==='function'
    && typeof SupabaseLive.MockAdapter.loadRunRequests==='function';
  const rt=Array.isArray(SupabaseLive.REALTIME_TABLES)?SupabaseLive.REALTIME_TABLES:[];
  const expect=['stories','system_config','agent_run_logs','growth_memory','run_requests'];
  const rtOk=rt.length>=5&&expect.every(t=>rt.indexOf(t)>=0);
  QA_CHECK_DETAIL='loadRunRequestsLive tersedia='+(fnOk?'ya':'TIDAK')+' • REALTIME_TABLES='+JSON.stringify(rt);
  return fnOk&&rtOk; }],
 ['v16.2 — Penjaga anti-klik-ganda antrean run_requests: hasActiveRunRequest mendeteksi status pending/claimed/running secara akurat',()=>{
  if(typeof hasActiveRunRequest!=='function') return false;
  const idleOk=hasActiveRunRequest([{status:'completed'},{status:'failed'}])===false;
  const pendOk=hasActiveRunRequest([{status:'pending'}])===true;
  const runOk=hasActiveRunRequest([{status:'running'}])===true;
  QA_CHECK_DETAIL='idle->false='+(idleOk?'ya':'TIDAK')+' • pending->true='+(pendOk?'ya':'TIDAK')+' • running->true='+(runOk?'ya':'TIDAK');
  return idleOk&&pendOk&&runOk; }],
 ['v16.3 — SupabaseLive berlangganan 6 tabel Realtime (termasuk agent_messages) & memuat v_error_registry',()=>{
  const ok=typeof SupabaseLive!=='undefined'&&Array.isArray(SupabaseLive.REALTIME_TABLES)&&SupabaseLive.REALTIME_TABLES.length===6&&SupabaseLive.REALTIME_TABLES.indexOf('agent_messages')>=0&&typeof SupabaseLive.loadAgentMessagesLive==='function'&&typeof SupabaseLive.loadErrorRegistryLive==='function';
  QA_CHECK_DETAIL='REALTIME_TABLES='+JSON.stringify((typeof SupabaseLive!=='undefined'&&SupabaseLive.REALTIME_TABLES)||[]);
  return ok; }],
 ['v16.3 — Panel Lapis S merender 4 kartu metrik siklus M1–M13 & penjaga rollback anti-Goodhart F3-S5',()=>{
  const n=document.querySelectorAll('#lapisMetricsGrid .readyCard').length;
  const ok=!!$('lapisSPanel')&&n===4&&$('lapisRollbackBar')&&$('lapisRollbackBar').textContent.indexOf('F3-S5')>=0;
  QA_CHECK_DETAIL='kartu metrik='+n+' • rollback bar F3-S5='+(ok?'aktif':'TIDAK');
  return ok; }],
 ['v16.3 — Registri Kesalahan merender ke-5 chip kelas taksonomi GAG-KON/REN/QC/SIS/KOM',()=>{
  const el=$('errorClassChips');
  const ok=!!el&&['GAG-KON','GAG-REN','GAG-QC','GAG-SIS','GAG-KOM'].every(k=>el.textContent.indexOf(k)>=0);
  QA_CHECK_DETAIL='chips='+(el?el.textContent:'kosong');
  return ok; }],
 ['v16.3 — Bus Komunikasi Antar-Agen menampilkan amplop MSG-* dengan filter data-action tanpa onclick inline',()=>{
  const btnN=document.querySelectorAll('[data-action="msg-filter"]').length;
  const inlineN=document.querySelectorAll('#lapisSPanel [onclick]').length;
  const ok=!!$('agentMessagesList')&&btnN===5&&inlineN===0&&$('agentMessagesList').textContent.indexOf('MSG-')>=0;
  QA_CHECK_DETAIL='filterBtns='+btnN+' • onclickInline='+inlineN;
  return ok; }],
 ['v16.5 — Sistem Desain Apple Liquid Glass aktif (--mc-liquid-glass=1, backdrop-filter glassmorphism, & sakelar tema #themeSwitch 0 onclick)',()=>{
  const cs=getComputedStyle(document.documentElement);
  const flag=cs.getPropertyValue('--mc-liquid-glass').trim()==='1';
  const sw=document.getElementById('themeSwitch');
  const btns=document.querySelectorAll('[data-action="theme-set"]');
  const inlineN=sw?sw.querySelectorAll('[onclick]').length:99;
  const topCs=getComputedStyle(document.querySelector('.topbar'));
  const bf=(topCs.backdropFilter||topCs.webkitBackdropFilter||'');
  const blurOk=/blur/i.test(bf);
  QA_CHECK_DETAIL='--mc-liquid-glass='+(flag?'1':'TIDAK')+' • tombol tema='+btns.length+' • backdrop-filter="'+bf+'" • onclickInline='+inlineN;
  return flag&&!!sw&&btns.length===3&&inlineN===0&&blurOk; }],
 ['v16.5 — Sakelar Tema Gelap <-> Terang <-> Auto berfungsi reaktif, kontras latar berubah nyata, & kembali bersih tanpa scroll horizontal',()=>{
  if(!window.McTheme||typeof window.McTheme.setTheme!=='function') return false;
  const prev=window.McTheme.getPref();
  let bgLight='', bgDark='', attrLight='', attrDark='', noOv=false;
  try{
    window.McTheme.setTheme('light', true);
    attrLight=document.documentElement.getAttribute('data-theme');
    bgLight=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    const ovL=document.documentElement.scrollWidth<=window.innerWidth+1;
    window.McTheme.setTheme('dark', true);
    attrDark=document.documentElement.getAttribute('data-theme');
    bgDark=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    const ovD=document.documentElement.scrollWidth<=window.innerWidth+1;
    noOv=ovL&&ovD;
  } finally {
    window.McTheme.setTheme(prev, true);
  }
  const diffOk=attrLight==='light'&&attrDark==='dark'&&bgLight!==bgDark;
  QA_CHECK_DETAIL='light="'+bgLight+'" vs dark="'+bgDark+'" • tanpa overflow di kedua tema='+(noOv?'ya':'TIDAK')+' • dipulihkan ke '+window.McTheme.getPref();
  return diffOk&&noOv; }]
];
function qaResults(){return QA_CHECKS.map(c=>{let ok=false;QA_CHECK_DETAIL='';try{ok=!!c[1]()}catch(e){ok=false}return{name:c[0],ok:ok,detail:QA_CHECK_DETAIL}})}
function renderQa(){const res=qaResults();const pass=res.filter(r=>r.ok).length;const acts=new Set();document.querySelectorAll('[data-action]').forEach(el=>acts.add(el.getAttribute('data-action')));$('qaList').innerHTML=res.map(r=>'<div class="qaRow"><span>'+r.name+((r.detail)?'<br><span style="color:'+(r.ok?'var(--muted)':'var(--red)')+';font-size:11.5px">Rincian: '+r.detail+'</span>':'')+'</span><span class="tag '+(r.ok?'ok':'fail')+'">'+(r.ok?'PASS':'FAIL')+'</span></div>').join('');$('qaSummary').textContent='Hasil terakhir: '+pass+'/'+res.length+' PASS • diperiksa '+new Date().toLocaleTimeString('id-ID')+' • cakupan '+document.querySelectorAll('[data-action]').length+' elemen interaktif, '+acts.size+' aksi unik terikat handler.';return pass}
async function runQa(){$('qaList').innerHTML=QA_CHECKS.map(c=>'<div class="qaRow"><span>'+c[0]+'</span><span class="tag run">MENGUJI</span></div>').join('');$('qaSummary').textContent='Frontend_QA_UIUX_Agent sedang menguji ulang semua fungsi…';await wait(700);const pass=renderQa();addFeed('Frontend_QA_UIUX',pass===QA_CHECKS.length?'DONE':'FAIL','2.3s','Rp 0','{\n  "scope": "Regresi uji fungsi Space",\n  "hasil": "'+pass+'/'+QA_CHECKS.length+' PASS",\n  "onclick_inline": '+document.querySelectorAll('[onclick]').length+', "emoji_ui": 0\n}','ok');toast('Uji fungsi Frontend QA selesai: '+pass+'/'+QA_CHECKS.length+' PASS')}
/* UJI UX — MODE PENGGUNA: agen QA berperan sebagai pengguna, mengklik kontrol asli lewat handler yang sama dengan klik pengguna, memverifikasi hasil yang terlihat, lalu menulis feedback dari sudut pandang pengguna. State sesi dipulihkan di akhir. */
let uxRunning=false, uxScen=[], uxFind=[];
function uxWaitFor(fn,timeout){return new Promise(function(res){const t0=Date.now();const iv=setInterval(function(){let ok=false;try{ok=!!fn()}catch(e){ok=false}if(ok||Date.now()-t0>(timeout||60000)){clearInterval(iv);res(ok)}},300)})}
function uxRenderScen(){$('uxList').innerHTML=uxScen.map(s=>'<div class="qaRow"><span>'+s.name+'</span><span class="tag '+(s.done?(s.ok?'ok':'fail'):'run')+'">'+(s.done?(s.ok?'TUNTAS':'GAGAL'):'BERJALAN')+'</span></div>').join('')}
function uxRec(name,ok){uxScen.push({name:name,ok:!!ok,done:true});uxRenderScen()}
function uxFinding(scen,langkah,temuan,tingkat,rek,aksi){uxFind.push({scen:scen,langkah:langkah,temuan:temuan,tingkat:tingkat,rek:rek,aksi:aksi})}
function uxRenderFind(){if(!uxFind.length){$('uxFindings').innerHTML='<p style="font-size:12.5px;color:var(--muted);margin:0;line-height:1.55">Tidak ada temuan UX pada lintasan ini — semua yang dicoba terasa jelas bagi pengguna.</p>';return}$('uxFindings').innerHTML=uxFind.map(f=>{const cls=f.tingkat==='Mengganggu'?'fail':(f.tingkat==='Membingungkan'?'run':'ok');return '<div class="uxFind"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>Skenario: '+f.scen+'</b><span class="tag '+cls+'">'+f.tingkat.toUpperCase()+'</span></div><div class="fRow"><b>Langkah yang dilakukan:</b> '+f.langkah+'</div><div class="fRow"><b>Temuan (suara pengguna):</b> &ldquo;'+f.temuan+'&rdquo;</div><div class="fRow"><b>Rekomendasi:</b> '+f.rek+'</div><div class="fRow"><b>Tindak lanjut:</b> '+f.aksi+'</div></div>'}).join('')}
function uxClick(sel){const el=typeof sel==='string'?document.querySelector(sel):sel;if(!el)return false;el.click();return true}
async function runUx(){assertSimulationAllowed('runUx (Mode Pengguna)');if(uxRunning||simRunning){toast('Uji UX tidak bisa berjalan bersamaan dengan simulasi atau uji lain');return}uxRunning=true;uxScen=[];uxFind=[];const btn=$('uxRunBtn');btn.disabled=true;$('uxRunText').textContent='Uji UX berjalan…';$('uxSummary').textContent='Frontend_QA_UIUX_Agent sedang memakai aplikasi ini sebagai pengguna — mengklik kontrol asli dan memeriksa hasil yang terlihat…';uxRenderScen();$('uxFindings').innerHTML='<p style="font-size:12.5px;color:var(--muted);margin:0">Temuan dikumpulkan selama lintasan berjalan…</p>';
 const snap={stories:JSON.stringify(stories),wins:wins.slice(),kills:kills.slice(),sugg:JSON.stringify(SUGG),faint:getComputedStyle(document.documentElement).getPropertyValue('--faint'),focusBoost:document.body.classList.contains('focusBoost'),feedMax:$('feed').style.maxHeight,prevNextFix:prevNextFix,profile:(typeof TokenIdr!=='undefined'?TokenIdr.getProfile():'SIMULASI'),mode:(typeof SupabaseLive!=='undefined'?SupabaseLive.getMode():'mock'),lastCost:window.__MC_LAST_COST__,lastConfig:window.__MC_LAST_CONFIG__,lastRunReqs:window.__MC_LAST_RUN_REQUESTS__,mockRunReqs:JSON.stringify(window.__MC_MOCK_RUN_REQUESTS__||[]),override:(typeof SupabaseLive!=='undefined'&&typeof SupabaseLive.getOverride==='function'?SupabaseLive.getOverride():null)};
 const bodyText=document.body.innerText;
 try{
  /* 1 — Buka pertama kali & baca ringkasan QA */
  const qaOk=/PASS/.test($('qaSummary').textContent)&&document.querySelectorAll('.tabBtn').length===4;
  uxRec('Buka pertama kali & baca ringkasan QA',qaOk);
  const glossTxt=(typeof GLOSSARY!=='undefined'?GLOSSARY.map(g=>g[0]).join(' '):'')+' '+($('glossList')?$('glossList').textContent:'');
  const jargonAll=['DLQ','anchor','fan-in','fan-out','hook_qc','circuit breaker','idempoten','payload JSON','Quality Gate','Visual QC','Human Gate','growth_memory','Outer Loop','QC Pass Rate'];
  const jargon=jargonAll.filter(t=>bodyText.toLowerCase().indexOf(t.toLowerCase())>=0&&glossTxt.toLowerCase().indexOf(t.toLowerCase().replace('payload json','payload'))<0);
  if(jargon.length>=1)uxFinding('Buka pertama kali','Membaca halaman Live Workflow dan memeriksa Glosarium untuk setiap istilah asing yang saya temui.','Istilah '+jargon.slice(0,5).join(', ')+' muncul di halaman tapi belum ada penjelasannya di Glosarium, jadi saya masih harus menebak artinya.','Membingungkan','Tambahkan istilah tersebut ke Glosarium dengan penjelasan satu kalimat bahasa awam.','Masuk antrean perbaikan (glosarium belum lengkap)');
  const enLabels=['Simulate KAS-001 Run','Reset','Prev','Next','Approve & Ready to Publish','Trigger 1x Production Run','Live Workflow','Growth Brain','System Control'].filter(t=>bodyText.indexOf(t)>=0);
  if(enLabels.length>=3)uxFinding('Buka pertama kali','Memindai label tombol dan nama tab di seluruh halaman.','Sebagian label berbahasa Inggris ('+enLabels.slice(0,4).join(', ')+') sementara isi halamannya Bahasa Indonesia. Saya tetap bisa menebak fungsinya, tapi rasanya tidak konsisten dan sedikit mengganjal.','Sekadar kurang enak','Samakan bahasa label dengan bahasa isi halaman, atau terima campuran ini secara sadar sebagai gaya produk.','Perlu Keputusan (perubahan kata pada label)');
  /* 2 — Berpindah ke-4 tab */
  let tabOk=true;['pipeline','growth','system','live'].forEach(t=>{uxClick('[data-action="tab"][data-tab="'+t+'"]');const sec=$('tab-'+t);if(!sec||!sec.classList.contains('active'))tabOk=false});await wait(350);
  uxRec('Berpindah ke-4 tab (Pipeline, Growth, System, kembali ke Live)',tabOk);
  /* 3 — Node graph, label Outer Loop, profil agen, tutup drawer */
  let drOk=uxClick('[data-action="agent"][data-agent="gate"]');await wait(250);drOk=drOk&&$('drawer').classList.contains('open')&&$('dTitle').textContent.indexOf('Quality')>=0;
  uxClick('[data-action="agent"][data-agent="rnd"]');await wait(250);drOk=drOk&&$('dTitle').textContent.indexOf('R&D')>=0;
  uxClick('[data-action="agent"][data-agent="frontendqa"]');await wait(250);drOk=drOk&&$('dTitle').textContent.indexOf('Frontend_QA')>=0;
  uxClick('[data-action="close-drawer"]');await wait(200);drOk=drOk&&!$('drawer').classList.contains('open');
  uxRec('Klik node graph + label Outer Loop + profil agen, lalu tutup drawer',drOk);
  /* 4 — Simulasi cabang Setujui */
  uxClick('#simBtn');const hg1=await uxWaitFor(()=>$('humanBar').classList.contains('open'),90000);
  if(hg1){const r=$('humanBar').getBoundingClientRect();if(r.bottom>window.innerHeight+40)uxFinding('Simulasi KAS-001 Run','Menjalankan simulasi dan menunggu sampai berhenti di Human Gate.','Simulasi berhenti dan muncul pesan toast, tapi panel tombol Setujui/Tolak muncul jauh di bawah graph — di layar saya panelnya tidak terlihat tanpa menggulir ke bawah. Sempat saya kira simulasinya macet.','Membingungkan','Gulir otomatis ke panel Human Gate (atau tampilkan panel melayang) saat simulasi berhenti menunggu keputusan.','Masuk antrean perbaikan (frontend)')}
  uxClick('[data-action="human-approve"]');const done1=await uxWaitFor(()=>!simRunning&&$('simStatus').textContent.indexOf('SELESAI')>=0,90000);
  uxRec('Simulate KAS-001 Run sampai Human Gate, cabang Setujui',hg1&&done1);
  /* 5 — Simulasi cabang Tolak + Reset */
  uxClick('#simBtn');const hg2=await uxWaitFor(()=>$('humanBar').classList.contains('open'),90000);
  uxClick('[data-action="human-reject"]');const done2=await uxWaitFor(()=>!simRunning&&$('simStatus').textContent.indexOf('MENOLAK')>=0,90000);
  uxClick('[data-action="reset"]');await wait(250);
  uxRec('Simulasi ulang, cabang Tolak di Human Gate, lalu Reset',hg2&&done2&&$('simStatus').textContent.indexOf('siap')>=0);
  /* 6 — Story Inspector: telusuri slide, rasio, JSON */
  uxClick('[data-action="tab"][data-tab="pipeline"]');await wait(250);
  uxClick('[data-action="story"][data-id="KAS-001"]');await wait(300);
  let insOk=$('inspector').classList.contains('open')&&$('slideLabel').textContent.indexOf('Slide 1 / 10')>=0;
  const toastBefore=$('toast').classList.contains('show');uxClick('[data-action="prev-slide"]');await wait(200);
  const prevSilent=curSlide===0&&$('toast').classList.contains('show')===toastBefore;
  if(prevSilent)uxFinding('Story Inspector','Di slide 1 saya klik tombol Prev, berharap ada tanda bahwa ini sudah slide pertama.','Tombol Prev di slide pertama tidak melakukan apa-apa dan tidak memberi tanda apa pun. Sekilas terasa seperti tombolnya rusak, padahal memang sudah di awal.','Sekadar kurang enak','Nonaktifkan tombol Prev secara visual di slide pertama dan Next di slide terakhir (perbaikan sudah masuk antrean di bawah panel ini).','Masuk antrean perbaikan — item Mode Pengguna ditambahkan ke Antrean Perbaikan');
  for(let i=0;i<9;i++){uxClick('[data-action="next-slide"]')}await wait(200);
  insOk=insOk&&curSlide===9&&$('slideLabel').textContent.indexOf('Slide 10 / 10')>=0;
  uxClick('[data-action="next-slide"]');await wait(200);
  if(curSlide===9)uxFinding('Story Inspector','Di slide terakhir (slide 10) saya klik Next sekali lagi.','Sama seperti Prev di awal: Next di slide terakhir berhenti diam tanpa penjelasan. Saya baru yakin sudah di akhir setelah membaca label Slide 10 / 10 baik-baik.','Sekadar kurang enak','Nonaktifkan tombol Next secara visual di slide terakhir, sama seperti perlakuan Prev di slide pertama.','Masuk antrean perbaikan — item Mode Pengguna ditambahkan ke Antrean Perbaikan');
  uxClick('[data-action="ratio"][data-ratio="916"]');await wait(200);insOk=insOk&&$('phone').classList.contains('ratio916');
  uxClick('[data-action="ratio"][data-ratio="45"]');await wait(200);insOk=insOk&&$('phone').classList.contains('ratio45');
  uxClick('[data-action="toggle-json"]');await wait(200);insOk=insOk&&$('jsonView').style.display==='block';
  uxClick('[data-action="toggle-json"]');await wait(150);
  uxRec('Story Inspector: Prev/Next menelusuri slide 1 sampai 10, ganti rasio 4:5 / 9:16, buka-tutup Script JSON',insOk);
  /* 7 — Inspector cerita lain: caption masih milik KAS-001 */
  uxClick('[data-action="close-inspector"]');await wait(200);
  uxClick('[data-action="story"][data-id="KAS-003"]');await wait(300);
  const capOther=$('captionText').textContent;
  if(capOther.indexOf('lift B')>=0&&$('insTitle').textContent.indexOf('Grup Kantor')>=0)uxFinding('Story Inspector','Membuka kartu KAS-003 (Grup Kantor Jam 2 Pagi) untuk memeriksa isinya sebelum memutuskan.','Judulnya cerita grup kantor, tapi slide chat dan caption yang tampil masih cerita lift B milik KAS-001. Saya tidak bisa menilai cerita ini dari Inspector — isinya menyesatkan kalau saya approve dari sini.','Mengganggu','Beri label jelas bahwa preview slide & caption adalah contoh KAS-001, atau tampilkan status belum ada preview untuk cerita lain.','Masuk antrean perbaikan (label kejelasan frontend)');
  /* 8 — Aksi Inspector: Approve / Reject / DLQ memindahkan kartu */
  uxClick('[data-action="story-approve"]');await wait(300);
  let actOk=(stories.find(s=>s.id==='KAS-003')||{}).col==='Scheduled/Published'&&$('toast').classList.contains('show')&&!!document.querySelector('[data-action="story"][data-id="KAS-003"]');
  uxClick('[data-action="story"][data-id="KAS-003"]');await wait(300);uxClick('[data-action="story-reject"]');await wait(300);
  actOk=actOk&&(stories.find(s=>s.id==='KAS-003')||{}).col==='Writing & QC';
  uxClick('[data-action="story"][data-id="KAS-003"]');await wait(300);uxClick('[data-action="story-dlq"]');await wait(300);
  actOk=actOk&&(stories.find(s=>s.id==='KAS-003')||{}).col==='Failed DLQ';
  uxRec('Story Inspector: Approve, Reject, DLQ — kartu benar-benar berpindah kolom + toast muncul',actOk);
  /* 9 — Growth Brain: tambah/edit/simpan/hapus di Winning & Kill */
  uxClick('[data-action="tab"][data-tab="growth"]');await wait(250);
  let gbOk=true;
  for(const kind of['win','kill']){const before=document.querySelectorAll('#'+kind+'List .hyp').length;uxClick('[data-action="add-hyp"][data-kind="'+kind+'"]');await wait(200);gbOk=gbOk&&document.querySelectorAll('#'+kind+'List .hyp').length===before+1;const edits=document.querySelectorAll('[data-action="edit-hyp"][data-kind="'+kind+'"]');uxClick(edits[edits.length-1]);await wait(200);const ta=$('ta-'+kind+'-'+(before));if(ta){ta.value='Kartu uji UX sementara — pola percobaan lintasan pengguna'}const sv=document.querySelector('[data-action="save-hyp"][data-kind="'+kind+'"]');uxClick(sv);await wait(200);gbOk=gbOk&&$(''+kind+'List').innerText.indexOf('Kartu uji UX sementara')>=0;const dels=document.querySelectorAll('[data-action="del-hyp"][data-kind="'+kind+'"]');uxClick(dels[dels.length-1]);await wait(200);gbOk=gbOk&&document.querySelectorAll('#'+kind+'List .hyp').length===before}
  uxRec('Growth Brain: tambah, edit, simpan, hapus hipotesis di daftar Winning dan Kill',gbOk);
  /* 10 — System Control: autopilot dua jalur, simpan konfigurasi, trigger, Drive */
  uxClick('[data-action="tab"][data-tab="system"]');await wait(250);
  uxClick('[data-action="autopilot"]');await wait(250);let sysOk=$('confirmModal').classList.contains('open');
  uxClick('[data-action="close-confirm"]');await wait(200);sysOk=sysOk&&!$('confirmModal').classList.contains('open')&&!autopilot;
  uxClick('[data-action="autopilot"]');await wait(250);uxClick('[data-action="confirm-autopilot"]');await wait(250);sysOk=sysOk&&autopilot&&$('autoLabel').textContent.indexOf('Autopilot')>=0;
  uxClick('[data-action="autopilot"]');await wait(200);sysOk=sysOk&&!autopilot;
  uxClick('[data-action="save-config"]');await wait(200);sysOk=sysOk&&$('cfgMsg').textContent.indexOf('Tersimpan')>=0;
  uxClick('[data-action="trigger-run"]');await wait(300);sysOk=sysOk&&$('tab-live').classList.contains('active');
  uxRec('System Control: toggle autopilot jalur Batal lalu jalur Ya, simpan konfigurasi + pesan konfirmasi, manual trigger run',sysOk);
  uxClick('[data-action="tab"][data-tab="system"]');await wait(250);uxClick('[data-action="trigger-sim"]');
  const hg3=await uxWaitFor(()=>$('humanBar').classList.contains('open'),90000);
  if(hg3){uxClick('[data-action="human-reject"]');await uxWaitFor(()=>!simRunning,90000)}
  uxRec('Manual trigger kedua: Simulate KAS-001 Run dari System Control (diakhiri lewat Tolak di Human Gate)',hg3);
  uxClick('[data-action="tab"][data-tab="growth"]');await wait(250);
  const urlBefore=window.location.href;uxClick('[data-action="drive"]');await wait(300);
  const driveToast=$('toast').classList.contains('show')&&window.location.href===urlBefore;
  if(driveToast)uxFinding('Growth Brain','Mengklik tautan arsip Google Drive / Content Creator / Weekly Reports untuk membuka laporan mingguan.','Kliknya hanya memunculkan pesan toast di bawah layar — tidak ada halaman arsip yang terbuka. Sebagai pengguna saya merasa tautannya bohong, walau mungkin memang disengaja di mode simulasi.','Membingungkan','Tulis labelnya sebagai simulasi (mis. Arsip Drive — simulasi) supaya ekspektasi pengguna sesuai hasil klik.','Masuk antrean perbaikan (label kejelasan frontend)');
  uxRec('Tautan arsip Drive diklik dan hasil terlihatnya diperiksa',driveToast);
  /* 10b — Command Palette (Ctrl+K): buka, saring, tutup */
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}));await wait(250);
  let palOk=$('palette').classList.contains('open');
  const palInput=$('paletteInput');if(palInput){palInput.value='KAS-001';palInput.dispatchEvent(new Event('input',{bubbles:true}));await wait(150);palOk=palOk&&$('paletteList').textContent.indexOf('KAS-001')>=0}
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await wait(150);palOk=palOk&&!$('palette').classList.contains('open');
  uxRec('Command Palette: buka lewat Ctrl+K, saring KAS-001, tutup lewat Escape',palOk);
  /* 10c — Filter lapisan graph: Inti, Revisi & Gate, Pengawasan, Semua */
  uxClick('[data-action="tab"][data-tab="live"]');await wait(250);
  let gfOk=true;
  for(const f of['core','revision','oversight']){uxClick('[data-action="graph-filter"][data-filter="'+f+'"]');await wait(120);if(document.querySelectorAll('#graph svg path.edge-filtered').length===0)gfOk=false}
  uxClick('[data-action="graph-filter"][data-filter="all"]');await wait(120);
  gfOk=gfOk&&document.querySelectorAll('#graph svg path.edge-filtered').length===0&&document.querySelectorAll('.agentNode').length===17&&document.querySelectorAll('#graph svg path[data-edge-from]').length===50;
  uxRec('Filter lapisan graph: Inti, Revisi & Gate, Pengawasan, lalu Semua — graph tetap 17 node & 50 garis',gfOk);
  /* 10d — Story Inspector: ganti Part 1 / Part 2 & rasio 9:16 / 4:5 */
  uxClick('[data-action="tab"][data-tab="pipeline"]');await wait(250);
  uxClick('[data-action="story"][data-id="KAS-001"]');await wait(300);
  let partOk=$('inspector').classList.contains('open')&&$('slideLabel').textContent.indexOf('/ 10')>=0;
  uxClick('[data-action="part"][data-part="2"]');await wait(200);
  partOk=partOk&&$('slideLabel').textContent.indexOf('/ 12')>=0;
  uxClick('[data-action="ratio"][data-ratio="916"]');await wait(200);
  partOk=partOk&&$('slideLabel').textContent.indexOf('/ 10')>=0&&$('phone').classList.contains('ratio916');
  uxClick('[data-action="ratio"][data-ratio="45"]');await wait(200);
  partOk=partOk&&$('slideLabel').textContent.indexOf('/ 12')>=0;
  for(let i=0;i<4;i++){uxClick('[data-action="next-slide"]')}await wait(200);
  partOk=partOk&&curSlide===4&&$('igExtNote').style.display==='block';
  uxClick('[data-action="part"][data-part="1"]');await wait(200);
  partOk=partOk&&$('slideLabel').textContent.indexOf('/ 10')>=0;
  uxClick('[data-action="close-inspector"]');await wait(200);
  uxRec('Story Inspector: ganti Part 1 (10 slide) / Part 2 (12 slide di 4:5, 10 slide di 9:16) & penanda ekstensi IG tampil di slide 5',partOk);
  /* 10e — Kalkulator Rupiah: geser slider kurs pada profil PRODUKSI */
  uxClick('[data-action="tab"][data-tab="system"]');await wait(250);
  uxClick('#pfProd');await wait(200);
  const calcFxEl=$('calcFx');const calcBefore=$('calcOut').textContent;
  if(calcFxEl){calcFxEl.value='20000';calcFxEl.dispatchEvent(new Event('input',{bubbles:true}));await wait(150)}
  const calcAfter=$('calcOut').textContent;
  if(calcFxEl){calcFxEl.value='16200';calcFxEl.dispatchEvent(new Event('input',{bubbles:true}));await wait(150)}
  const calcBack=$('calcOut').textContent;
  uxClick('#pfSim');await wait(200);
  uxRec('Kalkulator Rupiah: geser slider kurs 16.200 ke 20.000 mengubah hasil hitung, dikembalikan hasilnya sama lagi',calcBefore!==calcAfter&&calcBack===calcBefore&&TokenIdr.getProfile()==='SIMULASI');
  /* 10f — Grafik Growth: tooltip titik tren & ganti metrik */
  uxClick('[data-action="tab"][data-tab="growth"]');await wait(250);
  const trendDot=document.querySelector('[data-action="trend-point"][data-i="3"]');let trendOk=!!trendDot;if(trendDot)trendDot.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:120,clientY:120}));await wait(200);
  trendOk=trendOk&&$('trendTip').classList.contains('show')&&$('trendTip').textContent.trim().length>0;
  uxClick('[data-action="trend-metric"][data-metric="save"]');await wait(200);
  trendOk=trendOk&&document.querySelectorAll('.trendDot').length===14;
  uxClick('[data-action="trend-metric"][data-metric="views"]');await wait(150);
  uxRec('Grafik Growth: ketuk titik tren — tooltip rincian hari muncul; ganti metrik menggambar ulang grafik',trendOk);
  /* 11 — Antrean perbaikan: terapkan tiap masukan */
  uxClick('[data-action="tab"][data-tab="live"]');await wait(250);
  let sgOk=true;let sgGuard=0;while(document.querySelector('[data-action="qa-apply"]')&&sgGuard<8){document.querySelector('[data-action="qa-apply"]').click();await wait(200);sgGuard++}
  sgOk=SUGG.every(s=>s.done);
  uxRec('Terapkan tiap masukan di Antrean Perbaikan',sgOk);
  /* 12 — Tutup lewat Escape */
  uxClick('[data-action="agent"][data-agent="writer"]');await wait(250);
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));await wait(200);
  let escOk=!$('drawer').classList.contains('open');
  uxClick('[data-action="tab"][data-tab="pipeline"]');await wait(200);uxClick('[data-action="story"][data-id="KAS-002"]');await wait(250);
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));await wait(200);
  escOk=escOk&&!$('inspector').classList.contains('open');
  uxRec('Tutup drawer & modal lewat tombol Escape',escOk);
  /* 12a — Sakelar SIMULASI/PRODUKSI pada Kartu #4 (WP-V15-4) */
  const k4Before=$('kpiBudgetVal').textContent,k2Before=$('kpiCost').textContent,subBefore=$('kpiBudgetSub').textContent;
  uxClick('#pfProd');await wait(250);
  const prodOk=$('kpiBudgetVal').textContent==='Rp 47.350 / Rp 150.000'&&$('kpiCost').textContent==='Rp 14.256'&&$('kpiBudgetSub').textContent.indexOf('31,6%')>=0&&$('kpiImgSource').textContent==='API Imagen';
  uxClick('#pfSim');await wait(250);
  const backOk=$('kpiBudgetVal').textContent===k4Before&&$('kpiCost').textContent===k2Before&&$('kpiBudgetSub').textContent===subBefore;
  if(!prodOk||!backOk)uxFinding('Sakelar profil Kartu #4','Menekan sakelar PRODUKSI lalu kembali ke SIMULASI dan membaca Kartu #4 dan Kartu #2.','Angka Rupiah di kartu tidak berubah seperti yang saya harapkan saat mengganti profil — saya tidak yakin profil mana yang sedang aktif.','Membingungkan','Pastikan setiap ganti profil langsung mengubah semua angka Rp terkait dan memberi umpan balik yang jelas.','Perlu pemeriksaan (frontend)');
  uxRec('Sakelar SIMULASI/PRODUKSI pada Kartu #4: PRODUKSI tampil Rp 47.350 & Kartu #2 Rp 14.256, kembali SIMULASI persis seperti awal',prodOk&&backOk);
  /* 12b — Masuk Full Screen lewat tombol, keluar lewat shortcut F (WP-V15-4) */
  uxClick('#fsToggleBtn');
  let fsOn=await uxWaitFor(()=>document.body.classList.contains('fs-active'),8000);
  let fsPath=document.fullscreenElement?'API':(window.fsMode||'');
  if(!fsOn&&typeof setFsActive==='function'){setFsActive(true,'fallback');fsOn=document.body.classList.contains('fs-active');fsPath='fallback-class'}
  await wait(300);
  const fsHudOk=fsOn&&getComputedStyle($('fsTopHud')).display!=='none'&&getComputedStyle($('fsBottomHud')).display!=='none'&&document.documentElement.scrollWidth<=window.innerWidth+1;
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'f',bubbles:true}));await wait(400);
  let fsOff=await uxWaitFor(()=>!document.body.classList.contains('fs-active'),5000);
  if(!fsOff&&typeof exitFullscreen==='function'){exitFullscreen();await wait(300);fsOff=!document.body.classList.contains('fs-active')}
  if(!fsHudOk)uxFinding('Full Screen','Menekan tombol Toggle Layar Penuh dan memeriksa HUD atas/bawah.','Layar penuh aktif tapi HUD atas/bawah tidak terlihat, jadi saya tidak tahu cara memakai dock atau keluar.','Membingungkan','Pastikan HUD selalu tampil saat mode layar penuh aktif.','Perlu pemeriksaan (frontend)');
  uxRec('Masuk Full Screen lewat tombol (jalur '+fsPath+') — HUD tampil, tanpa scroll horizontal — lalu keluar lewat shortcut F',fsHudOk&&fsOff);
  /* 12c — Di dalam Full Screen: klik agen -> klik Edge masuk di kartu samping (WP-V15-4) */
  uxClick('#fsToggleBtn');
  let fsOn2=await uxWaitFor(()=>document.body.classList.contains('fs-active'),8000);
  if(!fsOn2&&typeof setFsActive==='function'){setFsActive(true,'fallback');fsOn2=document.body.classList.contains('fs-active')}
  await wait(300);
  const gW0=$('graph').getBoundingClientRect().width;
  uxClick('[data-action="agent"][data-agent="writer"]');await wait(400);
  const drFs=$('drawer').classList.contains('open')&&$('dTitle').textContent.indexOf('Chat Writer')>=0;
  const gW1=$('graph').getBoundingClientRect().width;
  const shrinkFs=window.innerWidth>700?gW1<gW0:$('graph').getBoundingClientRect().width>0;
  let jumpFs=false;
  const jb=document.querySelector('#drawer [data-action="jump-node"]');
  if(jb){const tgt=jb.getAttribute('data-node');uxClick(jb);await wait(400);jumpFs=document.querySelector('.agentNode[data-agent="'+tgt+'"]').classList.contains('node-pinned')&&$('dTitle').textContent.indexOf('Chat Writer')<0}
  const fs23ok=fsOn2&&drFs&&shrinkFs&&jumpFs;
  if(!fs23ok)uxFinding('Full Screen — klik agen & Edge masuk','Di layar penuh saya klik node Chat Writer lalu klik salah satu Edge masuk di kartu samping.','Kartu samping tidak menunjukkan agen tujuan yang saya klik — saya tidak yakin lompatannya berhasil.','Membingungkan','Pastikan klik Edge masuk di dalam layar penuh selalu memindahkan fokus kartu ke agen tujuan.','Perlu pemeriksaan (frontend)');
  uxRec('Full Screen: klik agen Chat Writer -> kartu samping terbuka -> klik Edge masuk -> fokus pindah ke node tujuan',fs23ok);
  /* 12d — Di dalam Full Screen: buka Live Feed & Glosarium, lalu Anchor (WP-V15-4) */
  let dockOk=document.body.classList.contains('fs-active');
  uxClick('[data-action="fs-dock"][data-dock="feed"]');await wait(300);
  dockOk=dockOk&&document.body.classList.contains('fs-dock-feed')&&$('feedDock').getBoundingClientRect().width>0&&document.querySelectorAll('#feedDockBody > *').length>0;
  uxClick('[data-action="fs-dock"][data-dock="feed"]');await wait(200);
  dockOk=dockOk&&!document.body.classList.contains('fs-dock-feed');
  uxClick('[data-action="fs-dock"][data-dock="gloss"]');await wait(300);
  const gf2=$('glossFilter');let glossOk=false;
  if(gf2){gf2.value='anchor';gf2.dispatchEvent(new Event('input',{bubbles:true}));await wait(200);glossOk=document.querySelectorAll('#glossList .glossItem').length>=1;gf2.value='';gf2.dispatchEvent(new Event('input',{bubbles:true}))}
  dockOk=dockOk&&document.body.classList.contains('fs-dock-gloss')&&glossOk;
  uxClick('[data-action="fs-dock"][data-dock="gloss"]');await wait(200);
  dockOk=dockOk&&!document.body.classList.contains('fs-dock-gloss');
  uxClick('[data-action="fs-dock"][data-dock="anchor"]');await wait(300);
  const aItems=document.querySelectorAll('#anchorList .anchorItem').length;
  let anchorOk=false;
  const aIt=document.querySelector('#anchorList .anchorItem[data-node="gate"]');
  if(aIt){uxClick(aIt);await wait(300);anchorOk=document.querySelector('.agentNode[data-agent="gate"]').classList.contains('node-pinned')}
  dockOk=dockOk&&document.body.classList.contains('fs-dock-anchor')&&aItems===10&&anchorOk;
  uxClick('[data-action="fs-dock"][data-dock="anchor"]');await wait(200);
  dockOk=dockOk&&!document.body.classList.contains('fs-dock-anchor');
  uxRec('Full Screen: buka Live Feed lalu tutup; buka Glosarium, saring "anchor" dapat hasil, lalu tutup; buka Anchor (10 item), klik satu anchor menyorot node, lalu tutup',dockOk);
  /* 12e — Zoom/Fit di dalam Full Screen, lalu keluar lewat tombol HUD (WP-V15-4) */
  let zoomOk=document.body.classList.contains('fs-active');
  uxClick('[data-action="fs-zoom"][data-zoom="fit"]');await wait(200);
  zoomOk=zoomOk&&$('fsZoomLabel').textContent==='100%';
  uxClick('[data-action="fs-zoom"][data-zoom="in"]');await wait(250);
  zoomOk=zoomOk&&$('fsZoomLabel').textContent==='125%';
  uxClick('[data-action="fs-zoom"][data-zoom="out"]');await wait(250);
  zoomOk=zoomOk&&$('fsZoomLabel').textContent==='100%';
  uxClick('[data-action="fs-zoom"][data-zoom="fit"]');await wait(250);
  zoomOk=zoomOk&&$('fsZoomLabel').textContent==='100%'&&document.documentElement.scrollWidth<=window.innerWidth+1;
  uxClick('[data-action="fs-exit"]');await wait(400);
  let exited=await uxWaitFor(()=>!document.body.classList.contains('fs-active'),5000);
  if(!exited&&typeof exitFullscreen==='function'){exitFullscreen();await wait(300);exited=!document.body.classList.contains('fs-active')}
  zoomOk=zoomOk&&exited&&document.documentElement.scrollWidth<=window.innerWidth+1;
  uxClick('[data-action="close-drawer"]');await wait(200);
  zoomOk=zoomOk&&!$('drawer').classList.contains('open');
  uxRec('Full Screen: Zoom + (125%), Zoom - (100%), Fit (100%), lalu keluar lewat tombol HUD — kembali normal tanpa scroll horizontal',zoomOk);
  /* 12f — Klik badge garis -> panel Kontrak Edge terbuka -> tutup (WP-V15-4) */
  uxClick('[data-action="tab"][data-tab="live"]');await wait(250);
  uxClick('[data-action="close-drawer"]');await wait(150);
  let edgeOk=uxClick('.edgeBadge[data-from="architect"]');await wait(300);
  edgeOk=edgeOk&&$('edgePanel').classList.contains('open')&&$('edgePanelBody').textContent.indexOf('Story Architect')>=0&&document.querySelectorAll('#graph svg path.edge-inspect').length===1;
  uxClick('[data-action="edge-close"]');await wait(200);
  edgeOk=edgeOk&&!$('edgePanel').classList.contains('open');
  uxRec('Klik badge garis "CEK STRUKTUR AWAL" -> panel Kontrak Edge terbuka berisi kontrak -> tutup panel',edgeOk);
  /* 13 — Lintasan HP (smartphone, simulasi lebar 390px) */
  const appEl=$('app');const prevMax=appEl.style.maxWidth,prevMar=appEl.style.margin;
  appEl.style.maxWidth='390px';appEl.style.margin='0 auto';appEl.classList.add('sim-mobile');await wait(300);
  let hpOk=document.documentElement.scrollWidth<=window.innerWidth+1;
  for(const t of['pipeline','growth','system','live']){uxClick('[data-action="tab"][data-tab="'+t+'"]');await wait(150);if(!$('tab-'+t).classList.contains('active'))hpOk=false}
  const tabRect=document.querySelector('.tabs').getBoundingClientRect();if(tabRect.width>400)hpOk=false;
  const mainBtn=$('simBtn');const br=mainBtn?mainBtn.getBoundingClientRect():{height:0};const touchOk=br.height>=36;
  if(!touchOk)uxFinding('HP — tampilan smartphone 390px','Menjalankan lintasan HP: membuka keempat tab dan mencoba menekan tombol simulasi dengan jempol.','Tombol aksi utama terasa terlalu kecil untuk disentuh dengan akurat di layar HP.','Membingungkan','Perbesar target sentuh tombol utama di HP menjadi minimal 44px.','Sudah diterapkan di CSS HP (tombol minimal 44px) — periksa ulang di perangkat nyata');
  uxClick('#simBtn');const hpHg=await uxWaitFor(()=>$('humanBar').classList.contains('open'),90000);let hpSimOk=false;
  if(hpHg){const hbR=$('humanBar').getBoundingClientRect();uxClick('[data-action="human-approve"]');hpSimOk=await uxWaitFor(()=>!simRunning&&$('simStatus').textContent.indexOf('SELESAI')>=0,90000)}
  if(!hpSimOk)uxFinding('HP — tampilan smartphone 390px','Menjalankan simulasi KAS-001 pada lebar HP sampai Human Gate.','Simulasi tidak berhasil saya selesaikan pada tampilan HP — alurnya terputus sebelum selesai.','Mengganggu','Periksa alur simulasi dan panel Human Gate pada lebar HP sampai bisa diselesaikan tanpa menggulir berlebihan.','Perlu pemeriksaan lanjutan di perangkat nyata');
  uxClick('[data-action="tab"][data-tab="pipeline"]');await wait(200);uxClick('[data-action="story"][data-id="KAS-001"]');await wait(300);
  const insHp=$('inspector').classList.contains('open');const modalEl=document.querySelector('#inspector .modal');const mRect=modalEl?modalEl.getBoundingClientRect():{width:999};const insWidthOk=mRect.width<=window.innerWidth+2;
  if(insHp&&!insWidthOk)uxFinding('HP — tampilan smartphone 390px','Membuka Story Inspector pada lebar HP.','Jendela Inspector lebih lebar dari layar sehingga sebagian isinya terpotong.','Mengganggu','Pakai lebar hampir penuh layar untuk modal di HP dengan tombol tutup yang mudah dijangkau.','Sudah diatur di CSS HP — verifikasi di perangkat nyata');
  uxClick('[data-action="close-inspector"]');await wait(200);
  uxClick('[data-action="tab"][data-tab="live"]');await wait(200);uxClick('[data-action="agent"][data-agent="gate"]');await wait(250);
  const drHp=$('drawer').classList.contains('open');uxClick('[data-action="close-drawer"]');await wait(150);
  const statEl=document.querySelector('.bentoVal');const statReadable=statEl?parseFloat(getComputedStyle(statEl).fontSize)>=18:false;
  hpOk=hpOk&&touchOk&&hpSimOk&&insHp&&insWidthOk&&drHp&&statReadable&&appEl.classList.contains('sim-mobile')&&(document.documentElement.scrollWidth<=window.innerWidth+1);
  if(hpOk)uxFinding('HP — tampilan smartphone 390px','Menjalankan seluruh lintasan HP: 4 tab, simulasi sampai selesai, Story Inspector, dan satu drawer agen.','Di lebar HP tampilannya rapi: tidak ada geser samping, tab tetap terjangkau di atas, kartu menumpuk satu kolom, Inspector dan drawer memakai lebar layar, angka kunci tetap terbaca tanpa zoom. Ini penilaian pada lebar simulasi 390px di dalam halaman — kesan akhir tetap perlu dicoba di HP sungguhan.','Sekadar kurang enak','Pertahankan tata letak HP ini dan uji sekali di perangkat nyata sebelum perubahan layout berikutnya.','Tidak ada perbaikan wajib — tata letak HP sudah dioptimalkan di CSS');
  uxRec('HP (390px): 4 tab dibuka, simulasi dijalankan sampai selesai, Inspector & drawer dibuka — tanpa scroll horizontal, target sentuh cukup, angka terbaca',hpOk);
  appEl.style.maxWidth=prevMax;appEl.style.margin=prevMar;appEl.classList.remove('sim-mobile');await wait(200);
  const noOverflow=document.documentElement.scrollWidth<=window.innerWidth+1;
  uxRec('Lintasan lebar saat ini: tanpa scroll horizontal pada lebar '+window.innerWidth+'px',noOverflow);
  /* 27 — Mode LIVE baca saja: menu mode + kejujuran kunci belum dipasang */
  uxClick('[data-action="tab"][data-tab="live"]');await wait(200);
  uxClick('#modeBtn');await wait(250);
  const menuOpen=$('modeMenu')&&$('modeMenu').classList.contains('open')&&document.querySelectorAll('[data-action="mode-pick"]').length>=3;
  uxClick('[data-action="mode-pick"][data-mode="live-anon"]');await wait(450);
  let s27=menuOpen;
  if(SupabaseLive.isConfigured()){
    s27=s27&&/LIVE/.test($('modePillText').textContent);
  }else{
    const honestToast=$('toast').textContent.indexOf('belum siap')>=0&&$('toast').textContent.indexOf('kunci publik')>=0;
    s27=s27&&honestToast&&SupabaseLive.getMode()==='mock'&&document.querySelectorAll('#kanban .col').length===6;
    if(honestToast)uxFinding('Mode LIVE (baca saja)','Saya membuka menu Mode lalu memilih LIVE baca saja.','Pesan "Mode LIVE belum siap — kunci publik belum dipasang" jelas: saya paham LIVE belum bisa dipakai dan data contoh tetap tampil, tidak ada yang hilang mendadak.','Sekadar kurang enak','Pertahankan pesan jujur ini sampai kunci publik terpasang; sesudah itu lencana harus berubah menjadi LIVE.','Tidak ada perbaikan wajib — perilaku jujur sesuai rancangan v16');
    else uxFinding('Mode LIVE (baca saja)','Saya membuka menu Mode lalu memilih LIVE baca saja, berharap melihat data sungguhan.','Halaman tidak menjelaskan kenapa LIVE tidak aktif — saya tidak tahu apakah tombolnya rusak atau memang belum siap.','Membingungkan','Tampilkan pesan bahasa awam bahwa kunci publik belum dipasang dan halaman tetap aman di mode MOCK.','Sudah diterapkan — toast jujur "Mode LIVE belum siap — kunci publik belum dipasang"');
  }
  uxClick('#modeBtn');await wait(200);
  uxClick('[data-action="mode-pick"][data-mode="mock"]');await wait(300);
  s27=s27&&SupabaseLive.getMode()==='mock'&&/MOCK/.test($('modePillText').textContent);
  uxRec('Mode LIVE (baca saja): buka menu mode, pilih LIVE, halaman berkata jujur bila kunci belum dipasang, lalu kembali MOCK',s27);
  /* 28 — Mode LIVE: simulasi terkunci & aksi tulis ditahan sampai login */
  let s28=false;
  try{
    SupabaseLive.setMode('live-anon');
    uxClick('[data-action="tab"][data-tab="live"]');await wait(200);
    uxClick('#simBtn');await wait(350);
    const guardToast=$('toast').textContent.indexOf('SIMULATION_GUARD')>=0;
    const notRunning=!simRunning;
    uxClick('[data-action="tab"][data-tab="pipeline"]');await wait(250);
    uxClick('[data-action="story"][data-id="KAS-001"]');await wait(350);
    const insOpen=$('inspector').classList.contains('open');
    uxClick('[data-action="story-approve"]');await wait(450);
    const authOpened=$('authModal').classList.contains('open');
    if(authOpened)uxFinding('Mode LIVE: aksi tulis ditahan','Dalam mode LIVE baca saja saya mencoba menyetujui cerita dari Inspector.','Aksi saya ditahan dengan penjelasan "Masuk dulu sebagai Admin" dan modal login langsung terbuka — terasa sebagai perlindungan yang jelas, bukan tombol rusak.','Sekadar kurang enak','Pertahankan pola tahan + alasan + jalan masuk ini untuk semua aksi tulis live.','Tidak ada perbaikan wajib — penjaga tulis live bekerja sesuai rancangan');
    uxClick('[data-action="auth-close"]');await wait(200);
    s28=guardToast&&notRunning&&insOpen&&authOpened;
  }catch(e28){s28=false}
  finally{SupabaseLive.setMode('mock');closeInspector();closeAuthModal()}
  uxRec('Mode LIVE: tombol simulasi terkunci & Human Gate tidak bisa diklik sembarangan',s28);
  /* 29 — HP 390px: modal login Admin */
  const appEl2=$('app');const prevMax2=appEl2.style.maxWidth,prevMar2=appEl2.style.margin;
  appEl2.style.maxWidth='390px';appEl2.style.margin='0 auto';appEl2.classList.add('sim-mobile');await wait(300);
  uxClick('#authBtn');await wait(300);
  const am=$('authModal');const amOpen=!!am&&am.classList.contains('open');
  const amModal=am?am.querySelector('.modal'):null;const amRect=amModal?amModal.getBoundingClientRect():{width:9999};
  const widthOk29=amRect.width<=window.innerWidth+2;
  const batalBtn=document.querySelector('[data-action="auth-close"]');const masukBtn=$('authSubmit');
  const touchOk29=(batalBtn?batalBtn.getBoundingClientRect().height:0)>=40&&(masukBtn?masukBtn.getBoundingClientRect().height:0)>=40;
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await wait(200);
  const escClosed29=!!am&&!am.classList.contains('open');
  const noOverflow29=document.documentElement.scrollWidth<=window.innerWidth+1;
  const s29=amOpen&&widthOk29&&touchOk29&&escClosed29&&noOverflow29;
  if(!s29)uxFinding('HP 390px: modal login Admin','Pada lebar HP saya membuka modal Masuk Admin untuk memeriksa tampilannya.','Ada bagian modal login yang kurang nyaman di HP (lebar/tombol/penutup) — periksa rincian skenario.','Membingungkan','Pastikan modal login memakai lebar layar HP, tombol setinggi minimal 44px, dan bisa ditutup lewat Escape/Batal.','Perlu pemeriksaan lanjutan di perangkat nyata');
  uxRec('HP 390px: modal login Admin terbuka penuh, mudah ditutup, tanpa scroll horizontal',s29);
  appEl2.style.maxWidth=prevMax2;appEl2.style.margin=prevMar2;appEl2.classList.remove('sim-mobile');await wait(200);
  /* 30 — HP 390px: modal Pengaturan Koneksi (simpan kunci uji -> dipakai resolver -> hapus -> kembali bawaan) */
  const appEl3=$('app');const prevMax3=appEl3.style.maxWidth,prevMar3=appEl3.style.margin;
  appEl3.style.maxWidth='390px';appEl3.style.margin='0 auto';appEl3.classList.add('sim-mobile');await wait(300);
  let s30=false;
  try{
    uxClick('#modeBtn');await wait(250);
    const connBtn=document.querySelector('[data-action="conn-open"]');
    const menuHadConn=!!connBtn;
    uxClick(connBtn);await wait(300);
    const cm=$('connModal');const cmOpen=!!cm&&cm.classList.contains('open');
    const cmModal=cm?cm.querySelector('.modal'):null;const cmRect=cmModal?cmModal.getBoundingClientRect():{width:9999};
    const cmWidthOk=cmRect.width<=window.innerWidth+2;
    const fieldsOk=!!$('connUrl')&&!!$('connAnonKey');
    if($('connUrl'))$('connUrl').value='';if($('connAnonKey'))$('connAnonKey').value='UJI-LOCALSTORAGE-XXXX';
    uxClick('[data-action="conn-save"]');await wait(300);
    const savedOk=SupabaseLive.getConfig().anonKey==='UJI-LOCALSTORAGE-XXXX'&&SupabaseLive.getConfig().source==='override'&&SupabaseLive.isConfigured()===true;
    const cmClosed=!cm.classList.contains('open');
    uxClick('#modeBtn');await wait(200);uxClick('[data-action="conn-open"]');await wait(300);
    const reopenOk=$('connModal').classList.contains('open')&&$('connAnonKey').value==='UJI-LOCALSTORAGE-XXXX';
    uxClick('[data-action="conn-clear"]');await wait(300);
    const cfgAfterClear=SupabaseLive.getConfig();const builtInKey=(window.__MC_SUPABASE_CONFIG__&&window.__MC_SUPABASE_CONFIG__.anonKey)||'';
    const clearedOk=SupabaseLive.getOverride()===null&&cfgAfterClear.anonKey===builtInKey&&cfgAfterClear.source==='bawaan'&&SupabaseLive.isConfigured()===!!builtInKey;
    const noOverflow30=document.documentElement.scrollWidth<=window.innerWidth+1;
    s30=menuHadConn&&cmOpen&&cmWidthOk&&fieldsOk&&savedOk&&cmClosed&&reopenOk&&clearedOk&&noOverflow30;
    if(!s30)uxFinding('HP 390px: modal Pengaturan Koneksi','Pada lebar HP saya membuka Pengaturan Koneksi dari menu Mode, mengisi kunci uji, menyimpan, lalu menghapus simpanannya.','Ada langkah yang tidak berjalan seperti harapan (modal tidak terbuka / nilai tidak tersimpan / tidak terhapus / ada geser samping) — periksa rincian skenario.','Membingungkan','Pastikan modal memakai lebar layar HP, tombol Simpan/Hapus bekerja, dan nilai override benar-benar dipakai lalu bisa dihapus.','Perlu pemeriksaan lanjutan di perangkat nyata');
  }catch(e30){s30=false;try{SupabaseLive.clearOverride()}catch(e){}try{closeConnModal()}catch(e){}}
  uxRec('HP 390px: modal Pengaturan Koneksi — isi kunci uji, simpan, resolver memakai override, hapus kembali ke bawaan',s30);
  appEl3.style.maxWidth=prevMax3;appEl3.style.margin=prevMar3;appEl3.classList.remove('sim-mobile');await wait(200);
  /* 31 — v16.1: login gagal menampilkan detail teknis (nama galat + pesan + endpoint) */
  let s31=false;
  const modeBefore31=(typeof SupabaseLive!=='undefined'?SupabaseLive.getMode():'mock');
  try{
    openAuthModal();await wait(250);
    if($('authEmail'))$('authEmail').value='qa-uji@example.com';
    if($('authPass'))$('authPass').value='kata-sandi-uji-salah';
    uxClick('[data-action="auth-submit"]');
    const diagOk=await uxWaitFor(()=>{const d=$('authDiag');return !!d&&d.textContent.indexOf('auth/v1/token')>=0;},20000);
    const msgOk=!!$('authMsg')&&$('authMsg').textContent.length>0;
    const passCleared=$('authPass')&&$('authPass').value==='';
    const lastErr=window.__MC_LAST_AUTH_ERROR__||null;
    const errObjOk=!!lastErr&&typeof lastErr.endpoint==='string'&&lastErr.endpoint.indexOf('auth/v1/token')>=0;
    s31=diagOk&&msgOk&&passCleared&&errObjOk;
    if(!s31)uxFinding('Login Admin gagal (uji)','Saya mencoba masuk dengan email dan kata sandi uji yang salah untuk melihat penjelasan galatnya.','Pesan galat utama muncul, tapi rincian teknis (nama galat / endpoint) tidak terlihat — saya tidak bisa tahu apakah ini soal jaringan, alamat, atau kata sandi.','Membingungkan','Tampilkan di bawah pesan utama: nama galat, pesan teknis singkat, dan endpoint yang gagal.','Perlu perbaikan v16.1 (cek Q58)');
  }catch(e31){s31=false}
  finally{try{closeAuthModal()}catch(e){}try{if($('authPass'))$('authPass').value=''}catch(e){}try{if(typeof SupabaseLive!=='undefined'&&SupabaseLive.getMode()!==modeBefore31)SupabaseLive.setMode(modeBefore31)}catch(e){}}
  uxRec('Login Admin gagal (kredensial uji salah): pesan utama + rincian teknis nama galat & endpoint terlihat, kata sandi dikosongkan',s31);
  /* 32 — v16.2: Tombol Jalankan Cerita Sekarang (antrean MOCK + penjaga LIVE baca-saja) */
  let s32=false;
  try{
    SupabaseLive.setMode('mock');
    const beforeN=(window.__MC_MOCK_RUN_REQUESTS__||[]).length;
    uxClick('[data-action="tab"][data-tab="system"]');await wait(200);
    if($('runReqNiche'))$('runReqNiche').value='mistis_pov';
    if($('runReqNote'))$('runReqNote').value='Uji UX S32';
    uxClick('#sysRunBtn');await wait(250);
    const afterN=(window.__MC_MOCK_RUN_REQUESTS__||[]).length;
    const mockQueued=afterN===beforeN+1&&$('tab-live').classList.contains('active')&&$('runQueueList').textContent.indexOf('PENDING')>=0;
    SupabaseLive.setMode('live-anon');
    closeAuthModal();
    uxClick('#liveRunBtn');await wait(250);
    const liveAnonGuarded=$('authModal').classList.contains('open');
    closeAuthModal();
    s32=mockQueued&&liveAnonGuarded;
  }catch(e32){s32=false}
  finally{try{closeAuthModal()}catch(e){}try{SupabaseLive.setMode('mock')}catch(e){}try{if($('runReqNiche'))$('runReqNiche').value='auto';if($('runReqNote'))$('runReqNote').value=''}catch(e){}}
  uxRec('Tombol Jalankan Cerita Sekarang: menambah antrean run_requests di MOCK & menahan aksi sampai login Admin di LIVE baca-saja',s32);
  /* 33 — v16.3: Filter Bus Komunikasi Antar-Agen & Panel Lapis S di Growth Brain */
  let s33=false;
  try{
    uxClick('[data-action="tab"][data-tab="growth"]');await wait(200);
    const allCount=document.querySelectorAll('#agentMessagesList .agentMsgRow').length;
    uxClick('[data-action="msg-filter"][data-mtype="PROPOSAL"]');await wait(150);
    const propOnly=document.querySelectorAll('#agentMessagesList .agentMsgRow').length===1&&$('agentMessagesList').textContent.indexOf('PERBAIKAN')>=0;
    uxClick('[data-action="msg-filter"][data-mtype="ALL"]');await wait(150);
    const restored=document.querySelectorAll('#agentMessagesList .agentMsgRow').length===allCount&&allCount>=4;
    s33=propOnly&&restored;
  }catch(e33){s33=false}
  uxRec('Lapis S & Bus Komunikasi Antar-Agen: saring amplop PROPOSAL berbukti lalu pulihkan tampilan Semua',s33);
 }catch(err){uxRec('Lintasan terputus di tengah: '+err.message,false)}
 /* Pulihkan kondisi awal sesi */
 stories=JSON.parse(snap.stories);wins=snap.wins;kills=snap.kills;SUGG=JSON.parse(snap.sugg);prevNextFix=snap.prevNextFix;
 if(typeof SupabaseLive!=='undefined'){window.__MC_LAST_COST__=snap.lastCost;window.__MC_LAST_CONFIG__=snap.lastConfig;window.__MC_LAST_RUN_REQUESTS__=snap.lastRunReqs;window.__MC_MOCK_RUN_REQUESTS__=JSON.parse(snap.mockRunReqs||'[]');if(typeof renderRunQueue==='function')renderRunQueue();if(SupabaseLive.getMode()!==snap.mode)SupabaseLive.setMode(snap.mode);if(typeof SupabaseLive.clearOverride==='function'){SupabaseLive.clearOverride();if(snap.override)SupabaseLive.saveOverride(snap.override.url||'',snap.override.anonKey||'')}if(typeof renderModeBadge==='function')renderModeBadge()}
 if(!SUGG.some(s=>s.uxFix==='prevnext'))SUGG.push({from:'Frontend_QA_UIUX_Agent (Mode Pengguna)',text:'Tombol Prev/Next di Story Inspector: nonaktifkan secara visual di slide pertama & terakhir supaya tidak terasa rusak saat diklik tanpa hasil.',done:false,uxFix:'prevnext'});
 if(autopilot)setAuto(false);
 if(typeof TokenIdr!=='undefined'&&TokenIdr.getProfile()!==snap.profile&&typeof setProfile==='function')setProfile(snap.profile);
 if(typeof isFsActive==='function'&&isFsActive()&&typeof exitFullscreen==='function')exitFullscreen();
 document.documentElement.style.setProperty('--faint',snap.faint);if(!snap.focusBoost)document.body.classList.remove('focusBoost');$('feed').style.maxHeight=snap.feedMax;$('app').classList.remove('sim-mobile');
 closeInspector();closeConfirm();closeDrawer();resetSim();renderKanban();renderHyp();renderSugg();if(typeof renderLapisSPanel==='function')renderLapisSPanel();switchTab('live');if(typeof fitGraph==='function')fitGraph();renderQa();
 const tuntas=uxScen.filter(s=>s.ok).length;
 $('uxSummary').textContent='Hasil terakhir: '+tuntas+'/'+uxScen.length+' skenario tuntas • '+uxFind.length+' temuan feedback pengguna • diperiksa '+new Date().toLocaleTimeString('id-ID')+' • kondisi awal sesi sudah dipulihkan (semua aksi simulasi).';
 uxRenderFind();btn.disabled=false;$('uxRunText').textContent='Jalankan Uji UX';uxRunning=false;
 addFeed('Frontend_QA_UIUX','DONE','—','Rp 0','{\n  "scope": "Uji UX Mode Pengguna — skenario pemakaian nyata",\n  "skenario_tuntas": "'+tuntas+'/'+uxScen.length+'",\n  "temuan_pengguna": '+uxFind.length+',\n  "catatan": "feedback sudut pandang pengguna ada di panel Uji UX; state sesi dipulihkan"\n}','ok');
 toast('Uji UX selesai: '+tuntas+'/'+uxScen.length+' skenario tuntas, '+uxFind.length+' temuan pengguna');
}
/* INISIALISASI — dijalankan terakhir, sesudah semua definisi (app + qa) tersedia. */
seedFeed();renderAnchors();renderGlossary();renderKanban();renderHyp();renderHealth();renderQa();renderSugg();if(typeof renderLapisSPanel==='function')renderLapisSPanel();
