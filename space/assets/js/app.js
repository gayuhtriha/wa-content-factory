/* js/app.js — Logika aplikasi Space Mission Control v13: render panel, drawer, kanban,
   Story Inspector, Growth Brain, System Control, simulasi run, dan ikatan event terpusat. */
"use strict";
window.__MC_MODULES__=window.__MC_MODULES__||[];window.__MC_MODULES__.push('app');
function renderAnchors(){const lock='<svg class="ic" viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';$('anchorList').innerHTML=ANCHORS.map(a=>'<div class="anchorItem" data-action="highlight-node" data-node="'+(ANCHOR_NODE[a[0]]||'')+'" title="Klik: sorot node penegak anchor ini di graph">'+lock+'<span class="aId">'+a[0]+'</span><div><b>'+a[1]+'</b> — <span>'+a[2]+'</span><div class="anchorPlain">'+a[3]+'</div></div></div>').join('')}
function renderGlossary(f){const el=$('glossList');if(!el)return;const q=(f||'').toLowerCase();const list=GLOSSARY.filter(g=>!q||(g[0]+' '+g[1]).toLowerCase().indexOf(q)>=0);el.innerHTML=list.map(g=>'<div class="glossItem"><b>'+g[0]+'</b><span>'+g[1]+'</span>'+(GLOSS_NODE[g[0]]?'<button class="glossJump" data-action="highlight-node" data-node="'+GLOSS_NODE[g[0]]+'">Sorot node terkait: '+(AGENT_CLEAN[GLOSS_NODE[g[0]]]||GLOSS_NODE[g[0]])+'</button>':'')+'</div>').join('')||'<p style="font-size:12.5px;color:var(--muted)">Tidak ada istilah yang cocok dengan saringan.</p>';const c=$('glossCount');if(c)c.textContent=list.length+' ISTILAH'}
const $=id=>document.getElementById(id);
const ICON_EDIT='<svg class="ic sm" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';
const ICON_TRASH='<svg class="ic sm" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';

let toastTimer=null;
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3400)}
function switchTab(id){document.querySelectorAll('.tabBtn').forEach(b=>b.classList.toggle('active',b.dataset.tab===id));document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'));const sec=$('tab-'+id);if(sec)sec.classList.add('active');window.scrollTo({top:0,behavior:'smooth'})}
/* FEED */
function addFeed(agent,status,dur,cost,payload,cls){feedN++;const f=$('feed');const d=document.createElement('details');d.className='feedItem';if(feedN<=2)d.open=true;d.innerHTML='<summary><span><span class="tag '+cls+'">'+status+'</span> <b>'+agent+'</b></span><span style="color:var(--muted);font-size:11px">'+new Date().toLocaleTimeString('id-ID')+' • '+dur+' • '+cost+'</span></summary><pre></pre>';d.querySelector('pre').textContent=payload;f.prepend(d)}
function seedFeed(){addFeed('Growth_Analyst','DONE','1.6s',sumCall(['growth']),'{\n  "growth_memory": "v13 → v14",\n  "new_winning_hypothesis": "Hook jangan-dibales di slide 9 + titik potong berbasis beat",\n  "portfolio": {"proven":70,"adjacent":20,"wild":10}\n}','ok');addFeed('Social_Media_Officer','HOLD','—','Rp 0','{\n  "story_id": "KAS-001",\n  "reason": "autopilot_enabled=false (Mode Kalibrasi)",\n  "next": "Menunggu approval admin di Pipeline"\n}','run');addFeed('Renderer','DONE','8.1s','Rp 0','{\n  "story_id": "KAS-001",\n  "files": ["kas001_s1_4x5.jpg","kas001_s1_9x16.jpg","… total 20 file (10 slide inti x 2 viewport native)"],\n  "contact": "Dito Divisi Ops", "theme": "Android dark"\n}','ok');addFeed('Frontend_QA_UIUX','DONE','2.3s','Rp 0','{\n  "scope": "Baseline uji fungsi Space (agen pendukung, di luar inti)",\n  "hasil": "semua aksi data-action PASS",\n  "onclick_inline": 0, "emoji_ui": 0,\n  "catatan": "regresi wajib setiap ada perubahan frontend"\n}','ok')}
/* DRAWER */
function openDrawer(k){const a=AGENTS[k];if(!a)return;currentDrawerAgent=k;const clean=AGENT_CLEAN[k]||a.name;$('dTitle').textContent=(a.name.indexOf(clean)===0)?a.name:clean+' — '+a.name;$('dStatus').textContent=a.status;const dm=$('dMeta');if(dm)dm.textContent='ID teknis: '+k+' • ID graph: '+(AGENT_GRAPH_ID[k]||k);const cb=$('dCenterBtn');if(cb)cb.setAttribute('data-node',k);const us=agentUsageSummary(k);const prof=TokenIdr.getProfile();const du=$('dUsage');if(du){const durM=a.status.match(/(\d+(?:[.,]\d+)?)\s*s\b/);du.innerHTML='<div style="background:var(--inset);border:1px solid var(--line);border-radius:10px;padding:12px 13px;font-size:12.5px;line-height:1.65"><div><b>Durasi terakhir:</b> '+(durM?durM[0]:'tidak tercatat di status')+'</div><div style="margin-top:4px"><b>Token per pass:</b> masuk '+TokenIdr.formatTokens(us.tin)+' • keluar '+TokenIdr.formatTokens(us.tout)+(us.img?' • gambar '+us.img:'')+(us.keys.length?'':' — tanpa panggilan model (kode deterministik / manusia / router)')+'</div><div style="margin-top:4px"><b>Estimasi biaya per pass:</b> SIMULASI '+TokenIdr.formatIdrMicro(us.sim)+(prof==='SIMULASI'?' <span class="tag ok">PROFIL AKTIF</span>':'')+' • PRODUKSI '+TokenIdr.formatIdrMicro(us.prod)+(prof==='PRODUKSI'?' <span class="tag ok">PROFIL AKTIF</span>':'')+'</div><div style="margin-top:4px;color:var(--muted)">Dihitung token-idr.js dari pemakaian tipikal per panggilan (AGENT_USAGE token-idr) pada kurs Rp '+TokenIdr.formatTokens(TokenIdr.getFxRate())+'; profil SIMULASI efektif Rp 0 (free tier).</div></div>'}
const g=GRAPH_INFO[k];$('dGraph').innerHTML=g?'<div style="background:var(--inset);border:1px solid var(--line);border-radius:10px;padding:12px 13px;font-size:12.5px;line-height:1.6"><div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center"><span class="tag ok">'+g.role+'</span><span style="color:var(--muted)">'+g.type+'</span></div><div style="margin-top:9px"><b>Edge masuk</b> <span style="color:var(--muted)">— klik kartu untuk lompat ke node sumber:</span><div style="margin-top:6px">'+drawerEdgeList(g.inn,k)+'</div></div><div style="margin-top:7px"><b>Edge keluar</b> <span style="color:var(--muted)">— klik kartu untuk lompat ke node tujuan:</span><div style="margin-top:6px">'+drawerEdgeList(g.out,k)+'</div></div></div>':'';const ei=$('dEdgeInfo');if(ei)ei.innerHTML='';const mi=(typeof MODEL_INFO!=='undefined')?MODEL_INFO[k]:null;$('dModel').innerHTML=mi?'<h4 style="margin:18px 0 8px">Rute Model AI</h4><div style="background:var(--inset);border:1px solid var(--line);border-radius:10px;padding:12px 13px;font-size:12.5px;line-height:1.6"><div><b>Model:</b> '+mi.model+'</div><div style="margin-top:5px"><b>Tugas model:</b> '+mi.job+'</div>'+(mi.note?'<div style="margin-top:6px;color:var(--muted)">'+mi.note+'</div>':'')+'</div>':'';$('dPrompt').textContent=a.prompt;$('dHistory').innerHTML=a.hist.map(h=>'<div class="histItem"><b>'+h[1]+'</b> — '+h[2]+'<div><small>'+h[0]+'</small></div></div>').join('');$('drawer').classList.add('open');document.body.classList.add('drawer-open');pinNode(k);if(document.body.classList.contains('fs-active')){fitGraph();centerNode(k)}if(typeof syncDockBtns==='function')syncDockBtns()}
function closeDrawer(){$('drawer').classList.remove('open');document.body.classList.remove('drawer-open');if(document.body.classList.contains('fs-active'))fitGraph();if(typeof syncDockBtns==='function')syncDockBtns()}
/* KANBAN */
function scoreCls(q){return q>=85?'':q>=60?'mid':'low'}
function renderKanban(){const genre=window.__kanbanGenre||'all';const q=(window.__kanbanQuery||'').toLowerCase();$('kanban').innerHTML=COLS.map((c,ci)=>{const items=stories.filter(st=>st.col===c&&(genre==='all'||(STORY_GENRE[st.id]||'mistis')===genre)&&(!q||(st.id+' '+st.title+' '+st.niche).toLowerCase().indexOf(q)>=0));const note=c==='Failed DLQ'?'<p class="colNote">DLQ = tempat parkir cerita gagal berulang kali. Tidak lanjut sendiri — hanya bisa dihidupkan lagi lewat keputusanmu di Human Gate.</p>':(c==='Pending Approval'?'<p class="colNote">Menunggu persetujuanmu sebelum boleh terjadwal terbit.</p>':'');return '<div class="col'+(ci===(window.__kanbanCol||0)?' col-show':'')+'" data-col="'+c+'"><h4>'+c+'<span>'+items.length+'</span></h4>'+note+(items.map(st=>'<button class="storyCard" data-action="story" data-id="'+st.id+'"><span>'+st.id+' • '+st.niche+' • '+(STORY_GENRE_LABEL[STORY_GENRE[st.id]||'mistis'])+'</span><b>'+st.title+'</b>'+(st.qc?'<div class="scoreBar"><i class="'+scoreCls(st.qc)+'" style="width:'+st.qc+'%"></i></div><span>QC '+st.qc+'/100</span>':'<span>QC belum dinilai</span>')+'<span class="tokenBadge">'+storyTokenBadge(st.id)+'</span></button>').join('')||'<p style="color:var(--muted);font-size:12px;margin:2px 0">Kosong</p>')+'</div>'}).join('');$('statStories').textContent=stories.length;const cp=$('colPicker');if(cp)cp.innerHTML=COLS.map((c,ci)=>'<button class="gfBtn'+(ci===(window.__kanbanCol||0)?' active':'')+'" data-action="col-pick" data-col-idx="'+ci+'">'+c+'</button>').join('');const kb=$('kanbanTokenBadge');if(kb){let tt=0,ti=0,to=0;Object.keys(STORY_TOKEN_USAGE).forEach(id=>{const sc=storyCostCalc(id);tt+=sc.cost;ti+=sc.tin;to+=sc.tout});kb.textContent='Total token cerita terdata: masuk '+TokenIdr.formatTokens(ti)+' • keluar '+TokenIdr.formatTokens(to)+' • biaya '+TokenIdr.formatIdrMicro(tt)+' (profil '+TokenIdr.getProfile()+')'}}
function openInspector(id){curStory=stories.find(s=>s.id===id)||stories[0];curSlide=0;curPart=1;syncPartUi();$('insTitle').textContent=curStory.id+' — '+curStory.title+(curStory.id==='KAS-001'?' • Part 1':'');$('insMeta').textContent=curStory.id==='KAS-001'?'Niche: '+curStory.niche+' • Status: '+curStory.col+' • 10 slide inti (56 pesan) • IG 4:5 memuat slide ekstensi • Render: JPG native 4:5 (1080x1350) + 9:16 (1080x1920) via renderer/ Node.js (simulasi tampilan render asli)':'Niche: '+curStory.niche+' • Status: '+curStory.col+' • Render: JPG native 4:5 + 9:16 via renderer/ Node.js (simulasi tampilan render asli)';$('captionText').textContent='Jam 23.47, lift B kebuka sendiri… dan ada yang chat pakai nomor Dito. Part 2 tayang di slot berikutnya: siapa yang mengetik dengan gaya formal dari dalam lift — dan sepatu basah siapa di pantulan kaca itu. #ceritahoror #mistis #satpam #chatstory';$('firstComment').textContent='Cerita fiksi untuk hiburan. Ada yang pernah jaga malam sendirian? Ceritain di komen — yang paling seram dibikin jadi episode berikutnya.';$('revNotes').textContent=curStory.id==='KAS-001'?'Putaran 1: REJECTED — total 58 (< 85) DAN sub-gerbang Hook & Cliffhanger 9/20 (≤ 10 = ditolak): potongan v1 berhenti sebelum reveal, cerita belum sampai ke fakta barunya. Quality_Gate mengembalikan revision_notes per message_id ke Chat_Writer_Agent: [S1-M2] kalimat terlalu lengkap & formal — pendekkan, pakai bahasa lisan; [S2-M3] balasan terlalu bersih — tambah typo ringan terkontrol; [S4-M4] bubble terlalu panjang — pecah jadi dua bubble; [TITIK POTONG] geser potongan ke setelah reveal — sisipkan eskalasi (suara kursi, pintu pantry, nada dering, desakan jujur) lalu potong di slide 10 sebelum konsekuensi. Hasil revisi v2: Bau AI 62 → 12, total QC 58 → 91 → APPROVED (≥ 85), hook_qc 9 → 17/20 (≥ 15 lolos).':'Belum ada revision_notes — naskah ini belum melewati Quality_Gate atau lolos tanpa revisi.';const qd=QC_DETAIL[curStory.id];if(qd){$('qcScores').innerHTML=[['Bau AI — bau terdeteksi '+qd.bauRaw+'/100 (rendah = baik) → skor kebersihan',qd.bauScore,qd.bauScore+' / 100'],['Logika HP (jam, online, baterai)',qd.logika,qd.logika+' / 100 — konsisten'],['Retensi / Hook',qd.retensi,qd.retensi+' / 100 — cliffhanger kuat']].map(r=>'<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px;gap:10px"><span>'+r[0]+'</span><b style="white-space:nowrap">'+r[2]+'</b></div><div class="scoreBar"><i style="width:'+r[1]+'%"></i></div></div>').join('')+'<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px;gap:10px"><span>Sub-gerbang Hook &amp; Cliffhanger — checklist 10 item (terpisah dari total)</span><b style="white-space:nowrap">'+qd.hook_qc+' / '+qd.hookMax+' — lolos (≥ 15)</b></div><div class="scoreBar"><i style="width:'+(qd.hook_qc/qd.hookMax*100)+'%"></i></div><div style="font-size:12px;color:var(--muted);margin-top:5px;line-height:1.55">Ambang: ≥ 15 lolos • 11–14 revisi titik potong • ≤ 10 ditolak • tanpa reveal = tolak mutlak. Titik potong: setelah fakta baru (reveal), sebelum konsekuensi.</div><div class="plainNote"><b>Bahasa awam — hook_qc:</b> nilai seberapa kuat akhir cerita membuat penonton penasaran menunggu lanjutannya. 17 dari 20 berarti akhir ceritanya sudah cukup menggantung dan terbukti ada fakta baru sebelum cerita berhenti.</div></div>'+'<div style="background:rgba(53,196,141,.1);border:1px solid rgba(53,196,141,.4);border-radius:10px;padding:12px;font-size:13px;line-height:1.6"><b>Total Quality Gate: '+qd.total+' / 100 — APPROVED</b><br><span style="color:var(--muted)">Rata-rata ('+qd.bauScore+' + '+qd.logika+' + '+qd.retensi+') / 3 = '+qd.total+' • Ambang lulus ≥ 85 • Hook '+qd.hook_qc+'/20 lolos sub-gerbang</span></div>'}else{const qc=curStory.qc;$('qcScores').innerHTML=qc?'<div style="font-size:13px;line-height:1.6"><b>Total QC: '+qc+' / 100</b> — '+(qc>=85?'<span style="color:var(--accent-text)">APPROVED (≥ 85)</span>':'<span style="color:var(--red-text)">Di bawah ambang 85 — REJECTED / belum lolos</span>')+'</div>':'<p style="color:var(--muted);font-size:13px;margin:0">QC belum dinilai — naskah belum melewati Quality_Gate.</p>'}$('jsonView').textContent=JSON.stringify({story_id:curStory.id,title:curStory.title,part:1,niche:curStory.niche,contact:"Dito Divisi Ops",theme:"whatsapp_android_dark",slide_rule:{inti_tiktok:"8–12 (default 9–10, plafon 13)",instagram:"10–14 via ig_extension",jumlah_part:"= jumlah reveal",titik_potong:"berbasis beat — setelah fakta baru, sebelum konsekuensi"},slides:SLIDES.map((s,i)=>({slide:i+1,beat:SLIDE_BEATS[i],contains_reveal:(i+1)===SLIDE_REVEAL,messages:s.map(m=>({from:m.w==="in"?"Dito Divisi Ops":"me",text:m.t,time:m.time}))}))},null,2);setRatio('45');renderSlide();renderBeatPanel();renderStoryCost();renderQcWeights();$('inspector').classList.add('open')}
function closeInspector(){$('inspector').classList.remove('open')}
function curSlides(){if(curStory&&curStory.id==='KAS-001'&&curPart===2)return curRatio==='916'?SLIDES_P2_916:SLIDES_P2_45;return SLIDES}
function curBeats(){if(curStory&&curStory.id==='KAS-001'&&curPart===2)return curRatio==='916'?SLIDE_BEATS_P2:SLIDE_BEATS_P2_45;return SLIDE_BEATS}
function bubbleHtml(m){if(m.vn){const bars=[9,14,19,12,21,16,10,18,13,20,11,15,8,17].map(h=>'<i style="height:'+h+'px"></i>').join('');return '<div class="bubble '+m.w+' vnBubble"><button class="vnPlay" data-action="vn-play" aria-label="Putar pesan suara"><svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg></button><span class="vnWave">'+bars+'</span><small style="margin:0">'+m.dur+'</small></div>'}return '<div class="bubble '+m.w+'">'+m.t+'<small>'+m.time+(m.w==='out'?TICK:'')+'</small></div>'}
function renderSlide(){const area=$('chatArea');const DS=curSlides();const msgs=DS[curSlide]||[];let html='';if(DS===SLIDES&&curSlide===0){html='<div class="dateChip">KEMARIN</div>'+msgs.slice(0,4).map(bubbleHtml).join('')+'<div class="dateChip">HARI INI</div>'+msgs.slice(4).map(bubbleHtml).join('')}else{html='<div class="dateChip">HARI INI</div>'+msgs.map(bubbleHtml).join('')}area.innerHTML=html;const isExt=curPart===2&&curRatio==='45'&&IG_EXT_SLIDES_45.indexOf(curSlide+1)>=0;const note=$('igExtNote');if(note)note.style.display=isExt?'block':'none';$('slideLabel').textContent='Slide '+(curSlide+1)+' / '+DS.length+' — '+curBeats()[curSlide]+(isExt?' • EKSTENSI IG':'');$('dots').innerHTML=DS.map((_,i)=>'<i class="'+(i===curSlide?'on':'')+'"></i>').join('');const pb=document.querySelector('[data-action="prev-slide"]'),nb=document.querySelector('[data-action="next-slide"]');if(pb&&nb){if(prevNextFix){pb.disabled=(curSlide===0);nb.disabled=(curSlide===DS.length-1)}else{pb.disabled=false;nb.disabled=false}}renderBeatPanel()}
function changeSlide(d){const DS=curSlides();curSlide=Math.max(0,Math.min(DS.length-1,curSlide+d));renderSlide()}
function setRatio(r){curRatio=r;const p=$('phone');p.className='phone ratio'+r;$('ratio45').classList.toggle('active',r==='45');$('ratio916').classList.toggle('active',r==='916');$('waStatus').textContent=r==='916'?'online • TikTok 9:16 (1080×1920)':'online • IG 4:5 (1080×1350)';if(curPart===2){const DS=curSlides();if(curSlide>=DS.length)curSlide=DS.length-1;renderSlide()}}
function toggleJson(){const j=$('jsonView');j.style.display=j.style.display==='none'?'block':'none'}
async function storyAction(a){
  if(RpcClient.isLiveMode()){
    if(await guardLiveWrite())return;
    const story=curStory;
    if(!story||!story.uuid||story.status!=='pending_human'){toast('Cerita ini statusnya '+((story&&story.status)||'tidak dikenal')+' — hanya cerita Menunggu Persetujuan yang bisa diputuskan di sini');return}
    const decision=(a==='approve')?'approved':'rejected';
    const note=(a==='dlq')?'DLQ manual dari Inspector':null;
    toast('Mengirim keputusan ke database…');closeInspector();
    try{
      await RpcClient.rpcHumanGateDecision({story_uuid:story.uuid,decision:decision,note:note},{params:{p_story_id:story.uuid,p_decision:decision,p_note:note}});
      toast(story.id+(decision==='approved'?' disetujui — status di database: scheduled':' ditolak — status di database: failed_dlq'));
      await SupabaseLive.refreshLiveData();switchTab('pipeline');
    }catch(e){toast('Gagal mengirim keputusan: '+pesanAwam(e));openInspector(story.id)}
    return;
  }
  try{assertSimulationAllowed('aksi cerita simulasi')}catch(e){toast(e.message);return}if(a==='approve'){curStory.col='Scheduled/Published';toast(curStory.id+' disetujui — Ready to Publish (simulasi)')}if(a==='reject'){curStory.col='Writing & QC';retries++;$('retryCount').textContent=retries;toast(curStory.id+' dikembalikan ke Chat_Writer untuk revisi')}if(a==='dlq'){curStory.col='Failed DLQ';toast(curStory.id+' dipindahkan ke Failed DLQ')}renderKanban();closeInspector();switchTab('pipeline')}
/* GROWTH */
function renderHyp(){const mk=(arr,cls)=>arr.map((t,i)=>'<div class="hyp '+cls+'"><div class="hypText" id="hyp-'+cls+'-'+i+'"></div><div class="hypBtns"><button class="btn" data-action="edit-hyp" data-kind="'+cls+'" data-idx="'+i+'">'+ICON_EDIT+'Edit</button><button class="btn danger" data-action="del-hyp" data-kind="'+cls+'" data-idx="'+i+'">'+ICON_TRASH+'Hapus</button></div></div>').join('');$('winList').innerHTML=mk(wins,'win');$('killList').innerHTML=mk(kills,'kill');wins.forEach((t,i)=>{$('hyp-win-'+i).textContent=t});kills.forEach((t,i)=>{$('hyp-kill-'+i).textContent=t})}
function editHyp(cls,i){const arr=cls==='win'?wins:kills;const el=$('hyp-'+cls+'-'+i);el.innerHTML='';const ta=document.createElement('textarea');ta.id='ta-'+cls+'-'+i;ta.value=arr[i];el.appendChild(ta);const b=document.createElement('button');b.className='btn primary';b.style.marginTop='6px';b.textContent='Simpan';b.setAttribute('data-action','save-hyp');b.setAttribute('data-kind',cls);b.setAttribute('data-idx',i);el.appendChild(b);ta.focus()}
async function liveGrowthSync(mut){
  const prevW=wins.slice(),prevK=kills.slice();
  mut();renderHyp();
  const payload={winning_hypotheses:wins.slice(),kill_list:kills.slice(),last_analyzed_at:new Date().toISOString()};
  try{
    await RpcClient.rpcManageGrowthMemory({action:'update',payload:payload},{params:{p_action:'update',p_id:null,p_payload:payload}});
    if(window.__MC_LAST_GROWTH__){window.__MC_LAST_GROWTH__.winning_hypotheses=wins.slice();window.__MC_LAST_GROWTH__.kill_list=kills.slice()}
    toast('Growth Memory tersimpan di database');
  }catch(e){
    wins.splice(0,wins.length,...prevW);kills.splice(0,kills.length,...prevK);renderHyp();
    toast('Gagal menyimpan ke database: '+pesanAwam(e)+' — perubahan dibatalkan');
  }
}
async function saveHyp(cls,i){const v=$('ta-'+cls+'-'+i).value;if(RpcClient.isLiveMode()){if(await guardLiveWrite())return;liveGrowthSync(()=>{if(cls==='win')wins[i]=v;else kills[i]=v});return}if(cls==='win')wins[i]=v;else kills[i]=v;renderHyp();toast('Growth Memory diperbarui (simulasi, sesi ini saja)')}
async function delHyp(cls,i){if(RpcClient.isLiveMode()){if(await guardLiveWrite())return;liveGrowthSync(()=>{if(cls==='win')wins.splice(i,1);else kills.splice(i,1)});return}if(cls==='win')wins.splice(i,1);else kills.splice(i,1);renderHyp();toast('Kartu dihapus dari Growth Memory (simulasi)')}
async function addHyp(cls){const t=cls==='win'?'Hipotesis baru — klik Edit untuk menulis polanya':'Pola baru yang dilarang — klik Edit untuk menulisnya';if(RpcClient.isLiveMode()){if(await guardLiveWrite())return;liveGrowthSync(()=>{if(cls==='win')wins.push(t);else kills.push(t)});return}if(cls==='win')wins.push(t);else kills.push(t);renderHyp();toast('Kartu baru ditambahkan — klik Edit untuk mengisi')}
/* HEALTH */
function renderHealth(){$('healthList').innerHTML=((RpcClient.isLiveMode()&&window.__MC_LAST_HEALTH__)?window.__MC_LAST_HEALTH__:HEALTH).map(h=>'<div class="healthRow"><span style="font-size:14px"><b>'+h[0]+'</b><div style="color:var(--muted);font-size:12px;margin-top:1px">'+h[1]+'</div></span><span class="tag '+(h[2]==='ok'?'ok':'run')+'">'+(h[2]==='ok'?'ONLINE':'HELD')+'</span></div>').join('')}
/* SYSTEM */
function askAutopilot(){
  if(RpcClient.isLiveMode()){
    if(autopilot){RpcClient.rpcToggleAutopilot({enabled:false},{params:{p_enabled:false}}).then(()=>setAuto(false)).catch(e=>toast('Gagal mematikan autopilot: '+pesanAwam(e)));return}
    $('confirmModal').classList.add('open');
    if(!document.getElementById('autoLockNote')){
      const p=document.createElement('p');p.id='autoLockNote';p.style.cssText='color:var(--amber);line-height:1.65;font-size:13.5px';p.textContent='Autopilot dimatikan untuk Fase 3 — menyalakan perlu keputusan user tersendiri.';
      const btnRow=document.querySelector('#confirmModal .modal div');if(btnRow)btnRow.parentNode.insertBefore(p,btnRow);
    }
    const cb=$('confirmAutoBtn');if(cb)cb.disabled=true;
    return;
  }
  if(autopilot){setAuto(false)}else{$('confirmModal').classList.add('open')}
}
function closeConfirm(){$('confirmModal').classList.remove('open')}
function confirmAutopilot(){
  if(RpcClient.isLiveMode()){closeConfirm();toast('Autopilot tetap mati di Mode LIVE — menyalakan perlu keputusan user tersendiri (Fase 3)');return}
  try{assertSimulationAllowed('rpc_toggle_autopilot (Autopilot simulasi)')}catch(e){closeConfirm();toast(e.message);return}closeConfirm();setAuto(true);try{RpcClient.rpcToggleAutopilot({enabled:true},{simulated:true})}catch(e){toast(e.message)}
}
function setAuto(on){autopilot=on;$('autoToggle').classList.toggle('on',on);$('autoLabel').textContent=on?'Autopilot Penuh':'Mode Kalibrasi';$('autoDesc').textContent=on?'autopilot_enabled = true • Publish otomatis bila QC lolos':'autopilot_enabled = false • Manusia approve satu per satu';$('autoPillText').textContent=on?'AUTOPILOT PENUH':'MODE KALIBRASI';$('autoPill').classList.toggle('on',on);toast(on?'Autopilot Penuh diaktifkan (simulasi)':'Kembali ke Mode Kalibrasi')}
async function saveConfig(){
  if(RpcClient.isLiveMode()){
    if(await guardLiveWrite())return;
    const last=window.__MC_LAST_CONFIG__||{};
    const fields=[
      {id:'cfgPosts',key:'max_posts_per_day',num:true},
      {id:'cfgImg',key:'max_image_gen_per_story',num:true},
      {id:'cfgNiche',key:'active_niche',num:false},
      {id:'cfgGap',key:'min_part_gap_hours',num:true},
      {id:'cfgFxRate',key:'usd_to_idr_rate',num:true},
      {id:'cfgBudgetCap',key:'monthly_budget_cap_idr',num:true}
    ];
    const msg=$('cfgMsg');msg.textContent='Menyimpan ke database…';
    const sent=[];
    for(const f of fields){
      const raw=$(f.id).value;
      const val=f.num?(parseFloat(raw)||0):raw;
      const lastVal=(last[f.key]!==undefined&&last[f.key]!==null)?(f.num?Number(last[f.key]):String(last[f.key])):undefined;
      if(lastVal!==undefined&&val===lastVal)continue;
      try{
        await RpcClient.rpcUpdateSystemConfig({key:f.key,value:val},{params:{p_key:f.key,p_value:val}});
        sent.push(f.key+' = '+val);
        if(window.__MC_LAST_CONFIG__)window.__MC_LAST_CONFIG__[f.key]=val;
      }catch(e){
        msg.textContent='Gagal menyimpan '+f.key+': '+pesanAwam(e)+' — field lain yang sudah terkirim tetap tersimpan';
        if(last[f.key]!==undefined&&last[f.key]!==null)$(f.id).value=last[f.key];
        return;
      }
    }
    const fxL=parseInt($('cfgFxRate').value,10)||TokenIdr.DEFAULT_FX;const capL=parseInt($('cfgBudgetCap').value,10)||TokenIdr.DEFAULT_CAP_IDR;
    TokenIdr.setFxRate(fxL);TokenIdr.setCapIdr(capL);
    msg.textContent=sent.length?('Tersimpan di database: '+sent.join(', ')):'Tidak ada perubahan dari nilai database terakhir';
    renderCosts();renderCalc();toast('system_config diperbarui di database');
    return;
  }
  const fx=parseInt($('cfgFxRate').value,10)||TokenIdr.DEFAULT_FX;const cap=parseInt($('cfgBudgetCap').value,10)||TokenIdr.DEFAULT_CAP_IDR;try{RpcClient.rpcUpdateSystemConfig({max_posts_per_day:$('cfgPosts').value,max_image_gen_per_story:$('cfgImg').value,active_niche:$('cfgNiche').value,min_part_gap_hours:$('cfgGap').value,usd_to_idr_rate:fx,monthly_budget_cap_idr:cap},{simulated:true})}catch(e){toast(e.message);return}TokenIdr.setFxRate(fx);TokenIdr.setCapIdr(cap);const cf=$('calcFx');if(cf){cf.value=Math.max(10000,Math.min(30000,fx))}$('cfgMsg').textContent='Tersimpan (simulasi): '+$('cfgPosts').value+' post/hari, maks '+$('cfgImg').value+' gambar/story, niche '+$('cfgNiche').value+', jeda '+$('cfgGap').value+' jam, kurs Rp '+TokenIdr.formatTokens(fx)+', plafon '+TokenIdr.formatIdrMacro(cap)+'/bulan';renderCosts();renderCalc();toast('system_config diperbarui (simulasi) — kurs & plafon sesi diperbarui')
}
/* ===== WP-3A-4 (v16): mode LIVE — modal Admin, lencana mode, penjaga tulis ===== */
function pesanAwam(e){
  const m=(e&&e.message)?String(e.message):String(e||'Terjadi kesalahan');
  if(m.indexOf('akses ditolak')>=0)return 'Kamu belum masuk sebagai Admin.';
  if(m.indexOf('antrean aktif')>=0)return 'Masih ada permintaan cerita yang sedang menunggu atau berjalan di antrean.';
  if(m.indexOf('Failed to fetch')>=0||m.indexOf('NetworkError')>=0)return 'Tidak bisa mencapai database — periksa koneksi internet.';
  if(m.indexOf('JWT expired')>=0||m.indexOf('jwt expired')>=0)return 'Sesi Admin habis — silakan masuk lagi.';
  return m.slice(0,120);
}
function formatAuthDiag(e){
  /* v16.1 — Baris diagnostik transparan untuk modal login: nama galat teknis +
     pesan teknis singkat + endpoint yang gagal. TIDAK PERNAH berisi kata sandi,
     token, atau kunci — endpoint hanya alamat host + path API publik. */
  const name = (e && e.name) || 'Error';
  const tech = (e && e.techDetail) || (e && e.message) || '';
  const ep = (e && e.endpoint) || '';
  let out = 'Teknis: ' + name;
  if(tech) out += ' — ' + String(tech).slice(0, 120);
  if(ep) out += ' • ' + String(ep).slice(0, 160);
  return out;
}
function openAuthModal(){const m=$('authModal');if(!m)return;m.classList.add('open');const p=$('authPass');if(p)p.value='';const ms=$('authMsg');if(ms)ms.textContent='';const dg=$('authDiag');if(dg)dg.textContent='';setTimeout(()=>{const e=$('authEmail');if(e)e.focus()},60)}
function closeAuthModal(){const m=$('authModal');if(m)m.classList.remove('open');const p=$('authPass');if(p)p.value=''}
async function submitAuth(){
  const email=($('authEmail').value||'').trim();const pass=$('authPass').value||'';const msg=$('authMsg');
  if(!email){msg.textContent='Email wajib diisi';return}
  if(!pass){msg.textContent='Kata sandi wajib diisi';return}
  if(!SupabaseLive.isConfigured()){msg.textContent='Mode LIVE belum siap — kunci publik belum dipasang';return}
  const btn=$('authSubmit');btn.disabled=true;btn.textContent='Memeriksa…';msg.textContent='';
  try{
    await SupabaseLive.signIn(email,pass);
    $('authPass').value='';const dgOk=$('authDiag');if(dgOk)dgOk.textContent='';closeAuthModal();renderModeBadge();
    toast('Masuk sebagai Admin — Mode LIVE aktif');
  }catch(e){
    msg.textContent=pesanAwam(e);
    const dg=$('authDiag');if(dg)dg.textContent=formatAuthDiag(e);
    try{window.__MC_LAST_AUTH_ERROR__={name:(e&&e.name)||'Error',message:(e&&e.techDetail)||(e&&e.message)||'',endpoint:(e&&e.endpoint)||'',at:new Date().toISOString()}}catch(err){}
    $('authPass').value='';
  }
  finally{btn.disabled=false;btn.textContent='Masuk'}
}
/* ===== WP-3A-4 (aktivasi LIVE 2026-12-05): modal Pengaturan Koneksi =====
   Override localStorage (kunci 'mc-supabase-config-override', JSON {url?, anonKey?})
   MENANG atas nilai bawaan per kolom (lihat slGetConfig di supabase-live.js).
   Modal ini TIDAK pernah menampilkan / meminta kunci peran server atau kunci
   layanan lain — hanya alamat database + kunci publik. */
function renderConnStatus(){
  const st=$('connStatus');if(!st)return;
  const cfg=(typeof SupabaseLive!=='undefined')?SupabaseLive.getConfig():{url:'',anonKey:'',source:'kosong'};
  const ov=(typeof SupabaseLive!=='undefined'&&typeof SupabaseLive.getOverride==='function')?SupabaseLive.getOverride():null;
  if(ov){st.textContent='Saat ini memakai simpanan browser (override): '+(ov.url?'alamat dari simpanan':'alamat bawaan')+' + '+(ov.anonKey?'kunci dari simpanan':'kunci bawaan')+'. Kosongkan kolom lalu Simpan untuk kembali memakai nilai bawaan per kolom.'}
  else if(cfg.anonKey){st.textContent='Saat ini memakai nilai bawaan yang ditanam di halaman — kunci publik sudah terpasang.'}
  else{st.textContent='Saat ini memakai nilai bawaan — kunci publik belum terpasang, Mode LIVE belum bisa dipakai.'}
}
function openConnModal(){
  const m=$('connModal');if(!m)return;
  const ov=(typeof SupabaseLive!=='undefined'&&typeof SupabaseLive.getOverride==='function')?SupabaseLive.getOverride():null;
  const u=$('connUrl'),k=$('connAnonKey'),msg=$('connMsg');
  if(u)u.value=(ov&&ov.url)||'';
  if(k)k.value=(ov&&ov.anonKey)||'';
  if(msg)msg.textContent='';
  renderConnStatus();
  m.classList.add('open');
  setTimeout(()=>{if(u)u.focus()},60);
}
function closeConnModal(){const m=$('connModal');if(m)m.classList.remove('open')}
function saveConnSettings(){
  const u=$('connUrl'),k=$('connAnonKey'),msg=$('connMsg');
  const url=(u?u.value:'').trim(),key=(k?k.value:'').trim();
  if(url&&url.indexOf('https://')!==0){if(msg)msg.textContent='Alamat database harus diawali https://';return}
  if(key&&/\s/.test(key)){if(msg)msg.textContent='Kunci publik tidak boleh berisi spasi';return}
  if(typeof SupabaseLive==='undefined'||typeof SupabaseLive.saveOverride!=='function'){if(msg)msg.textContent='Pengaturan koneksi belum tersedia di halaman ini';return}
  SupabaseLive.saveOverride(url,key);
  renderConnStatus();
  if(msg)msg.textContent='';
  closeConnModal();
  if(typeof renderModeBadge==='function')renderModeBadge();
  const cfg=SupabaseLive.getConfig();
  toast(cfg.anonKey?'Pengaturan koneksi disimpan — Mode LIVE siap dicoba dari menu Mode':'Pengaturan koneksi disimpan — kunci publik masih kosong, halaman tetap MOCK');
}
function clearConnSettings(){
  if(typeof SupabaseLive!=='undefined'&&typeof SupabaseLive.clearOverride==='function')SupabaseLive.clearOverride();
  const u=$('connUrl'),k=$('connAnonKey'),msg=$('connMsg');
  if(u)u.value='';if(k)k.value='';if(msg)msg.textContent='';
  renderConnStatus();
  if(typeof renderModeBadge==='function')renderModeBadge();
  toast('Simpanan koneksi dihapus — halaman kembali memakai nilai bawaan');
}
function renderModeBadge(){
  const mode=(typeof SupabaseLive!=='undefined')?SupabaseLive.getMode():'mock';
  const sess=(typeof SupabaseLive!=='undefined')?SupabaseLive.getSession():null;
  const degraded=mode!=='mock'&&typeof SupabaseLive!=='undefined'&&!SupabaseLive.isRealtimeConnected();
  const pill=$('modePill');
  if(pill)pill.className='pill '+(mode==='mock'?'sim':('live'+(mode==='live-auth'?' on':'')))+(degraded?' degraded':'');
  const txt=$('modePillText');
  if(txt){
    if(mode==='mock')txt.textContent='MOCK — data simulasi';
    else if(mode==='live-anon')txt.textContent='LIVE — baca saja (belum masuk)'+(degraded?' • Realtime putus':'');
    else txt.textContent=((window.innerWidth<=480)?'LIVE — Admin':'LIVE — Admin masuk: '+((sess&&sess.email)||''))+(degraded?' • Realtime putus':'');
  }
  const mb=$('modeBtn');if(mb)mb.textContent='Mode: '+(mode==='mock'?'MOCK':(mode==='live-anon'?'LIVE baca saja':'LIVE Admin'));
  const ab=$('authBtn');
  if(ab){if(mode==='live-auth'){ab.textContent='Keluar Admin';ab.setAttribute('data-action','auth-logout')}else{ab.textContent='Masuk Admin';ab.setAttribute('data-action','auth-open')}}
  document.querySelectorAll('#modeMenu .modePick').forEach(b=>b.classList.toggle('active',b.getAttribute('data-mode')===mode));
  if(mode==='mock'){const cb=$('confirmAutoBtn');if(cb)cb.disabled=false;const note=document.getElementById('autoLockNote');if(note)note.remove()}
  if(typeof syncFsHud==='function')syncFsHud();
}
async function guardLiveWrite(){
  if(!RpcClient.isLiveMode())return false;
  if(RpcClient.isAuthenticated()){await SupabaseLive.ensureFreshToken();return false}
  toast('Masuk dulu sebagai Admin untuk mengubah data live');openAuthModal();return true;
}
function renderCostsLive(){
  const cfg=window.__MC_LAST_CONFIG__;
  if(cfg){
    const setV=(id,v)=>{const el=$(id);if(el&&v!==undefined&&v!==null)el.value=String(v)};
    setV('cfgPosts',cfg.max_posts_per_day);setV('cfgImg',cfg.max_image_gen_per_story);setV('cfgNiche',cfg.active_niche);setV('cfgGap',cfg.min_part_gap_hours);setV('cfgFxRate',cfg.usd_to_idr_rate);setV('cfgBudgetCap',cfg.monthly_budget_cap_idr);
    if(cfg.usd_to_idr_rate)TokenIdr.setFxRate(Number(cfg.usd_to_idr_rate));
    if(cfg.monthly_budget_cap_idr)TokenIdr.setCapIdr(Number(cfg.monthly_budget_cap_idr));
  }
  const cap=TokenIdr.getCapIdr();
  const lc=window.__MC_LAST_COST__;
  const kc=$('kpiCost'),kt=$('kpiTokens'),bv=$('kpiBudgetVal'),bs=$('kpiBudgetSub'),bb=$('kpiBudgetBar'),gh=$('kpiBudgetGhost'),b1=$('kpiBar1Val'),rv=$('kpiRingVal'),rg=$('kpiRingGhost'),rp=$('kpiRingPct'),sc=$('statCost');
  if(!lc){
    if(kc)kc.textContent='…';
    if(kt)kt.textContent='Memuat dari database…';
    if(bs)bs.textContent='Memuat dari database…';
    return;
  }
  const daily=Math.round(lc.dailyCostIdr||0),m30=Math.round(lc.last30dCostIdr||0);
  if(kc)kc.textContent=TokenIdr.formatIdrMacro(daily);
  if(sc)sc.textContent=TokenIdr.formatIdrMicro(daily);
  if(kt)kt.textContent='Token tercatat '+TokenIdr.formatTokens(lc.dailyTokens||0)+' hari ini • sumber: database (v_token_cost_summary_idr)';
  const pct=cap>0?Math.round(m30/cap*1000)/10:0;
  if(bv)bv.textContent=TokenIdr.formatIdrMacro(m30)+' / '+TokenIdr.formatIdrMacro(cap);
  if(bs)bs.textContent=lc.empty?'Belum ada biaya tercatat di database (bukan Rp 0 dari simulasi)':(String(pct).replace('.',',')+'% plafon bulan ini • data database 30 hari terakhir');
  if(bb)bb.style.width=Math.min(100,pct)+'%';
  if(gh)gh.style.width='0%';
  if(b1)b1.textContent=TokenIdr.formatIdrMacro(m30)+' / '+TokenIdr.formatIdrMacro(cap);
  const CIRC=113.1;
  if(rv)rv.setAttribute('stroke-dasharray',(Math.min(100,pct)/100*CIRC).toFixed(1)+' '+CIRC);
  if(rg)rg.setAttribute('stroke-dasharray','0 '+CIRC);
  if(rp)rp.textContent=String(pct).replace('.',',')+'%';
  const kb=$('kanban');if(kb&&kb.children.length)renderKanban();
  if(typeof syncFsHud==='function')syncFsHud();
}
/* SIMULATION */
function setNode(k,cls,label){const n=document.querySelector('.agentNode[data-agent="'+k+'"]');if(!n)return;n.classList.remove('active','done','fail','waiting');if(cls)n.classList.add(cls);const ns=n.querySelector('.nodeStatus');if(ns&&label!==undefined)ns.textContent=label}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function runSimulation(){assertSimulationAllowed('runSimulation (simulasi run)');if(simRunning)return;simRunning=true;retries=0;$('retryCount').textContent='0';humanResolve=null;$('humanBar').classList.remove('open');const btn=$('simBtn');btn.disabled=true;$('simBtnText').textContent='Simulasi berjalan…';$('feed').innerHTML='';feedN=0;GRAPH_NODES.forEach(k=>setNode(k,'','idle'));
 const step=async(k,agent,status,dur,cost,payload,ms)=>{setNode(k,'active','berjalan… 0.0s');$('simStatus').textContent='Status: '+agent+' sedang berjalan…';const stg=$('simStage');if(stg)stg.textContent=agent;const t0=Date.now();const iv=setInterval(()=>{const n=document.querySelector('[data-agent="'+k+'"] .nodeStatus');if(n)n.textContent='berjalan… '+((Date.now()-t0)/1000).toFixed(1)+'s'},100);await simGate();await wait((ms||1150)/simDiv());clearInterval(iv);
   if(status==='REJECTED'){setNode(k,'fail','REJECTED 58 • revision_notes → Chat_Writer')}
   else if(status==='HOLD'){setNode(k,'done','Menunggu Human Gate')}
   else if(status==='APPROVED'){setNode(k,'done','APPROVED 91 • '+dur)}
   else if(status==='PASS'){setNode(k,'done','LULUS • '+dur)}
   else{setNode(k,'done','Selesai • '+dur)}
   addFeed(agent,status==='PASS'?'DONE':status,dur,cost,payload,status==='REJECTED'?'fail':status==='HOLD'?'run':'ok');meterAdd(agent)};
 /* 1 — Orchestrator: ROUTER, penugasan (bukan data produksi) */
 await step('orchestrator','Orchestrator (Router)','DONE','0.2s','Rp 0','{\n  "aksi": "routing — penugasan run produksi 06:00",\n  "catatan": "Orchestrator BUKAN mata rantai data; ia meneruskan penugasan & keputusan",\n  "circuit_breaker_A6": "revisi maks 2, render ulang maks 2, 2 cerita/hari"\n}',900);
 /* 2 — Research Brief: RISET DUA TAHAP (kumpul Flash-Lite -> nilai Hydrogen) */
 await step('research','Research_Brief','DONE','1.2s',sumCall(['research','research2']),'{\n  "story_id":"KAS-001","niche":"mistis_pov",\n  "riset_dua_tahap": {\n    "tahap_1_kumpul": "Flash-Lite — kumpulkan & ringkas bahan tren + growth_memory v14 menjadi 6 kandidat topik mentah",\n    "tahap_2_nilai": "Hydrogen — 1 panggilan kecil menilai 6 kandidat, buang 5 yang lemah/basi, susun daftar pendek 1 topik terkuat"\n  },\n  "brief":"Satpam lantai 3 diganggu lewat lift B (pemenang daftar pendek tahap nilai)",\n  "portfolio_slot":"70% Proven (growth_memory v14)",\n  "tujuan": "Story Architect (bukan langsung ke Writer)",\n  "verifier_langsung": "tidak ada (temuan G-06) — teruji lewat cek struktur awal QC atas dokumen alur"\n}');
 /* 2b — Story Architect (agen mandiri, keputusan B): rancangan + cek struktur awal */
 await step('architect','Story_Architect','DONE','0.9s',sumCall(['architect']),'{\n  "story_id":"KAS-001","agen": "mandiri — keputusan B 2026-12-03",\n  "model": "Gemini 4 Neon (Tier 1) / Hydrogen (free tier)",\n  "dokumen_alur": "mini-arc: setup -> eskalasi -> 1 reveal (slide 10) -> cliffhanger",\n  "buku_fakta_seri": "pemilik: tokoh Dito, lantai 3, lift B — fakta tetap dicatat",\n  "cek_struktur_awal_QC": "lolos — tepat 1 reveal per part, titik potong setelah reveal",\n  "tujuan": "outline -> Chat_Writer"\n}',1100);
 /* 3 — Chat Writer v1 (dari outline Arsitek) */
 await step('writer','Chat_Writer v1','DONE','3.1s',sumCall(['writer']),'{\n  "version":1,"slides_inti":10,"messages":56,"conversation_type":"established",\n  "note":"Kalimat terlalu rapi & formal; titik potong v1 berhenti sebelum reveal"\n}');
 /* 4 — script_lint (ANCHOR A2): gerbang murah sebelum QC */
 await step('lint','script_lint (Anchor A2)','PASS','0.1s','Rp 0','{\n  "hasil":"LULUS — 0 error, 0 peringatan",\n  "cek": "kontrak A1, jam monoton, hukum centang, kuota typo, riwayat established, slide inti 10 dalam rentang 8–12, contains_reveal terisi",\n  "lanjut": "script boleh dinilai Quality Gate; fan-out Visual Evidence dibuka"\n}',900);
 /* 5 — GELOMBANG FAN-OUT: Quality Gate dan Visual Evidence aktif BERSAMAAN (G-01) */
 $('simStatus').textContent='Status: FAN-OUT — Quality Gate menilai teks, Visual Evidence membuat foto bukti, pada gelombang yang sama…';
 setNode('gate','active','berjalan… (sejajar Visual Evidence)');setNode('visual','active','berjalan… (sejajar Quality Gate)');
 addFeed('Graph Engine','FAN-OUT','—','Rp 0','{\n  "dari": "Chat_Writer",\n  "cabang": ["Quality_Gate (teks)", "Visual_Evidence (image_brief_id)"],\n  "uji_edge": "Visual Evidence TIDAK membaca putusan QC — menunggu QC hanya membuang waktu (G-01)",\n  "pengaman": "render tetap ditahan gate QC di fan-in Renderer"\n}','run');
 await simGate();await wait(1700/simDiv());
 retries=1;$('retryCount').textContent='1';
 setNode('visual','done','Selesai • foto bukti siap (menunggu fan-in)');
 meterAdd('Visual_Evidence');addFeed('Visual_Evidence','DONE','1.9s',sumCall(['visual']),'{\n  "raw_evidence": "bekas telapak kaki basah di depan lift B",\n  "status": "siap untuk fan-in Renderer — render tetap ditahan gate QC"\n}','ok');
 setNode('gate','fail','REJECTED 58 • revision_notes → Chat_Writer');
 meterAdd('Quality_Gate v1');addFeed('Quality_Gate v1','REJECTED','0.7s',sumCall(['gate']),'{\n  "bau_ai":62,"skor_bau_ai":38,"logika_hp":70,"retensi":66,\n  "total":58,"status":"REJECTED",\n  "hook_qc": "9/20 — sub-gerbang Hook & Cliffhanger GAGAL (<= 10 ditolak)",\n  "alasan_hook": "potongan v1 berhenti sebelum reveal — tidak ada fakta baru yang terbaca, pertanyaan yang tertinggal kabur",\n  "lantai_komponen_A4": "komponen bahasa 55 < 70 — tertolak juga oleh lantai, bukan hanya total",\n  "revision_notes":[\n    {"message_id":"S1-M2","note":"Kalimat terlalu lengkap & formal — pendekkan, pakai bahasa lisan"},\n    {"message_id":"S2-M3","note":"Balasan terlalu bersih — tambah typo ringan terkontrol"},\n    {"message_id":"S4-M4","note":"Bubble terlalu panjang — pecah jadi dua bubble"},\n    {"message_id":"TITIK_POTONG","note":"Geser titik potong ke SETELAH reveal: sisipkan eskalasi suara kursi, pintu pantry, nada dering, desakan jujur — potong di slide 10 sebelum konsekuensi"}\n  ],\n  "feedback": "putaran 1 dari maks 2 (anchor A6)"\n}','fail');
 $('simStatus').textContent='Status: FEEDBACK putaran 1/2 — Quality Gate mengembalikan revision_notes ke Chat_Writer…';
 await wait(900);
 /* 6 — Writer v2 (revisi) */
 await step('writer','Chat_Writer v2 (revisi)','DONE','3.4s',sumCall(['writer']),'{\n  "version":2,"changes":"revisi sesuai revision_notes per message_id + titik potong digeser ke slide 10 (setelah reveal, sebelum konsekuensi)",\n  "slides_inti":10,"messages":56,"contains_reveal":"slide 10 — gaya mengetik formal + pantulan sepatu",\n  "bau_ai_estimate":12\n}');
 /* 7 — Lint ulang + QC v2 (Visual Evidence sudah selesai — tidak diulang) */
 await step('lint','script_lint (Anchor A2)','PASS','0.1s','Rp 0','{\n  "hasil":"LULUS — script revisi v2",\n  "catatan":"Visual Evidence tidak diulang: foto bukti v1 tetap berlaku untuk fan-in"\n}',800);
 await step('gate','Quality_Gate v2','APPROVED','0.7s',sumCall(['gate']),'{\n  "bau_ai":12,"skor_bau_ai":88,"logika_hp":92,"retensi":93,\n  "total":91,"status":"APPROVED",\n  "hook_qc": "17/20 — sub-gerbang Hook & Cliffhanger LOLOS (>= 15)",\n  "hook_catatan": "checklist 10 item; mini-arc utuh, reveal terbaca di slide 10, potongan sebelum konsekuensi, janji Part 2 konkret di caption",\n  "gate_A4": "total >= 85 DAN semua komponen >= 70 DAN hook_qc >= 15 — lolos ketiganya"\n}');
 /* 8 — Renderer: titik FAN-IN (script + gate QC + foto bukti) */
 await step('renderer','Renderer (FAN-IN)','DONE','8.1s','Rp 0','{\n  "fan_in": ["script_json v2", "gate APPROVED 91", "raw_evidence.jpg"],\n  "mesin": "renderer/ Node.js dual-viewport native (kanonis A9); TheFake hanya pratinjau manual opsional",\n  "files":20,"slide_inti":10,"formats":["9:16 1080x1920 native (slide inti)","4:5 1080x1350 native (semua slide termasuk ig_extension)"]\n}',1500);
 /* 9 — visual_qc tool (ANCHOR A3) lalu Visual Authenticity QC (VERIFIER) */
 await step('visualqc','visual_qc (Anchor A3)','PASS','0.3s','Rp 0','{\n  "programmatic_check_score": "92/92 PASS — prasyarat BINER terpenuhi (render ulang 10 slide inti)",\n  "cek": "dua viewport native 1080x1920 & 1080x1350, anti-stretch, tanpa pillarbox, palet WA, file > 51200 byte"\n}',900);
 await step('visualauth','Visual_Authenticity_QC','APPROVED','1.1s',sumCall(['visualauth']),'{\n  "visual_score":94,"status":"VISUAL_PASS","slides":10,\n  "gate_A5": "semua cek keras PASS + skor >= 90",\n  "feedback_render_ulang": "tidak dipakai putaran ini (maks 2 tersedia)"\n}');
 /* 10 — HUMAN GATE: simulasi berhenti sampai user memutuskan */
 setNode('human','waiting','MENUNGGU PERSETUJUANMU…');
 setNode('social','active','menunggu Human Gate…');
 $('simStatus').textContent='Status: HUMAN GATE — simulasi berhenti. Menunggu persetujuanmu untuk melanjutkan ke publikasi.';
 addFeed('Human_Gate','HOLD','—','Rp 0','{\n  "mode": "kalibrasi (autopilot_enabled=false)",\n  "cerita": "KAS-001 Part 1 (10 slide inti) — QC 91 APPROVED, hook_qc 17/20, VISUAL_PASS 94",\n  "aksi": "klik Setujui pada panel Human Gate untuk melanjutkan"\n}','run');
 $('humanBar').classList.add('open');
 toast('Human Gate: simulasi berhenti — KAS-001 menunggu persetujuanmu');
 const approved=await new Promise(res=>{humanResolve=res});
 $('humanBar').classList.remove('open');
 if(!approved){setNode('human','fail','DITOLAK — run dihentikan');setNode('social','','idle');$('simStatus').textContent='Status: Human Gate MENOLAK — run dihentikan, cerita tetap di Pending Approval.';addFeed('Human_Gate','REJECTED','—','Rp 0','{\n  "keputusan": "reject — run dihentikan oleh manusia",\n  "berikutnya": "cerita tetap pending_human; reaktivasi/keputusan lanjutan hanya lewat Human Gate"\n}','fail');btn.disabled=false;$('simBtnText').textContent='Simulate KAS-001 Run';simRunning=false;toast('Run dihentikan di Human Gate');return}
 setNode('human','done','APPROVE • olehmu');
 addFeed('Human_Gate','APPROVED','—','Rp 0','{\n  "keputusan": "approve -> scheduled",\n  "dicatat_oleh": "Orchestrator"\n}','ok');
 /* 11 — Social Media Officer: paket tayang idempoten */
 await step('social','Social_Media_Officer','DONE','1.0s',sumCall(['social']),'{\n  "paket_tayang": "hanya output LULUS: VISUAL_PASS + caption + approve Human Gate",\n  "idempotensi_A7": "klaim publishing + UNIQUE (story_uuid, platform)",\n  "hasil": "KAS-001 scheduled Instagram + Threads + TikTok (simulasi)"\n}');
 /* 12 — Growth Analyst: loop antar-run */
 await step('growth','Growth_Analyst','DONE','1.6s',sumCall(['growth']),'{\n  "loop": "publish_logs metrik 24/72 jam dijadwalkan",\n  "feedback": "antar-run ke Research Brief run esok — graph per run tetap DAG",\n  "growth_memory": "tetap v14 sampai data performa masuk (keep hanya bila >= 5 post pembanding)"\n}');
 $('simStatus').textContent='Status: SELESAI — KAS-001 lolos semua gate, disetujui Human Gate, dan terjadwal. Feedback Growth berjalan antar-run.';$('statRuns').textContent='13';btn.disabled=false;$('simBtnText').textContent='Simulate KAS-001 Run';simRunning=false;toast('Simulasi graph selesai: KAS-001 APPROVED 91 + Hook 17/20 + VISUAL_PASS 94 + Human Gate approve — cek tab Pipeline');curStory=stories.find(s=>s.id==='KAS-001');}
const GRAPH_NODES=['orchestrator','research','architect','writer','lint','gate','visual','renderer','toolrenderer','visualqc','visualauth','human','social','growth','ops','rnd','frontendqa'];
let humanResolve=null;
async function humanDecision(ok){
  if(RpcClient.isLiveMode()){
    if(await guardLiveWrite())return;
    /* PELAJARAN TEST-3A: respons UI DULU, database KEMUDIAN. */
    $('humanBar').classList.remove('open');
    const hbBtns=document.querySelectorAll('[data-action="human-approve"],[data-action="human-reject"]');
    hbBtns.forEach(b=>{b.disabled=true});
    toast(ok?'Keputusan dicatat — mengirim Setujui ke database…':'Keputusan dicatat — mengirim Tolak ke database…');
    if(humanResolve){const r=humanResolve;humanResolve=null;r(ok)}
    const story=curStory;
    if(!story||!story.uuid){toast('Cerita live tidak ditemukan — keputusan tidak terkirim');hbBtns.forEach(b=>{b.disabled=false});return}
    try{
      await RpcClient.rpcHumanGateDecision({story_uuid:story.uuid,decision:ok?'approved':'rejected'},{params:{p_story_id:story.uuid,p_decision:ok?'approved':'rejected',p_note:null}});
      toast(ok?'Cerita disetujui — status di database: scheduled':'Cerita ditolak — status di database: failed_dlq');
      hbBtns.forEach(b=>{b.disabled=false});
      await SupabaseLive.refreshLiveData();
    }catch(e){
      toast('Gagal mengirim keputusan: '+pesanAwam(e)+' — keputusan belum tersimpan, silakan coba lagi dari Pipeline');
      hbBtns.forEach(b=>{b.disabled=false});
      $('humanBar').classList.add('open');
    }
    return;
  }
  try{assertSimulationAllowed('rpc_human_gate_decision (Human Gate simulasi)')}catch(e){toast(e.message);return}if(humanResolve){const r=humanResolve;humanResolve=null;r(ok)}
}
function resetSim(){retries=0;$('retryCount').textContent='0';humanResolve=null;$('humanBar').classList.remove('open');GRAPH_NODES.forEach(k=>setNode(k,'','idle'));$('simStatus').textContent='Status: siap — belum ada run aktif';$('feed').innerHTML='';feedN=0;seedFeed();toast('Simulasi direset ke kondisi awal')}
/* MASUKAN AGEN LAIN — agen QA berwenang menerapkan langsung yang mempermudah / lebih fungsional */
let prevNextFix=false;
function renderSugg(){$('suggList').innerHTML=SUGG.map((s,i)=>'<div class="sugg"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="sFrom">'+s.from+'</span><span class="tag '+(s.done?'ok':'run')+'">'+(s.done?'DITERAPKAN':'ANTRE')+'</span></div><div class="sText">'+s.text+'</div>'+(s.done?'<span style="font-size:12px;color:var(--muted)">Sudah diterapkan &amp; lolos uji ulang.</span>':'<button class="btn primary" data-action="qa-apply" data-idx="'+i+'">Terapkan &amp; Uji Ulang</button>')+'</div>').join('')}
function applySugg(i){const s=SUGG[i];if(!s||s.done)return;if(i===0)document.documentElement.style.setProperty('--faint','#879DB2');if(i===1)document.body.classList.add('focusBoost');if(i===2)$('feed').style.maxHeight='640px';if(s.uxFix==='prevnext'){prevNextFix=true;renderSlide()}s.done=true;renderSugg();const pass=renderQa();addFeed('Frontend_QA_UIUX','DONE','0.8s','Rp 0','{\n  "masukan_dari": "'+s.from+'",\n  "perbaikan": "diterapkan langsung (wewenang agen QA)",\n  "uji_ulang": "'+pass+'/'+QA_CHECKS.length+' PASS"\n}','ok');toast('Masukan '+s.from+' diterapkan & diuji ulang: '+pass+'/'+QA_CHECKS.length+' PASS')}
/* EVENT WIRING — semua interaksi diikat di sini (tanpa handler inline) */
document.addEventListener('click',function(e){
  const el=e.target.closest('[data-action]');
  if(el){
    const a=el.getAttribute('data-action');
    if(a==='tab')switchTab(el.getAttribute('data-tab'));
    else if(a==='reset')resetSim();
    else if(a==='simulate'){try{assertSimulationAllowed('runSimulation')}catch(e){toast(e.message);return}runSimulation()}
    else if(a==='agent')openDrawer(el.getAttribute('data-agent'));
    else if(a==='close-drawer')closeDrawer();
    else if(a==='story')openInspector(el.getAttribute('data-id'));
    else if(a==='close-inspector')closeInspector();
    else if(a==='ratio')setRatio(el.getAttribute('data-ratio'));
    else if(a==='prev-slide')changeSlide(-1);
    else if(a==='next-slide')changeSlide(1);
    else if(a==='toggle-json')toggleJson();
    else if(a==='story-approve')storyAction('approve');
    else if(a==='story-reject')storyAction('reject');
    else if(a==='story-dlq')storyAction('dlq');
    else if(a==='add-hyp')addHyp(el.getAttribute('data-kind'));
    else if(a==='edit-hyp')editHyp(el.getAttribute('data-kind'),parseInt(el.getAttribute('data-idx'),10));
    else if(a==='save-hyp')saveHyp(el.getAttribute('data-kind'),parseInt(el.getAttribute('data-idx'),10));
    else if(a==='del-hyp')delHyp(el.getAttribute('data-kind'),parseInt(el.getAttribute('data-idx'),10));
    else if(a==='autopilot')askAutopilot();
    else if(a==='close-confirm')closeConfirm();
    else if(a==='confirm-autopilot')confirmAutopilot();
    else if(a==='save-config')saveConfig();
    else if(a==='trigger-run'||a==='request-run'){requestProductionRun(a)}
    else if(a==='trigger-sim'){try{assertSimulationAllowed('runSimulation')}catch(e){toast(e.message);return}switchTab('live');runSimulation()}
    else if(a==='drive'){e.preventDefault();toast('Simulasi: membuka arsip Google Drive — Laporan Mingguan W49')}
    else if(a==='qa-run')runQa();
    else if(a==='qa-ux-run'){try{assertSimulationAllowed('runUx (Mode Pengguna)')}catch(e){toast(e.message);return}runUx()}
    else if(a==='qa-apply')applySugg(parseInt(el.getAttribute('data-idx'),10));
    else if(a==='human-approve')humanDecision(true);
    else if(a==='human-reject')humanDecision(false);
    else if(a==='mode-menu'){const mm=$('modeMenu');if(mm)mm.classList.toggle('open')}
    else if(a==='mode-pick'){const mm=$('modeMenu');if(mm)mm.classList.remove('open');const md=el.getAttribute('data-mode');if(md==='mock')SupabaseLive.exitLiveMode();else if(md==='live-anon')SupabaseLive.enterLiveMode();else if(md==='live-auth'){if(SupabaseLive.enterLiveMode()&&!RpcClient.isAuthenticated())openAuthModal()}}
    else if(a==='auth-open')openAuthModal();
    else if(a==='auth-close')closeAuthModal();
    else if(a==='auth-submit')submitAuth();
    else if(a==='auth-logout'){SupabaseLive.signOut();toast('Keluar Admin — kembali ke mode MOCK')}
    else if(a==='conn-open'){const mm=$('modeMenu');if(mm)mm.classList.remove('open');openConnModal()}
    else if(a==='conn-close')closeConnModal();
    else if(a==='conn-save')saveConnSettings();
    else if(a==='conn-clear')clearConnSettings();
    return;
  }
  if(e.target.id==='inspector')closeInspector();
  if(e.target.id==='confirmModal')closeConfirm();
  if(e.target.id==='authModal')closeAuthModal();
  if(e.target.id==='connModal')closeConnModal();
  const mmOpen=$('modeMenu');if(mmOpen&&mmOpen.classList.contains('open')&&!(e.target.closest&&e.target.closest('#modeMenu'))&&!(e.target.closest&&e.target.closest('#modeBtn')))mmOpen.classList.remove('open');
});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){closeInspector();closeConfirm();closeDrawer();closeAuthModal();closeConnModal();const mm=$('modeMenu');if(mm)mm.classList.remove('open')}});
/* Inisialisasi awal dipindah ke akhir js/qa-suite.js (renderQa/renderSugg didefinisikan di sana). */

/* ================= WP-UI-3 (v14): profil Rupiah, meter, palette, filter, kalkulator ================= */
let curPart=1, curRatio='45';
function sumCallRaw(keys){let t=0;(keys||[]).forEach(k=>{t+=TokenIdr.agentCallCostIdr(k)});return Math.round(t*100)/100}
function sumCall(keys){return TokenIdr.formatIdrMicro(sumCallRaw(keys))}
function storyCostCalc(id){const u=STORY_TOKEN_USAGE[id];if(!u)return{cost:0,tin:0,tout:0,img:0,rows:[]};let cost=0,tin=0,tout=0;const rows=[];u.calls.forEach(c=>{const ag=TokenIdr.usageFor(c[0]);if(!ag)return;const cc=TokenIdr.agentCallCostIdr(c[0])*c[1];cost+=cc;tin+=ag.inputTokens*c[1];tout+=ag.outputTokens*c[1];rows.push([ag.name+(c[1]>1?' × '+c[1]:''),ag.modelClass,ag.inputTokens*c[1],ag.outputTokens*c[1],cc])});if(u.images>0){const ic=TokenIdr.calculateRunCostIdr({modelClass:'image',images:u.images});cost+=ic;rows.push(['Visual Evidence — gambar','image',0,0,ic])}return{cost:Math.round(cost*100)/100,tin:tin,tout:tout,img:u.images,rows:rows}}
function storyTokenBadge(id){const sc=storyCostCalc(id);if(!STORY_TOKEN_USAGE[id])return 'Token: belum ada panggilan tercatat';return 'Token '+TokenIdr.formatTokens(sc.tin+sc.tout)+' • '+TokenIdr.formatIdrMicro(sc.cost)}
/* --- Meter token & rupiah simulasi --- */
let meter={tin:0,tout:0,img:0,cost:0};
function meterReset(){meter={tin:0,tout:0,img:0,cost:0};const m=$('tokenMeter');if(m){$('meterCost').textContent='Rp 0';$('meterIn').textContent='0';$('meterOut').textContent='0';$('meterImg').textContent='0';$('meterLast').textContent='Belum ada panggilan agen pada run ini. Rincian input_tokens / output_tokens / biaya Rp mikro tampil di sini per panggilan.'}}
function meterAdd(agent){let keys=[];if(/Research/.test(agent))keys=['research','research2'];else if(/Architect/.test(agent))keys=['architect'];else if(/Chat_Writer/.test(agent))keys=['writer'];else if(/Quality_Gate/.test(agent))keys=['gate'];else if(/Visual_Evidence/.test(agent))keys=['visual'];else if(/Visual_Authenticity/.test(agent))keys=['visualauth'];else if(/Social/.test(agent))keys=['social'];else if(/Growth/.test(agent))keys=['growth'];if(!keys.length)return;let li=0,lo=0,lg=0,lc=0;keys.forEach(k=>{const u=TokenIdr.usageFor(k);if(!u)return;li+=u.inputTokens;lo+=u.outputTokens;lg+=u.images;lc+=TokenIdr.agentCallCostIdr(k)});meter.tin+=li;meter.tout+=lo;meter.img+=lg;meter.cost=Math.round((meter.cost+lc)*100)/100;if($('tokenMeter')){$('meterCost').textContent=TokenIdr.formatIdrMicro(meter.cost);$('meterIn').textContent=TokenIdr.formatTokens(meter.tin);$('meterOut').textContent=TokenIdr.formatTokens(meter.tout);$('meterImg').textContent=meter.img;$('meterLast').textContent='Panggilan terakhir — '+agent+': input_tokens '+TokenIdr.formatTokens(li)+' • output_tokens '+TokenIdr.formatTokens(lo)+(lg?' • gambar '+lg:'')+' • biaya '+TokenIdr.formatIdrMicro(lc)+' (profil '+TokenIdr.getProfile()+', kurs Rp '+TokenIdr.formatTokens(TokenIdr.getFxRate())+').'}}
/* --- Kecepatan & langkah manual simulasi --- */
let simSpeedMode='1';let stepResolve=null;
function simDiv(){return simSpeedMode==='2'?2:1}
function simGate(){if(simSpeedMode!=='manual')return Promise.resolve();const b=$('simStepBtn');if(b)b.style.display='';$('simStage').textContent='Mode Langkah Manual — klik Langkah Berikutnya untuk lanjut';return new Promise(res=>{stepResolve=res})}
function simStepNext(){if(stepResolve){const r=stepResolve;stepResolve=null;const b=$('simStepBtn');if(b)b.style.display='none';r()}}
const __runSimOrig=runSimulation;
runSimulation=async function(){meterReset();try{await __runSimOrig()}finally{const b=$('simStepBtn');if(b)b.style.display='none';stepResolve=null}};
/* --- Profil aktif & render ulang angka Rp --- */
function renderCosts(){if(RpcClient.isLiveMode()){renderCostsLive();return}const todayCost=TokenIdr.sumCostIdr(TODAY_BY_CLASS);const ti=TODAY_BY_CLASS.reduce((a,r)=>a+r.inputTokens,0);const to=TODAY_BY_CLASS.reduce((a,r)=>a+r.outputTokens,0);const ig=TODAY_BY_CLASS.reduce((a,r)=>a+r.images,0);const kc=$('kpiCost');if(kc)kc.textContent=TokenIdr.formatIdrMacro(todayCost);const kt=$('kpiTokens');if(kt)kt.textContent='Token masuk '+TokenIdr.formatTokens(ti)+' • keluar '+TokenIdr.formatTokens(to)+' • gambar '+ig+' • kurs Rp '+TokenIdr.formatTokens(TokenIdr.getFxRate())+' • profil '+TokenIdr.getProfile();const sc=$('statCost');if(sc)sc.textContent=TokenIdr.formatIdrMicro(todayCost);const cap=TokenIdr.getCapIdr();const isProd=TokenIdr.getProfile()==='PRODUKSI';const shadowPct=Math.round(MONTH_BUDGET.usedIdr/cap*1000)/10;const usedActual=isProd?MONTH_BUDGET.usedIdr:0;const pctActual=isProd?shadowPct:0;const bv=$('kpiBudgetVal');if(bv)bv.textContent=TokenIdr.formatIdrMacro(usedActual)+' / '+TokenIdr.formatIdrMacro(cap);const bs=$('kpiBudgetSub');if(bs)bs.textContent=isProd?(String(shadowPct).replace('.',',')+'% plafon bulan ini'):('Tagihan aktual Rp 0 (estimasi bayangan Tier 1: '+TokenIdr.formatIdrMacro(MONTH_BUDGET.usedIdr)+' • '+String(shadowPct).replace('.',',')+'%)');const bb=$('kpiBudgetBar');if(bb)bb.style.width=Math.min(100,pctActual)+'%';const gh=$('kpiBudgetGhost');if(gh)gh.style.width=(isProd?0:Math.min(100,shadowPct))+'%';const b1=$('kpiBar1Val');if(b1)b1.textContent=TokenIdr.formatIdrMacro(usedActual)+' / '+TokenIdr.formatIdrMacro(cap);const CIRC=113.1;const rv=$('kpiRingVal');if(rv)rv.setAttribute('stroke-dasharray',(Math.min(100,pctActual)/100*CIRC).toFixed(1)+' '+CIRC);const rg=$('kpiRingGhost');if(rg)rg.setAttribute('stroke-dasharray',(isProd?0:(shadowPct/100*CIRC)).toFixed(1)+' '+CIRC);const rp=$('kpiRingPct');if(rp)rp.textContent=isProd?String(shadowPct).replace('.',',')+'%':'0%';const iv=$('kpiImgVal');if(iv)iv.textContent=MONTH_BUDGET.imagesUsed+' / '+MONTH_BUDGET.imagesCap;const isrc=$('kpiImgSource');if(isrc)isrc.textContent=isProd?'API Imagen':'manual-hf';const kb=$('kanban');if(kb&&kb.children.length)renderKanban();const cpl=$('calcProfileLabel');if(cpl)cpl.textContent=TokenIdr.getProfile();if(typeof syncFsHud==='function')syncFsHud()}
function setProfile(p){TokenIdr.setProfile(p);const sim=$('pfSim'),prod=$('pfProd');if(sim)sim.classList.toggle('active',p==='SIMULASI');if(prod){prod.classList.toggle('active',p==='PRODUKSI');prod.classList.toggle('prod',p==='PRODUKSI')}renderCosts();renderCalc();toast('Profil aktif: '+p+(p==='SIMULASI'?' — biaya efektif Rp 0 (free tier)':' — Tier 1, semua angka dalam Rupiah'))}
/* --- Bento: distribusi kolom kanban --- */
function renderBentoBars(){const el=$('kpiColBars');if(!el)return;const max=Math.max.apply(null,COLS.map(c=>stories.filter(s=>s.col===c).length).concat([1]));el.innerHTML=COLS.map(c=>{const n=stories.filter(s=>s.col===c).length;return '<i class="'+(c==='Pending Approval'?'hot':'')+'" style="height:'+Math.max(15,Math.round(n/max*100))+'%" title="'+c+': '+n+'"></i>'}).join('')}
/* --- Inspector: Part, Bedah Beat, QC weights, biaya cerita --- */
function syncPartUi(){const b1=$('part1Btn'),b2=$('part2Btn');if(b1)b1.classList.toggle('active',curPart===1);if(b2)b2.classList.toggle('active',curPart===2)}
function setPart(n){if(!curStory||curStory.id!=='KAS-001'){toast('Pemilih Part hanya berlaku untuk KAS-001 pada pratinjau ini');return}curPart=n;curSlide=0;syncPartUi();$('insTitle').textContent=curStory.id+' — '+curStory.title+' • Part '+n;renderSlide();renderStoryCost()}
function renderBeatPanel(){const el=$('beatList');if(!el||!curStory)return;const beats=curBeats();el.innerHTML=beats.map((b,i)=>'<div class="beatItem'+(i===curSlide?' on':'')+'">Slide '+(i+1)+' — '+b+((curPart===2&&curRatio==='45'&&IG_EXT_SLIDES_45.indexOf(i+1)>=0)?'<span class="igExtTag">EKSTENSI IG</span>':'')+'</div>').join('')}
function renderQcWeights(){const el=$('qcWeights');if(!el)return;el.innerHTML='<h4 style="margin:16px 0 4px">Visualisasi Skor QC — bobot 35 / 25 / 40</h4><div class="qcWeightBar"><i style="width:35%;background:var(--accent)"></i><i style="width:25%;background:var(--blue)"></i><i style="width:40%;background:var(--amber)"></i></div><div style="font-size:12px;color:var(--muted);margin-top:5px;line-height:1.55">Bahasa 35% • Teknis HP 25% • Retensi 40% — ditambah sub-gerbang Hook &amp; Cliffhanger (hook_qc) terpisah, maks 20, lolos pada 15 atau lebih.</div>'}
function renderStoryCost(){const el=$('storyCost');if(!el||!curStory)return;const sc=storyCostCalc(curStory.id);if(!STORY_TOKEN_USAGE[curStory.id]){el.textContent='Belum ada panggilan agen tercatat untuk cerita ini pada data mock.';return}el.innerHTML=sc.rows.map(r=>'<div style="display:flex;justify-content:space-between;gap:10px"><span>'+r[0]+' <span style="color:var(--muted)">('+TokenIdr.RATES[r[1]].label+')</span></span><b>'+TokenIdr.formatIdrMicro(r[4])+'</b></div>').join('')+'<div style="border-top:1px solid var(--line);margin-top:8px;padding-top:8px;display:flex;justify-content:space-between;gap:10px"><span>Total token masuk '+TokenIdr.formatTokens(sc.tin)+' • keluar '+TokenIdr.formatTokens(sc.tout)+' • gambar '+sc.img+'</span><b>'+TokenIdr.formatIdrMicro(sc.cost)+'</b></div><div style="color:var(--muted);margin-top:4px">Profil '+TokenIdr.getProfile()+' • kurs Rp '+TokenIdr.formatTokens(TokenIdr.getFxRate())+' — pada profil SIMULASI biaya efektif Rp 0 (free tier).</div>'}
/* --- Command Palette --- */
function paletteItems(q){const query=(q||'').toLowerCase();const out=[{kind:'theme',ref:'light',label:'Tema Terang — Apple Liquid Glass',sub:'Tampilan • Frosted Quartz Light Mode'},{kind:'theme',ref:'dark',label:'Tema Gelap — Apple Liquid Glass',sub:'Tampilan • Titanium Midnight Dark Mode'},{kind:'theme',ref:'system',label:'Tema Otomatis — Ikuti Sistem',sub:'Tampilan • Sinkron OS prefers-color-scheme'}];Object.keys(AGENTS).forEach(k=>{out.push({kind:'agent',ref:k,label:AGENTS[k].name,sub:'Node agen — buka drawer'})});stories.forEach(st=>{out.push({kind:'story',ref:st.id,label:st.id+' — '+st.title,sub:'Cerita — buka Story Inspector'})});ANCHORS.forEach(a=>{out.push({kind:'anchor',ref:a[0],label:a[0]+' — '+a[1],sub:'Anchor beku — lompat ke panel Anchor'})});GLOSSARY.forEach(g=>{out.push({kind:'gloss',ref:g[0],label:g[0],sub:'Glosarium — '+g[1].slice(0,64)+'…'})});return out.filter(it=>!query||(it.label+' '+it.sub).toLowerCase().indexOf(query)>=0).slice(0,14)}
function renderPalette(){$('paletteList').innerHTML=paletteItems($('paletteInput').value).map(it=>'<button class="paletteItem" data-action="palette-go" data-kind="'+it.kind+'" data-ref="'+it.ref.replace(/"/g,'')+'"><span style="color:var(--text)">'+it.label+'</span><span>'+it.sub+'</span></button>').join('')||'<p style="font-size:13px;color:var(--muted)">Tidak ada hasil — coba kata kunci lain.</p>'}
function openPalette(){$('palette').classList.add('open');renderPalette();setTimeout(()=>$('paletteInput').focus(),30)}
function closePalette(){$('palette').classList.remove('open')}
function paletteGo(kind,ref){closePalette();if(kind==='theme'&&window.McTheme){window.McTheme.setTheme(ref,false);return}if(kind==='agent'){switchTab('live');openDrawer(ref)}else if(kind==='story'){switchTab('pipeline');setTimeout(()=>openInspector(ref),60)}else if(kind==='anchor'){switchTab('live');activateSubPanel('anchor');const el=document.querySelector('[data-subpanel="anchor"]');if(el)el.scrollIntoView({behavior:'smooth',block:'start'})}else if(kind==='gloss'){switchTab('live');activateSubPanel('gloss');const f=$('glossFilter');if(f){f.value=ref;renderGlossary(ref)}const el=document.querySelector('[data-subpanel="gloss"]');if(el)el.scrollIntoView({behavior:'smooth',block:'start'})}}
function activateSubPanel(name){document.querySelectorAll('.subTabBtn').forEach(b=>b.classList.toggle('active',b.getAttribute('data-panel')===name));document.querySelectorAll('.subPanel').forEach(pn=>pn.classList.toggle('active',pn.getAttribute('data-subpanel')===name))}
/* --- Filter lapisan graph & Spotlight --- */
function applyGraphFilter(f){document.querySelectorAll('#graph svg path[data-edge-from]').forEach(pth=>{const from=pth.getAttribute('data-edge-from'),to=pth.getAttribute('data-edge-to'),type=pth.getAttribute('data-edge-type');const learn=pth.classList.contains('learnEdge');let show=true;if(f==='core')show=!learn&&['orchestrator','research','architect','writer','lint','gate','visual','renderer','toolrenderer','visualqc','visualauth','human','social','growth'].indexOf(from)>=0&&['research','architect','writer','lint','gate','visual','renderer','toolrenderer','visualqc','visualauth','human','social','growth'].indexOf(to)>=0;else if(f==='revision')show=(type==='FEEDBACK'||type==='GATE');else if(f==='oversight')show=(from==='rnd'||to==='rnd'||from==='ops'||to==='ops'||from==='frontendqa'||to==='frontendqa');pth.classList.toggle('edge-filtered',!show);pth.classList.toggle('bus-lit',f!=='all'&&show&&pth.classList.contains('busEdge'))})}
function spotlight(agent,on){document.querySelectorAll('.agentNode').forEach(n=>{const k=n.getAttribute('data-agent');n.classList.toggle('node-dim',on&&k!==agent)});document.querySelectorAll('#graph svg path[data-edge-from]').forEach(pth=>{if(!on){pth.classList.remove('edge-dim','edge-hot','bus-lit');return}const hit=pth.getAttribute('data-edge-from')===agent||pth.getAttribute('data-edge-to')===agent;pth.classList.toggle('edge-hot',hit);pth.classList.toggle('edge-dim',!hit);pth.classList.toggle('bus-lit',hit&&pth.classList.contains('busEdge'))})}
/* --- Growth Brain: tren interaktif + donat --- */
let trendMetric='views',trendChannel='all';
function trendSeries(){const ch=GROWTH_TREND.channels[trendChannel]||GROWTH_TREND.channels.all;if(trendMetric==='views')return{vals:ch.views,fmt:v=>TokenIdr.formatTokens(v)+' views'};if(trendMetric==='save')return{vals:ch.save,fmt:v=>String(v).replace('.',',')+'% save rate'};return{vals:ch.views.map((v,i)=>Math.round(GROWTH_TREND.costPerDayIdr[i]/v*100000)/100),fmt:v=>TokenIdr.formatIdrMicro(v)+' per 1.000 views'}}
function renderTrend(){const svg=$('trendChart');if(!svg)return;const ser=trendSeries();const vals=ser.vals;const min=Math.min.apply(null,vals),max=Math.max.apply(null,vals);const pad=(max-min)*0.15||1;const lo=min-pad,hi=max+pad;const pts=vals.map((v,i)=>[20+i*(460/13),150-((v-lo)/(hi-lo))*120]);const line=pts.map(pt=>pt[0].toFixed(1)+','+pt[1].toFixed(1)).join(' ');svg.innerHTML='<polyline points="'+line+'" fill="none" stroke="#35C48D" stroke-width="3"/>'+pts.map((pt,i)=>'<circle class="trendDot" data-action="trend-point" data-i="'+i+'" cx="'+pt[0].toFixed(1)+'" cy="'+pt[1].toFixed(1)+'" r="6" fill="var(--bg-elev)" stroke="var(--accent)" stroke-width="2.5"/>').join('')+'<text x="12" y="18" fill="var(--accent-text)" font-size="11">'+(trendMetric==='views'?'Views':trendMetric==='save'?'Save Rate %':'Efisiensi Rp / 1.000 Views')+' — '+(trendChannel==='all'?'Semua kanal':trendChannel)+'</text><text x="12" y="182" fill="var(--muted)" font-size="10">1 Des — 14 Des (simulasi) • arahkan / ketuk titik untuk rincian per hari</text>'}
function showTrendTip(i,evt){const ser=trendSeries();const tip=$('trendTip');if(!tip)return;tip.innerHTML='<b>'+GROWTH_TREND.days[i]+'</b><br>'+ser.fmt(ser.vals[i])+'<br><span style="color:var(--muted)">Biaya hari itu: '+TokenIdr.formatIdrMacro(GROWTH_TREND.costPerDayIdr[i])+' (mock)</span>';tip.classList.add('show');const wrap=tip.parentElement.getBoundingClientRect();if(evt){tip.style.left=Math.min(wrap.width-190,Math.max(4,evt.clientX-wrap.left+10))+'px';tip.style.top=Math.max(4,evt.clientY-wrap.top-64)+'px'}}
function donutSelect(seg){document.querySelectorAll('.donutSeg').forEach(c=>c.classList.toggle('seg-off',c.getAttribute('data-seg')!==seg));const info=$('donutInfo');const map={proven:['70% Proven',wins.length+' hipotesis menang terdaftar di Winning Hypotheses — pola terbukti yang dieksploitasi mayoritas.'],adjacent:['20% Adjacent','Wilayah bersebelahan (horor kantor, POV ojol malam) — hipotesisnya naik ke Winning setelah terbukti pada 5 post pembanding atau lebih.'],wild:['10% Wild','Eksperimen liar format & niche — porsi kecil supaya kegagalannya murah dan temuannya tetap tercatat di growth_memory.']};if(info&&map[seg])info.innerHTML='<b>'+map[seg][0]+'</b> — '+map[seg][1];document.querySelectorAll('.hyp.win').forEach(h=>h.classList.toggle('seg-hl',seg==='proven'))}
/* --- Kalkulator anggaran Tab 4 --- */
function calcRows(storiesPerDay,revisions,images){const passes=1+revisions;const rows=[];TokenIdr.AGENT_USAGE.forEach(u=>{let mult=1;if(u.key==='writer'||u.key==='gate')mult=passes;else if(u.key==='visual')mult=images;else if(u.per==='cerita')mult=1;const cls=(TokenIdr.getProfile()==='SIMULASI'&&u.simClass)?u.simClass:u.modelClass;const cost=TokenIdr.calculateRunCostIdr({modelClass:u.modelClass,inputTokens:u.inputTokens*mult,outputTokens:u.outputTokens*mult,images:u.images*mult});rows.push({name:u.name+(u.key==='writer'||u.key==='gate'?' ('+passes+' pass)':''),cls:TokenIdr.RATES[cls].label,tin:u.inputTokens*mult,tout:u.outputTokens*mult,img:u.images*mult,cost:cost})});return rows}
function renderCalc(){const spEl=$('calcStories');if(!spEl)return;const spd=parseInt(spEl.value,10),rev=parseInt($('calcRevisions').value,10),img=parseInt($('calcImages').value,10),fx=parseInt($('calcFx').value,10);TokenIdr.setFxRate(fx);$('calcStoriesVal').textContent=spd;$('calcRevVal').textContent=rev;$('calcImgVal').textContent=img;$('calcFxVal').textContent=TokenIdr.formatTokens(fx);const rows=calcRows(spd,rev,img);const perStory=rows.reduce((a,r)=>a+r.cost,0);const monthly=perStory*spd*30;const cap=TokenIdr.getCapIdr();const pct=cap>0?Math.round(monthly/cap*1000)/10:0;const runway=monthly>0?Math.floor(TokenIdr.TIER1_BALANCE_IDR/(monthly/30)):0;$('calcTable').innerHTML=rows.map(r=>'<tr><td>'+r.name+'</td><td>'+r.cls+'</td><td>'+TokenIdr.formatTokens(r.tin)+'</td><td>'+TokenIdr.formatTokens(r.tout)+'</td><td>'+r.img+'</td><td>'+TokenIdr.formatIdrMicro(r.cost)+'</td></tr>').join('');$('calcOut').innerHTML='Biaya per cerita: <b>'+TokenIdr.formatIdrMicro(perStory)+'</b><br>Proyeksi bulanan ('+spd+' cerita/hari × 30 hari): <b>'+TokenIdr.formatIdrMacro(monthly)+'</b><br>Terhadap plafon '+TokenIdr.formatIdrMacro(cap)+': <b>'+String(pct).replace('.',',')+'%</b>'+(pct>100?' — <span style="color:var(--red-text)">MELEBIHI PLAFON: circuit breaker A6 akan menahan run.</span>':'')+'<br>Saldo awal Tier 1 '+TokenIdr.formatIdrMacro(TokenIdr.TIER1_BALANCE_IDR)+' bertahan kira-kira <b>'+(monthly>0?runway+' hari':'tidak terbatas (Rp 0)')+'</b> pada laju ini.<br><span style="color:var(--muted)">Profil '+TokenIdr.getProfile()+' — pada SIMULASI biaya efektif Rp 0 (free tier); ganti profil di Top Command Bar untuk angka PRODUKSI.</span>';renderCosts()}
/* --- Delegasi aksi v14 (listener tambahan; handler v13 tidak diubah) --- */
document.addEventListener('click',function(e){
  const el=e.target.closest('[data-action]');if(!el)return;const a=el.getAttribute('data-action');
  if(a==='profile')setProfile(el.getAttribute('data-profile'));
  else if(a==='palette-open')openPalette();
  else if(a==='palette-close')closePalette();
  else if(a==='palette-go')paletteGo(el.getAttribute('data-kind'),el.getAttribute('data-ref'));
  else if(a==='kpi-jump'){switchTab(el.getAttribute('data-tab'));renderBentoBars()}
  else if(a==='subtab')activateSubPanel(el.getAttribute('data-panel'));
  else if(a==='graph-filter'){document.querySelectorAll('[data-action="graph-filter"]').forEach(b=>b.classList.toggle('active',b===el));applyGraphFilter(el.getAttribute('data-filter'))}
  else if(a==='edge-label-toggle'){const g=$('graph');const off=g.classList.toggle('labels-off');el.textContent='Label Garis: '+(off?'OFF':'ON');el.setAttribute('data-state',off?'off':'on');el.setAttribute('aria-pressed',off?'false':'true')}
  else if(a==='feed-toggle'){const d=$('feedDock');const col=d.classList.toggle('collapsed');el.textContent=col?'Buka Feed':'Lipat Feed';el.setAttribute('aria-expanded',col?'false':'true')}
  else if(a==='sim-speed'){simSpeedMode=el.getAttribute('data-speed');document.querySelectorAll('[data-action="sim-speed"]').forEach(b=>b.classList.toggle('active',b===el));if(simSpeedMode!=='manual'){const b=$('simStepBtn');if(b)b.style.display='none';if(stepResolve)simStepNext()}toast('Kecepatan simulasi: '+(simSpeedMode==='manual'?'Langkah Manual':simSpeedMode+'×'))}
  else if(a==='sim-step')simStepNext();
  else if(a==='kanban-filter'){window.__kanbanGenre=el.getAttribute('data-genre');document.querySelectorAll('[data-action="kanban-filter"]').forEach(b=>b.classList.toggle('active',b===el));renderKanban()}
  else if(a==='col-pick'){window.__kanbanCol=parseInt(el.getAttribute('data-col-idx'),10);renderKanban()}
  else if(a==='part')setPart(parseInt(el.getAttribute('data-part'),10));
  else if(a==='vn-play'){const bub=el.closest('.vnBubble');if(bub){bub.classList.add('playing');setTimeout(()=>bub.classList.remove('playing'),2400);toast('Memutar pesan suara (simulasi gelombang suara)')}}
  else if(a==='copy-caption'||a==='copy-comment'){const txt=a==='copy-caption'?$('captionText').textContent:$('firstComment').textContent;const done=()=>toast(a==='copy-caption'?'Caption tersalin ke papan klip':'Komentar pertama tersalin ke papan klip');if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(done,done);else done()}
  else if(a==='trend-metric'){trendMetric=el.getAttribute('data-metric');document.querySelectorAll('[data-action="trend-metric"]').forEach(b=>b.classList.toggle('active',b===el));renderTrend()}
  else if(a==='trend-channel'){trendChannel=el.getAttribute('data-channel');document.querySelectorAll('[data-action="trend-channel"]').forEach(b=>b.classList.toggle('active',b===el));renderTrend()}
  else if(a==='trend-point')showTrendTip(parseInt(el.getAttribute('data-i'),10),e);
  else if(a==='donut-seg')donutSelect(el.getAttribute('data-seg'));
  if(e.target.id==='palette')closePalette();
});
document.addEventListener('mouseover',function(e){const n=e.target.closest?e.target.closest('.agentNode'):null;if(n)spotlight(n.getAttribute('data-agent'),true);const d=e.target.closest?e.target.closest('.trendDot'):null;if(d)showTrendTip(parseInt(d.getAttribute('data-i'),10),e)});
document.addEventListener('mouseout',function(e){if(e.target.closest&&e.target.closest('.agentNode'))spotlight(null,false);if(e.target.closest&&e.target.closest('.trendDot')){const t=$('trendTip');if(t)t.classList.remove('show')}});
document.addEventListener('focusin',function(e){const n=e.target.closest?e.target.closest('.agentNode'):null;if(n)spotlight(n.getAttribute('data-agent'),true)});
document.addEventListener('focusout',function(){spotlight(null,false)});
document.addEventListener('input',function(e){
  if(e.target.id==='glossFilter')renderGlossary(e.target.value);
  else if(e.target.id==='kanbanSearch'){window.__kanbanQuery=e.target.value;renderKanban()}
  else if(e.target.id==='paletteInput')renderPalette();
  else if(['calcStories','calcRevisions','calcImages','calcFx'].indexOf(e.target.id)>=0)renderCalc();
});
document.addEventListener('keydown',function(e){
  if((e.ctrlKey||e.metaKey)&&(e.key==='k'||e.key==='K')){e.preventDefault();openPalette()}
  else if(e.key==='Escape')closePalette();
  else if($('inspector')&&$('inspector').classList.contains('open')&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){if(e.key==='ArrowRight')changeSlide(1);else if(e.key==='ArrowLeft')changeSlide(-1)}
});
/* Inisialisasi v14 — DOM sudah terurai (script di akhir body); render awal panel baru. */
window.__kanbanGenre='all';window.__kanbanQuery='';window.__kanbanCol=0;
renderBentoBars();renderCosts();renderTrend();renderCalc();

/* --- WP-V15-2: skala artboard 1780x980 agar muat lebar kontainer (geometri internal tetap) --- */
function fitGraph(){const wrap=document.getElementById('graph');const scaler=document.getElementById('graphScaler');if(!wrap||!scaler)return;if(document.body.classList.contains('fs-active')){applyFsTransform();return}const w=wrap.clientWidth;if(!w)return;const s=w/1780;const h=Math.round(980*s);scaler.style.transform='scale('+s+')';wrap.style.height=(window.innerWidth>700?Math.max(760,h):h)+'px'}
window.addEventListener('resize',fitGraph);fitGraph();

/* ================= WP-V15-3 — Full Screen Live Workspace Terpadu =================
   Pemetaan nama bersih agen, ID graph, label edge -> node, anchor/glosarium -> node penegak,
   ringkasan token per agen (dari TokenIdr.AGENT_USAGE), fullscreen + HUD + dock + zoom/pan. */
const AGENT_CLEAN={orchestrator:'Orchestrator',research:'Research Brief',architect:'Story Architect',writer:'Chat Writer',lint:'script_lint.py',gate:'Quality Gate',visual:'Visual Evidence',renderer:'Renderer & Archivist',toolrenderer:'tool-renderer',visualqc:'visual_qc.py',visualauth:'Visual Authenticity QC',human:'Human Gate',social:'Social Media Officer',growth:'Growth Analyst',ops:'Ops Guardian',rnd:'System R&D',frontendqa:'Frontend QA'};
const AGENT_GRAPH_ID={orchestrator:'orchestrator',research:'research-brief',architect:'story-architect',writer:'chat-writer',lint:'tool-script-lint',gate:'quality-gate',visual:'visual-evidence',renderer:'renderer-archivist',toolrenderer:'tool-renderer',visualqc:'tool-visual-qc',visualauth:'visual-authenticity-qc',social:'social-media-officer',human:'human-gate',growth:'growth-analyst',ops:'ops-guardian',rnd:'system_research_development',frontendqa:'frontend_qa_uiux'};
const EDGE_NAME_TO_KEY={'Growth Analyst':'growth','Human Gate':'human','System R&D':'rnd','Frontend QA':'frontendqa','Ops Guardian':'ops','Research Brief':'research','Social Media Officer':'social','Orchestrator':'orchestrator','Story Architect':'architect','Quality Gate':'gate','Chat Writer':'writer','script_lint (Anchor A2)':'lint','Visual Evidence':'visual','Renderer & Archivist':'renderer','Visual Authenticity QC':'visualauth','tool-renderer':'toolrenderer','visual_qc (Anchor A3)':'visualqc'};
const AGENT_TOKEN_KEYS={research:['research','research2'],architect:['architect'],writer:['writer'],gate:['gate'],visual:['visual'],visualauth:['visualauth'],social:['social'],growth:['growth']};
const ANCHOR_NODE={A1:'lint',A2:'lint',A3:'visualqc',A4:'gate',A5:'visualauth',A6:'orchestrator',A7:'social',A8:'frontendqa',A9:'toolrenderer',A10:'writer'};
const GLOSS_NODE={'DLQ (Dead Letter Queue)':'human','Anchor (beku)':'human','Edge (garis hubungan)':'orchestrator','Fan-out':'visual','Fan-in':'renderer','Feedback (umpan balik)':'gate','Gate / Gerbang':'gate','hook_qc — Hook & Cliffhanger':'gate','Quality Gate':'gate','Visual QC (visual_qc.py)':'visualqc','Circuit breaker':'orchestrator','Autopilot & Mode Kalibrasi':'human','Human Gate':'human','Mode LIVE (data sungguhan)':'human','Growth Brain / growth_memory':'growth','Winning Hypotheses':'growth','Kill List':'growth','Idempoten':'social','Story Inspector':'frontendqa','Anchor A1–A10':'human','Outer Loop (lingkaran luar)':'rnd','Router / Supervisor (Orchestrator)':'orchestrator','Lint (script_lint.py)':'lint','Reveal & Cliffhanger':'writer','Riset dua tahap':'research','TheFake':'toolrenderer','Arsitek Cerita (Story Architect)':'architect','Ops Guardian (Penjaga Operasional)':'ops','Buku fakta seri (series bible)':'architect','renderer/ Node.js (mesin render utama)':'toolrenderer','SIMULATION_GUARD (pengaman simulasi)':'orchestrator','QC Pass Rate':'gate','Rute Model (routing)':'orchestrator','Laju bakar (burn rate)':'ops'};
var currentDrawerAgent=null;
function edgeLabelTarget(label){if(!label)return null;const p=String(label).split(' — ')[0];return EDGE_NAME_TO_KEY[p]||null}
function drawerEdgeList(list,selfKey){return (list||[]).map(x=>{const t=edgeLabelTarget(x);if(t)return '<button class="edgeJump" data-action="jump-node" data-node="'+t+'" data-peer="'+selfKey+'">'+x+'<span class="ejHint">Lompat ke '+(AGENT_CLEAN[t]||t)+'</span></button>';return '<div class="edgeText">&bull; '+x+'</div>'}).join('')}
function agentUsageSummary(k){const keys=AGENT_TOKEN_KEYS[k]||[];let tin=0,tout=0,img=0,sim=0,prod=0;keys.forEach(key=>{const u=TokenIdr.usageFor(key);if(!u)return;tin+=u.inputTokens;tout+=u.outputTokens;img+=u.images;sim+=TokenIdr.calculateRunCostIdr({modelClass:u.modelClass,inputTokens:u.inputTokens,outputTokens:u.outputTokens,images:u.images,profile:'SIMULASI'});prod+=TokenIdr.calculateRunCostIdr({modelClass:u.modelClass,inputTokens:u.inputTokens,outputTokens:u.outputTokens,images:u.images,profile:'PRODUKSI'})});return{keys:keys,tin:tin,tout:tout,img:img,sim:Math.round(sim*100)/100,prod:Math.round(prod*100)/100}}
function pinNode(k){document.querySelectorAll('.agentNode').forEach(n=>n.classList.toggle('node-pinned',n.getAttribute('data-agent')===k))}
/* --- Fullscreen: API asli dengan fallback class body.is-live-fullscreen --- */
var fsMode=null,fsZoom=1,fsTx=0,fsTy=0,fsSyncTimer=null;
function isFsActive(){return document.body.classList.contains('fs-active')}
function syncFsHud(){const tk=$('hudTokens');if(!tk)return;const ti=TODAY_BY_CLASS.reduce((a,r)=>a+r.inputTokens,0);const to=TODAY_BY_CLASS.reduce((a,r)=>a+r.outputTokens,0);tk.textContent=TokenIdr.formatTokens(ti+to)+' token';const hc=$('hudCost');if(hc)hc.textContent=TokenIdr.formatIdrMacro(TokenIdr.sumCostIdr(TODAY_BY_CLASS));const cap=TokenIdr.getCapIdr();const used=(RpcClient.isLiveMode()&&window.__MC_LAST_COST__)?Math.round(window.__MC_LAST_COST__.last30dCostIdr||0):(TokenIdr.getProfile()==='PRODUKSI'?MONTH_BUDGET.usedIdr:0);const hb=$('hudBudget');if(hb)hb.textContent=TokenIdr.formatIdrMacro(used)+' / '+TokenIdr.formatIdrMacro(cap);const hp=$('hudProfile');if(hp){const md=(typeof SupabaseLive!=='undefined')?SupabaseLive.getMode():'mock';hp.textContent=TokenIdr.getProfile()+' • '+(md==='mock'?'MOCK':(md==='live-anon'?'LIVE':'LIVE Admin'))};const fh=$('fsHumanBar');if(fh)fh.classList.toggle('armed',!!($('humanBar')&&$('humanBar').classList.contains('open')));const zl=$('fsZoomLabel');if(zl)zl.textContent=Math.round(fsZoom*100)+'%'}
function applyFsTransform(){const wrap=$('graph'),scaler=$('graphScaler');if(!wrap||!scaler)return;wrap.style.height='';const w=wrap.clientWidth,hh=wrap.clientHeight;if(!w||!hh)return;const base=Math.min(w/1780,hh/980);const sc=base*fsZoom;scaler.style.transform='translate('+fsTx+'px,'+fsTy+'px) scale('+sc+')';syncFsHud()}
function fsFit(){fsZoom=1;const wrap=$('graph');if(!wrap){applyFsTransform();return}wrap.style.height='';const w=wrap.clientWidth,hh=wrap.clientHeight;if(!w||!hh){applyFsTransform();return}const base=Math.min(w/1780,hh/980);fsTx=Math.round((w-1780*base)/2);fsTy=Math.round((hh-980*base)/2);applyFsTransform()}
function centerNode(k){if(!isFsActive())return;const wrap=$('graph');const n=document.querySelector('.agentNode[data-agent="'+k+'"]');if(!wrap||!n)return;wrap.style.height='';const w=wrap.clientWidth,hh=wrap.clientHeight;if(!w||!hh)return;const base=Math.min(w/1780,hh/980);const sc=base*fsZoom;const cx=n.offsetLeft+n.offsetWidth/2,cy=n.offsetTop+n.offsetHeight/2;fsTx=Math.round(w/2-cx*sc);fsTy=Math.round(hh/2-cy*sc);applyFsTransform()}
function syncDockBtns(){document.querySelectorAll('[data-action="fs-dock"]').forEach(b=>{const d=b.getAttribute('data-dock');let on=false;if(d==='agent')on=!!($('drawer')&&$('drawer').classList.contains('open'));else on=document.body.classList.contains('fs-dock-'+d);b.setAttribute('aria-pressed',on?'true':'false')})}
function setFsActive(on,mode){fsMode=on?(mode||'api'):null;document.body.classList.toggle('fs-active',on);document.body.classList.toggle('is-live-fullscreen',!!(on&&mode==='fallback'));const b=$('fsToggleBtn');if(b)b.setAttribute('aria-pressed',on?'true':'false');if(on){switchTab('live');fsFit();syncFsHud();syncDockBtns();if(fsSyncTimer)clearInterval(fsSyncTimer);fsSyncTimer=setInterval(syncFsHud,900)}else{if(fsSyncTimer){clearInterval(fsSyncTimer);fsSyncTimer=null}document.body.classList.remove('fs-dock-feed','fs-dock-gloss','fs-dock-anchor');const ep=$('edgePanel');if(ep)ep.classList.remove('open');fitGraph()}}
function enterFullscreen(){if(isFsActive())return;const el=document.documentElement;let settled=false;const fallback=()=>{if(settled||isFsActive())return;settled=true;setFsActive(true,'fallback');toast('Fullscreen API tidak tersedia/ditolak — memakai mode layar penuh cadangan')};try{if(el.requestFullscreen){const pr=el.requestFullscreen();if(pr&&pr.catch)pr.catch(fallback);setTimeout(()=>{if(!isFsActive()&&!document.fullscreenElement)fallback()},700)}else fallback()}catch(e){fallback()}}
function exitFullscreen(){if(document.fullscreenElement){try{document.exitFullscreen()}catch(e){}}if(isFsActive())setFsActive(false)}
document.addEventListener('fullscreenchange',function(){if(document.fullscreenElement){if(!isFsActive())setFsActive(true,'api');else if(fsMode==='fallback'){fsMode='api';document.body.classList.remove('is-live-fullscreen');applyFsTransform()}}else if(isFsActive()&&fsMode!=='fallback')setFsActive(false)});
/* --- Dock panel di dalam fullscreen --- */
function fsDock(name){if(name==='agent'){const d=$('drawer');if(d&&d.classList.contains('open'))closeDrawer();else openDrawer(currentDrawerAgent||'writer');syncDockBtns();return}const cls='fs-dock-'+name;const willOpen=!document.body.classList.contains(cls);if(name==='feed'&&willOpen){const fd=$('feedDock');if(fd)fd.classList.remove('collapsed')}if(name==='gloss'&&willOpen)activateSubPanel('gloss');if(name==='anchor'&&willOpen)activateSubPanel('anchor');document.body.classList.toggle(cls,willOpen);syncDockBtns()}
/* --- Sorot / lompat / inspeksi edge --- */
function highlightNode(k){if(!k||!AGENTS[k])return;pinNode(k);switchTab('live');if(isFsActive())centerNode(k);else{const n=document.querySelector('.agentNode[data-agent="'+k+'"]');if(n)n.scrollIntoView({behavior:'smooth',block:'center'})}toast('Node tersorot: '+(AGENT_CLEAN[k]||k))}
function jumpToNode(target,peer){if(!target||!AGENTS[target])return;openDrawer(target);document.querySelectorAll('#graph svg path.graphEdge').forEach(pth=>{const f=pth.getAttribute('data-edge-from'),t=pth.getAttribute('data-edge-to');pth.classList.toggle('edge-jump',(f===peer&&t===target)||(f===target&&t===peer))});pinNode(target);if(isFsActive())centerNode(target)}
function edgePayloadText(from,to){const gi=GRAPH_INFO[to];if(gi)for(let i=0;i<gi.inn.length;i++){if(edgeLabelTarget(gi.inn[i])===from)return gi.inn[i]}const go=GRAPH_INFO[from];if(go)for(let i=0;i<go.out.length;i++){if(edgeLabelTarget(go.out[i])===to)return go.out[i]}return null}
function inspectEdge(from,to,type){if(!from||!to)return;let tp=type||'';document.querySelectorAll('#graph svg path.graphEdge').forEach(pth=>{const hit=pth.getAttribute('data-edge-from')===from&&pth.getAttribute('data-edge-to')===to;pth.classList.toggle('edge-inspect',hit);if(hit&&!tp)tp=pth.getAttribute('data-edge-type')||''});const payload=edgePayloadText(from,to);const html='<div><b>'+(AGENT_CLEAN[from]||from)+'</b> &rarr; <b>'+(AGENT_CLEAN[to]||to)+'</b>'+(tp?' • tipe <b>'+tp+'</b>':'')+'</div>'+(payload?'<div style="margin-top:5px">'+payload+'</div>':'<div style="margin-top:5px">Tidak ada label payload tekstual untuk pasangan ini di GRAPH_INFO — kontrak mengikuti tipe edge pada graph.</div>');const ep=$('edgePanel');if(ep){$('edgePanelBody').innerHTML=html;ep.classList.add('open')}const ei=$('dEdgeInfo');if(ei&&$('drawer')&&$('drawer').classList.contains('open'))ei.innerHTML='<h4 style="margin:18px 0 8px">Kontrak Edge Terpilih</h4><div style="background:var(--inset);border:1px solid var(--line);border-radius:10px;padding:12px 13px;font-size:12.5px;line-height:1.6">'+html+'</div>';pinNode(to)}
/* --- Delegasi aksi WP-V15-3 --- */
document.addEventListener('click',function(e){
  const el=e.target.closest?e.target.closest('[data-action]'):null;if(!el)return;const a=el.getAttribute('data-action');
  if(a==='fs-toggle'){if(isFsActive())exitFullscreen();else enterFullscreen()}
  else if(a==='fs-exit')exitFullscreen();
  else if(a==='fs-dock')fsDock(el.getAttribute('data-dock'));
  else if(a==='fs-speed'){const sp=el.getAttribute('data-speed');simSpeedMode=sp;document.querySelectorAll('[data-action="sim-speed"],[data-action="fs-speed"]').forEach(b=>b.classList.toggle('active',b.getAttribute('data-speed')===sp));if(sp!=='manual'){const b=$('simStepBtn');if(b)b.style.display='none';if(stepResolve)simStepNext()}toast('Kecepatan simulasi: '+(sp==='manual'?'Step (Langkah Manual)':sp+'×'))}
  else if(a==='fs-zoom'){const z=el.getAttribute('data-zoom');if(z==='in'){fsZoom=Math.min(2.5,Math.round((fsZoom+0.25)*100)/100);applyFsTransform()}else if(z==='out'){fsZoom=Math.max(0.4,Math.round((fsZoom-0.25)*100)/100);applyFsTransform()}else if(z==='fit')fsFit()}
  else if(a==='jump-node')jumpToNode(el.getAttribute('data-node'),el.getAttribute('data-peer'));
  else if(a==='center-node'){const k=el.getAttribute('data-node')||currentDrawerAgent;if(k){pinNode(k);if(isFsActive())centerNode(k);else highlightNode(k)}}
  else if(a==='highlight-node')highlightNode(el.getAttribute('data-node'));
  else if(a==='inspect-edge')inspectEdge(el.getAttribute('data-from'),el.getAttribute('data-to'),el.getAttribute('data-type'));
  else if(a==='edge-close'){const ep=$('edgePanel');if(ep)ep.classList.remove('open');document.querySelectorAll('#graph svg path.edge-inspect').forEach(pth=>pth.classList.remove('edge-inspect'))}
});
document.addEventListener('keydown',function(e){
  const ae=document.activeElement;const tag=ae?ae.tagName:'';const typing=/INPUT|TEXTAREA|SELECT/.test(tag)||!!(ae&&ae.isContentEditable);
  if((e.key==='f'||e.key==='F')&&!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(isFsActive())exitFullscreen();else enterFullscreen()}
  else if(e.key==='Escape'&&isFsActive()&&fsMode==='fallback')exitFullscreen();
});
/* --- Drag-to-pan pada panggung graph (mode layar penuh) --- */
(function(){const wrap=$('graph');if(!wrap)return;let drag=null;
  wrap.addEventListener('pointerdown',function(e){if(!isFsActive())return;const t=e.target;const ok=t===wrap||(t.classList&&(t.classList.contains('graphArtboard')||t.classList.contains('laneBand')||t.classList.contains('graphSvg')));if(!ok)return;drag={x:e.clientX,y:e.clientY,tx:fsTx,ty:fsTy};wrap.classList.add('panning')});
  window.addEventListener('pointermove',function(e){if(!drag)return;fsTx=drag.tx+(e.clientX-drag.x);fsTy=drag.ty+(e.clientY-drag.y);applyFsTransform()});
  window.addEventListener('pointerup',function(){if(drag){drag=null;wrap.classList.remove('panning')}});
})();
/* --- Inisialisasi WP-V15-3: garis edge dapat diklik untuk inspeksi kontrak --- */
const __hbObs=$('humanBar');if(__hbObs&&window.MutationObserver)new MutationObserver(()=>syncFsHud()).observe(__hbObs,{attributes:true,attributeFilter:['class']});
document.querySelectorAll('#graph svg path[data-edge-from]').forEach(pth=>{pth.setAttribute('data-action','inspect-edge');pth.setAttribute('data-from',pth.getAttribute('data-edge-from'));pth.setAttribute('data-to',pth.getAttribute('data-edge-to'));pth.setAttribute('data-type',pth.getAttribute('data-edge-type')||'')});
syncFsHud();

/* ================= v16.2 — Antrean Pemicu Manual "Jalankan Cerita Sekarang" (run_requests) ================= */
let triggerRunBusy = false;
window.__MC_MOCK_RUN_REQUESTS__ = [];
function resetMockRunQueue(){
  window.__MC_MOCK_RUN_REQUESTS__ = [];
}
function getVisibleRunRequests(){
  if(RpcClient.isLiveMode()) return Array.isArray(window.__MC_LAST_RUN_REQUESTS__) ? window.__MC_LAST_RUN_REQUESTS__ : [];
  return Array.isArray(window.__MC_MOCK_RUN_REQUESTS__) ? window.__MC_MOCK_RUN_REQUESTS__ : [];
}
function hasActiveRunRequest(rows){
  const list = Array.isArray(rows) ? rows : getVisibleRunRequests();
  return list.some(r => r && (r.status === 'pending' || r.status === 'claimed' || r.status === 'running'));
}
function setTriggerButtonsBusy(busy){
  triggerRunBusy = !!busy;
  ['liveRunBtn','sysRunBtn'].forEach(id => { const b = $(id); if(b) b.disabled = !!busy; });
  const lt = $('liveRunBtnText'), st = $('sysRunBtnText');
  if(lt) lt.textContent = busy ? 'Mengirim antrean…' : 'Jalankan Cerita Sekarang';
  if(st) st.textContent = busy ? 'Mengirim antrean…' : 'Jalankan Cerita Sekarang';
}
function renderRunQueue(){
  const el = $('runQueueList');
  if(!el) return;
  const rows = getVisibleRunRequests();
  if(!rows.length){
    el.innerHTML = '<span style="color:var(--muted)">Antrean <code>run_requests</code> kosong — klik <b>Jalankan Cerita Sekarang</b> untuk meminta 1x produksi cerita baru.</span>';
    return;
  }
  el.innerHTML = '<div style="margin-bottom:6px;color:var(--muted)"><b>Antrean run_requests terbaru (' + (RpcClient.isLiveMode() ? 'LIVE Database' : 'Simulasi Sesi') + '):</b></div>'
    + rows.slice(0, 5).map(r => {
      const st = String(r.status || 'pending');
      const cls = (st === 'completed') ? 'ok' : ((st === 'failed' || st === 'cancelled') ? 'fail' : 'run');
      const niche = r.niche_override || 'auto';
      const code = r.story_code ? (' • ' + r.story_code) : '';
      const note = r.note ? (' — ' + String(r.note).slice(0, 80)) : '';
      return '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)">'
        + '<span><span class="tag ' + cls + '">' + st.toUpperCase() + '</span> <b>niche: ' + niche + '</b>' + code + '<span style="color:var(--muted)">' + note + '</span></span>'
        + '<span style="color:var(--faint);font-size:11px">' + String(r.requested_by || 'admin') + '</span></div>';
    }).join('');
}
async function requestProductionRun(sourceAction){
  if(triggerRunBusy) return false;
  const nicheEl = $('runReqNiche'), noteEl = $('runReqNote');
  const niche = (nicheEl && nicheEl.value) ? nicheEl.value : 'auto';
  const note = (noteEl && noteEl.value && noteEl.value.trim()) ? noteEl.value.trim() : null;

  if(RpcClient.isLiveMode()){
    if(await guardLiveWrite()) return false;
    if(hasActiveRunRequest()){
      toast('Masih ada permintaan cerita berstatus pending/berjalan di antrean — tunggu selesai sebelum meminta lagi');
      renderRunQueue();
      return false;
    }
    setTriggerButtonsBusy(true);
    try{
      const created = await RpcClient.rpcRequestRun(
        { niche: niche, story_code: null, note: note },
        { params: { p_niche: niche, p_story_code: null, p_note: note } }
      );
      if(noteEl) noteEl.value = '';
      if(!Array.isArray(window.__MC_LAST_RUN_REQUESTS__)) window.__MC_LAST_RUN_REQUESTS__ = [];
      if(created && typeof created === 'object'){
        window.__MC_LAST_RUN_REQUESTS__.unshift(created);
      }
      renderRunQueue();
      addFeed('Manual_Trigger','QUEUED','—','Rp 0',JSON.stringify({
        rpc: 'rpc_request_run',
        niche_override: niche,
        status: (created && created.status) || 'pending',
        catatan: 'Masuk antrean run_requests; pekerja DAG memproses sampai Human Gate'
      }, null, 2),'run');
      toast('Permintaan Jalankan Cerita Sekarang masuk antrean database (status: pending)');
      await SupabaseLive.refreshLiveData();
      if(sourceAction === 'trigger-run') switchTab('live');
      return true;
    }catch(e){
      toast('Gagal meminta eksekusi cerita: ' + pesanAwam(e));
      return false;
    }finally{
      setTriggerButtonsBusy(false);
    }
  }

  try{ assertSimulationAllowed('rpc_request_run (Jalankan Cerita Sekarang simulasi)'); }
  catch(e){ toast(e.message); return false; }
  RpcClient.rpcRequestRun({ niche: niche, note: note }, { simulated: true });
  const mockRow = {
    id: 'mock-run-' + (window.__MC_MOCK_RUN_REQUESTS__.length + 1),
    story_code: null,
    niche_override: niche,
    requested_by: 'simulasi@lokal',
    note: note || 'Pemicu manual sesi simulasi',
    status: 'pending',
    created_at: new Date().toISOString()
  };
  window.__MC_MOCK_RUN_REQUESTS__.unshift(mockRow);
  renderRunQueue();
  addFeed('Manual_Trigger','SIMULASI','0.1s','Rp 0',JSON.stringify({
    rpc: 'rpc_request_run (stub mock)',
    niche_override: niche,
    status: 'pending',
    source: sourceAction || 'trigger-run'
  }, null, 2),'ok');
  toast('Simulasi: Jalankan Cerita Sekarang masuk antrean run_requests — Research Brief mulai bekerja');
  switchTab('live');
  return true;
}
renderRunQueue();

/* ================= v16.3 — Panel Lapis S Swabelajar, v_error_registry & agent_messages ================= */
let activeMsgFilter = 'ALL';
function classifyGagCode(kelas, pesan){
  const s = (String(kelas || '') + ' ' + String(pesan || '')).toLowerCase();
  if(/gag-ren|visual_fail|render_failed|pillarbox|gag-gam/.test(s)) return 'GAG-REN';
  if(/gag-kom|kedaluwarsa|sla/.test(s)) return 'GAG-KOM';
  if(/gag-qc|inkonsisten/.test(s)) return 'GAG-QC';
  if(/gag-kon|hook_qc|text_qc|script_lint|brief_lint|reject/.test(s)) return 'GAG-KON';
  return 'GAG-SIS';
}
function getVisibleAgentMessages(){
  if(RpcClient.isLiveMode()) return Array.isArray(window.__MC_LAST_AGENT_MESSAGES__) ? window.__MC_LAST_AGENT_MESSAGES__ : [];
  return (typeof MOCK_AGENT_MESSAGES !== 'undefined' && Array.isArray(MOCK_AGENT_MESSAGES)) ? MOCK_AGENT_MESSAGES : [];
}
function getVisibleErrorRegistry(){
  if(RpcClient.isLiveMode()) return Array.isArray(window.__MC_LAST_ERROR_REGISTRY__) ? window.__MC_LAST_ERROR_REGISTRY__ : [];
  return (typeof MOCK_ERROR_REGISTRY !== 'undefined' && Array.isArray(MOCK_ERROR_REGISTRY)) ? MOCK_ERROR_REGISTRY : [];
}
function renderLapisSPanel(){
  const mGrid = $('lapisMetricsGrid'), rbBar = $('lapisRollbackBar'), cChips = $('errorClassChips'), eList = $('errorRegistryList'), aList = $('agentMessagesList');
  if(!mGrid || !aList) return;
  const stList = Array.isArray(stories) ? stories : [];
  const msgList = getVisibleAgentMessages();
  const errList = getVisibleErrorRegistry();

  const qcVals = stList.map(s => Number(s.qc || s.qc_score || 0)).filter(v => v > 0);
  const avgQc = qcVals.length ? (Math.round((qcVals.reduce((a,b)=>a+b,0)/qcVals.length)*10)/10) : '—';
  const dlqN = stList.filter(s => s.col === 'dlq' || s.status === 'failed_dlq' || s.status === 'render_failed').length;
  const dlqPct = stList.length ? (Math.round((dlqN / stList.length)*1000)/10) + '%' : '0%';
  const revVals = stList.map(s => Number(s.retry || s.retry_count || 0));
  const avgRev = revVals.length ? (Math.round((revVals.reduce((a,b)=>a+b,0)/revVals.length)*100)/100) : 0;
  const expN = msgList.filter(m => String(m.topic || '') === 'lapis-s:sla_expired').length;
  const slaPct = msgList.length ? (Math.round(((msgList.length - expN)/msgList.length)*1000)/10) + '%' : '100%';
  const hypTotal = (wins ? wins.length : 0) + (kills ? kills.length : 0);
  const hypSurv = hypTotal ? Math.round(((wins ? wins.length : 0)/hypTotal)*100) + '%' : '100%';
  const mature = stList.length >= 5;

  const badge = $('lapisWindowBadge');
  if(badge) badge.innerHTML = '<span class="dotp"></span>' + (RpcClient.isLiveMode() ? 'LIVE SUPABASE' : 'SIMULASI') + ' &bull; ' + stList.length + ' CERITA (' + (mature ? 'MATANG &ge; 5' : 'OBSERVASI &lt; 5') + ')';

  mGrid.innerHTML = [
    ['M1 &amp; M2 — Kualitas Naskah &amp; Hook', 'Rata-rata QC Teks: <b>' + avgQc + '</b> (ambang &ge; 85, lantai &ge; 70) &bull; Part tanpa reveal: <b>0</b>'],
    ['M3 &amp; M4 — Revisi &amp; Tingkat DLQ', 'Rata-rata revisi Writer: <b>' + avgRev + '&times;</b> (maks 2&times;) &bull; Rasio DLQ: <b>' + dlqPct + '</b>'],
    ['M5, M6 &amp; M12 — Ketahanan Visual', 'Visual QC A3 biner: <b>100,0</b> &bull; Ambang Visual Auth: <b>&ge; 90</b> &bull; Sub-gate Gambar: <b>&ge; 85</b>'],
    ['M7, M9 &amp; M10 — SLA Agen &amp; Memori', 'Temuan QA Terbuka: <b>0</b> &bull; Kepatuhan SLA 24j: <b>' + slaPct + '</b> &bull; Bertahan Hipotesis: <b>' + hypSurv + '</b>']
  ].map(card => '<div class="readyCard"><b>' + card[0] + '</b><div style="font-size:12.5px;color:var(--muted);margin-top:6px;line-height:1.55">' + card[1] + '</div></div>').join('');

  if(rbBar){
    const dlqHigh = stList.length >= 5 && (dlqN / stList.length) > 0.25;
    rbBar.innerHTML = dlqHigh
      ? '<b style="color:var(--amber)">Penjaga Rollback F3-S5:</b> Rasio DLQ melewati 25% pada jendela matang — Orchestrator menjadwalkan peninjauan rollback aturan tingkat (a)/(b) terbaru.'
      : '<b style="color:var(--accent)">Penjaga Rollback F3-S5 &amp; Anti-Goodhart:</b> Seluruh metrik jaga stabil (0 kemunduran lantai komponen, 0 pelanggaran anchor A1&ndash;A10, antrean rollback kosong).';
  }

  const counts = {'GAG-KON':0,'GAG-REN':0,'GAG-QC':0,'GAG-SIS':0,'GAG-KOM':0};
  errList.forEach(e => { const c = classifyGagCode(e.kelas, e.pesan); counts[c] = (counts[c] || 0) + 1; });
  if(cChips){
    cChips.innerHTML = Object.keys(counts).map(k => '<span class="tag ' + (counts[k] >= 3 ? 'fail' : (counts[k] > 0 ? 'run' : 'ok')) + '">' + k + ': ' + counts[k] + '</span>').join('');
  }
  if(eList){
    eList.innerHTML = errList.length
      ? errList.slice(0, 6).map(e => {
          const code = classifyGagCode(e.kelas, e.pesan);
          return '<div style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="tag run">' + code + '</span> <b>' + String(e.id_referensi || '—') + '</b> <span style="color:var(--muted)">(' + String(e.sumber || '') + ')</span><div style="color:var(--muted);margin-top:2px">' + String(e.pesan || '').slice(0, 150) + '</div></div>';
        }).join('')
      : '<span style="color:var(--muted)">Registri kesalahan bersih — belum ada kegagalan tercatat di <code>v_error_registry</code>.</span>';
  }

  const filtered = activeMsgFilter === 'ALL' ? msgList : msgList.filter(m => m && m.msg_type === activeMsgFilter);
  aList.innerHTML = filtered.length
    ? filtered.slice(0, 10).map(m => {
        const tp = String(m.msg_type || 'INFO');
        const st = String(m.status || 'open');
        const cls = tp === 'LEARNING_SHARE' ? 'ok' : (tp === 'PROBLEM_REPORT' ? 'fail' : 'run');
        return '<div class="agentMsgRow" style="padding:7px 0;border-bottom:1px solid var(--line)">'
          + '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap">'
          + '<span><span class="tag ' + cls + '">' + tp + '</span> <b>' + String(m.from_agent || '') + '</b> &rarr; <b>' + String(m.to_agent || 'semua') + '</b></span>'
          + '<span style="color:var(--faint);font-size:11px">' + String(m.msg_ref || '') + ' &bull; ' + st.toUpperCase() + '</span></div>'
          + '<div style="margin-top:3px;color:var(--text)">' + String(m.body || '').slice(0, 210) + '</div></div>';
      }).join('')
    : '<span style="color:var(--muted)">Tidak ada amplop pesan untuk filter <b>' + activeMsgFilter + '</b>.</span>';
}
document.addEventListener('click', function(e){
  const el = e.target && e.target.closest ? e.target.closest('[data-action="msg-filter"]') : null;
  if(!el) return;
  activeMsgFilter = el.getAttribute('data-mtype') || 'ALL';
  document.querySelectorAll('[data-action="msg-filter"]').forEach(b => b.classList.toggle('active', b.getAttribute('data-mtype') === activeMsgFilter));
  renderLapisSPanel();
});
renderLapisSPanel();
/* ================= v16.5.0 — Apple Liquid Glass Theme Controller (Light / Dark / System) ================= */
const McTheme = (function(){
  const STORAGE_KEY = 'mc-apple-theme-pref';
  let currentPref = 'dark';
  function getSystemTheme(){
    try {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
    } catch(e) { return 'dark'; }
  }
  function resolveTheme(pref){
    if(pref === 'light' || pref === 'dark') return pref;
    return getSystemTheme();
  }
  function syncUi(pref, resolved){
    document.querySelectorAll('[data-action="theme-set"]').forEach(function(btn){
      const active = btn.getAttribute('data-theme') === pref;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const fsLbl = document.getElementById('fsThemeLabel');
    if(fsLbl){
      fsLbl.textContent = pref === 'system' ? ('Auto (' + (resolved === 'light' ? 'Terang' : 'Gelap') + ')') : (resolved === 'light' ? 'Terang' : 'Gelap');
    }
    const metaCs = document.querySelector('meta[name="color-scheme"]');
    if(metaCs) metaCs.setAttribute('content', resolved === 'light' ? 'light dark' : 'dark light');
  }
  function apply(pref, silent){
    const valid = (pref === 'light' || pref === 'dark' || pref === 'system') ? pref : 'dark';
    currentPref = valid;
    const resolved = resolveTheme(valid);
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-theme-pref', valid);
    try { localStorage.setItem(STORAGE_KEY, valid); } catch(e) {}
    syncUi(valid, resolved);
    if(typeof renderTrend === 'function'){ try { renderTrend(); } catch(e) {} }
    if(!silent && typeof toast === 'function'){
      const lbl = valid === 'system' ? ('Otomatis Sistem — ' + (resolved === 'light' ? 'Terang' : 'Gelap')) : (valid === 'light' ? 'Terang (Apple Liquid Glass)' : 'Gelap (Apple Liquid Glass)');
      toast('Tema tampilan: ' + lbl);
    }
    return resolved;
  }
  function init(){
    let saved = 'dark';
    try {
      const s = localStorage.getItem(STORAGE_KEY);
      if(s === 'light' || s === 'dark' || s === 'system') saved = s;
    } catch(e) {}
    apply(saved, true);
    try {
      if(window.matchMedia){
        const mq = window.matchMedia('(prefers-color-scheme: light)');
        const listener = function(){ if(currentPref === 'system') apply('system', true); };
        if(mq.addEventListener) mq.addEventListener('change', listener);
      }
    } catch(e) {}
  }
  function cycle(){
    const order = ['dark', 'light', 'system'];
    const next = order[(order.indexOf(currentPref) + 1) % order.length];
    return apply(next, false);
  }
  return {
    STORAGE_KEY: STORAGE_KEY,
    getPref: function(){ return currentPref; },
    getResolved: function(){ return document.documentElement.getAttribute('data-theme') || 'dark'; },
    setTheme: apply,
    cycle: cycle,
    init: init
  };
})();
window.McTheme = McTheme;
document.addEventListener('click', function(e){
  const el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
  if(!el) return;
  const act = el.getAttribute('data-action');
  if(act === 'theme-set') McTheme.setTheme(el.getAttribute('data-theme') || 'dark', false);
  else if(act === 'theme-cycle') McTheme.cycle();
});
document.addEventListener('keydown', function(e){
  if(e.altKey && (e.key === 't' || e.key === 'T')){
    e.preventDefault();
    McTheme.cycle();
  }
});
McTheme.init();
