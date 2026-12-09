window.__MC_MODULES__=window.__MC_MODULES__||[];window.__MC_MODULES__.push('supabase-live');
"use strict";
/* js/supabase-live.js — Adapter dual-mode v16.2 (Standalone Cloudflare Pages + Supabase).
   Tiga keadaan mode (satu sumber kebenaran: variabel `slMode` di bawah):
     'mock'      — default. Data dari mock-data.js. Semua simulasi boleh.
     'live-anon' — tersambung Supabase sebagai anon (baca publik saja).
                   Simulasi TETAP DIBLOKIR (SIMULATION_GUARD). Tulis DITOLAK.
     'live-auth' — tersambung + sesi Supabase Auth (Admin masuk).
                   Satu-satunya keadaan yang boleh memanggil 5 RPC.
   Pembaruan v16.2:
     - Memuat tabel antrean `run_requests` (loadRunRequestsLive) untuk tombol
       "Jalankan Cerita Sekarang".
     - Memperluas langganan WebSocket Realtime menjadi 5 tabel:
       stories, system_config, agent_run_logs, growth_memory, run_requests.
   Halaman TIDAK PERNAH memegang kunci peran server, dan kata sandi TIDAK PERNAH disimpan. */
const SUPABASE_HOST = 'kjnjwgteeubcljjcjbiw.supabase.co';
const REALTIME_DEBOUNCE_MS = 150;
const TOKEN_REFRESH_SKEW_MS = 60000;
const POLL_FALLBACK_MS = 30000;
const HEARTBEAT_MS = 30000;
const LS_MODE_KEY = 'mc-mode';
const LS_SESSION_KEY = 'mc-supabase-session';
const REALTIME_TABLES = ['stories','system_config','agent_run_logs','growth_memory','run_requests','agent_messages'];

const LS_OVERRIDE_KEY = 'mc-supabase-config-override';
function slGetOverride(){
  try{
    const raw = localStorage.getItem(LS_OVERRIDE_KEY);
    if(!raw) return null;
    const o = JSON.parse(raw);
    if(!o || typeof o !== 'object') return null;
    const out = {};
    if(typeof o.url === 'string' && o.url.trim().indexOf('https://') === 0) out.url = o.url.trim();
    if(typeof o.anonKey === 'string' && o.anonKey.trim() && !/\s/.test(o.anonKey.trim())) out.anonKey = o.anonKey.trim();
    return (out.url || out.anonKey) ? out : null;
  }catch(e){ return null; }
}
function slSaveOverride(url, anonKey){
  const out = {};
  if(typeof url === 'string' && url.trim().indexOf('https://') === 0) out.url = url.trim();
  if(typeof anonKey === 'string' && anonKey.trim() && !/\s/.test(anonKey.trim())) out.anonKey = anonKey.trim();
  try{
    if(out.url || out.anonKey){ localStorage.setItem(LS_OVERRIDE_KEY, JSON.stringify(out)); }
    else { localStorage.removeItem(LS_OVERRIDE_KEY); }
  }catch(e){}
  return slGetOverride();
}
function slClearOverride(){ try{ localStorage.removeItem(LS_OVERRIDE_KEY); }catch(e){} }

/* ---------- Konfigurasi ---------- */
function slGetConfig(){
  const c = (typeof window !== 'undefined' && window.__MC_SUPABASE_CONFIG__) || {};
  const o = slGetOverride() || {};
  const url = o.url || c.url || '';
  const anonKey = o.anonKey || c.anonKey || '';
  const source = (o.url || o.anonKey) ? 'override' : ((url || anonKey) ? 'bawaan' : 'kosong');
  return { url: url, anonKey: anonKey, source: source };
}
function slIsConfigured(){
  const c = slGetConfig();
  return !!c.url && !!c.anonKey;
}

/* ---------- Sesi Admin (localStorage; password tidak pernah disimpan) ---------- */
function slGetSession(){
  try{
    const raw = localStorage.getItem(LS_SESSION_KEY);
    if(!raw) return null;
    const s = JSON.parse(raw);
    if(!s || !s.access_token) return null;
    return s;
  }catch(e){ return null; }
}
function slSaveSession(s){
  try{
    const rec = {
      access_token: s.access_token,
      refresh_token: s.refresh_token || null,
      expires_at: Date.now() + ((s.expires_in || 3600) * 1000),
      email: (s.user && s.user.email) || s.email || ''
    };
    localStorage.setItem(LS_SESSION_KEY, JSON.stringify(rec));
    return rec;
  }catch(e){ return null; }
}
function slClearSession(){ try{ localStorage.removeItem(LS_SESSION_KEY); }catch(e){} }
function slSessionValid(){
  const s = slGetSession();
  return !!(s && s.expires_at && s.expires_at > Date.now());
}

/* ---------- Keadaan mode ---------- */
let slMode = 'mock';
function slGetMode(){ return slMode; }
function slSetMode(m){
  slMode = (m === 'live-anon' || m === 'live-auth') ? m : 'mock';
  RpcClient.setLiveMode(slMode !== 'mock');
  RpcClient.setAuthenticated(slMode === 'live-auth' && slSessionValid());
  try{ localStorage.setItem(LS_MODE_KEY, slMode); }catch(e){}
  if(typeof renderModeBadge === 'function'){ try{ renderModeBadge(); }catch(e){} }
  return slMode;
}
function slResolveEnvMode(search){
  const q = typeof search === 'string' ? search : '';
  if(/[?&]env=mock/.test(q)) return 'mock';
  if(/[?&]env=live/.test(q)) return 'live';
  return null;
}

/* ---------- v16.1/v16.2 — Pembentuk URL + galat diagnostik ---------- */
function slJoinUrl(base, path){
  const b = String(base || '').replace(/\/+$/, '');
  const p = String(path || '').replace(/^\/+/, '');
  return b + '/' + p;
}
let slProxyOverride = null;
function slConfigProxy(){
  try{ return (typeof window !== 'undefined' && window.__MC_SUPABASE_CONFIG__ && window.__MC_SUPABASE_CONFIG__.proxy === true); }catch(e){ return false; }
}
function slIsProxyMode(){ return slProxyOverride !== null ? !!slProxyOverride : slConfigProxy(); }
function slSetProxyMode(v){ slProxyOverride = (v === null || typeof v === 'undefined') ? null : !!v; return slIsProxyMode(); }
function slApiBase(){
  if(slIsProxyMode()) return '/api/supabase';
  const c = slGetConfig();
  return String(c.url || '').replace(/\/+$/, '');
}
function slAuthUrl(path){ return slJoinUrl(slApiBase(), 'auth/v1/' + String(path || '').replace(/^\/+/, '')); }
function slRestUrl(path){ return slJoinUrl(slApiBase(), 'rest/v1/' + String(path || '').replace(/^\/+/, '')); }
function slNetErr(e, endpoint, fallbackMsg){
  const err = new Error(fallbackMsg || 'Tidak bisa mencapai server — periksa koneksi internet.');
  err.name = (e && e.name) || 'Error';
  err.techDetail = (e && e.message) || '';
  err.endpoint = endpoint || '';
  return err;
}

/* ---------- HTTP dasar ---------- */
function slHeaders(extra){
  const c = slGetConfig();
  const h = { 'apikey': c.anonKey, 'Accept': 'application/json' };
  const s = slGetSession();
  if(s && s.access_token) h['Authorization'] = 'Bearer ' + s.access_token;
  if(extra) Object.keys(extra).forEach(k => { h[k] = extra[k]; });
  return h;
}
async function slRestGet(path){
  const t0 = Date.now();
  const url = slRestUrl(path);
  let res;
  try{
    res = await fetch(url, { method:'GET', headers: slHeaders() });
  }catch(e){ throw slNetErr(e, url, 'Tidak bisa mencapai database — periksa koneksi internet.'); }
  window.__MC_LAST_LATENCY_MS__ = Date.now() - t0;
  if(!res.ok){
    let msg = 'Database menolak permintaan (HTTP ' + res.status + ').';
    try{ const j = await res.json(); if(j && j.message) msg = j.message; }catch(e){}
    const err = new Error(msg); err.endpoint = url; throw err;
  }
  return res.json();
}
async function slEnsureFreshToken(){
  const s = slGetSession();
  if(!s) return false;
  if(s.expires_at - Date.now() > TOKEN_REFRESH_SKEW_MS) return true;
  if(!s.refresh_token) return false;
  const c = slGetConfig();
  const refreshUrl = slAuthUrl('token?grant_type=refresh_token');
  try{
    const res = await fetch(refreshUrl, {
      method:'POST',
      headers:{ 'apikey': c.anonKey, 'Content-Type':'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    });
    if(!res.ok) throw new Error('refresh gagal');
    const j = await res.json();
    slSaveSession(j);
    RpcClient.setAuthenticated(true);
    return true;
  }catch(e){
    slClearSession();
    if(slMode === 'live-auth') slSetMode('live-anon');
    if(typeof toast === 'function') toast('Sesi Admin habis — silakan masuk lagi');
    if(typeof openAuthModal === 'function') openAuthModal();
    return false;
  }
}
async function slCallRpc(fn, params){
  if(!(slMode === 'live-auth' && slSessionValid() && RpcClient.isAuthenticated())){
    throw new Error('Masuk dulu sebagai Admin untuk mengubah data live');
  }
  await slEnsureFreshToken();
  const url = slRestUrl('rpc/' + fn);
  let res;
  try{
    res = await fetch(url, {
      method:'POST',
      headers: slHeaders({ 'Content-Type':'application/json' }),
      body: JSON.stringify(params || {})
    });
  }catch(e){ throw slNetErr(e, url, 'Tidak bisa mencapai database — periksa koneksi internet.'); }
  if(!res.ok){
    let msg = 'Database menolak perubahan (HTTP ' + res.status + ').';
    try{ const j = await res.json(); if(j && j.message) msg = j.message; }catch(e){}
    const err = new Error(msg); err.endpoint = url; throw err;
  }
  const txt = await res.text();
  if(fn === 'rpc_request_run'){
    const wu = (typeof window !== 'undefined' && window.__MC_SUPABASE_CONFIG__ && window.__MC_SUPABASE_CONFIG__.edgeWakeupUrl) || '';
    if(wu && wu.indexOf('https://') === 0){ try{ fetch(wu, { method:'POST' }).catch(function(){}); }catch(e){} }
  }
  try{ return txt ? JSON.parse(txt) : null; }catch(e){ return null; }
}

/* ---------- Auth ---------- */
async function slSignIn(email, password){
  const c = slGetConfig();
  if(!slIsConfigured()) throw new Error('Mode LIVE belum siap — kunci publik belum dipasang');
  const url = slAuthUrl('token?grant_type=password');
  let res;
  try{
    res = await fetch(url, {
      method:'POST',
      headers:{ 'apikey': c.anonKey, 'Content-Type':'application/json' },
      body: JSON.stringify({ email: email, password: password })
    });
  }catch(e){ throw slNetErr(e, url, 'Tidak bisa mencapai server — periksa koneksi internet.'); }
  if(!res.ok){
    if(res.status === 400 || res.status === 401){ const err = new Error('Email atau kata sandi salah'); err.endpoint = url; throw err; }
    const err = new Error('Server menolak masuk (HTTP ' + res.status + ') — coba lagi sebentar.'); err.endpoint = url; throw err;
  }
  const j = await res.json();
  slSaveSession(j);
  slSetMode('live-auth');
  slConnectRealtime();
  await slRefreshLiveData();
  return j;
}
async function slSignOut(){
  const c = slGetConfig();
  const s = slGetSession();
  slClearSession();
  slDisconnectRealtime();
  slSetMode('mock');
  window.DataSource = MockAdapter;
  if(s && s.access_token && c.url){
    try{ fetch(slAuthUrl('logout'), { method:'POST', headers:{ 'apikey': c.anonKey, 'Authorization':'Bearer ' + s.access_token } }); }catch(e){}
  }
  if(typeof renderAllMock === 'function'){ try{ renderAllMock(); }catch(e){} }
}

/* ---------- Pemetaan data live -> bentuk UI ---------- */
const SL_STATUS_TO_COL = {
  briefed:'Briefed', writing:'Writing & QC', qc:'Writing & QC', revision:'Writing & QC',
  visual:'Rendered', rendering:'Rendered', rendered:'Rendered', visual_qc:'Rendered',
  approved:'Pending Approval', pending_human:'Pending Approval',
  scheduled:'Scheduled/Published', publishing:'Scheduled/Published', published:'Scheduled/Published',
  render_failed:'Failed DLQ', failed_dlq:'Failed DLQ'
};
function slMapStory(row){
  let col = SL_STATUS_TO_COL[row.status];
  if(!col){ col = 'Pending Approval'; }
  let qc = typeof row.qc_score === 'number' ? row.qc_score : null;
  if(qc === null && row.qc_notes && typeof row.qc_notes === 'object'){
    if(typeof row.qc_notes.total === 'number') qc = row.qc_notes.total;
    else if(row.qc_notes.text_qc && typeof row.qc_notes.text_qc.total_score === 'number') qc = row.qc_notes.text_qc.total_score;
  }
  const titleText = row.title || row.topic_summary || row.story_code;
  const out = { id: row.story_code, uuid: row.id, title: titleText, niche: row.niche, col: col, qc: qc, status: row.status };
  if(!SL_STATUS_TO_COL[row.status]) out.statusLabel = 'status:' + row.status;
  return out;
}
async function slLoadStoriesLive(){
  const rows = await slRestGet('stories?select=id,story_code,topic_summary,niche,status,qc_score,qc_notes,updated_at&order=updated_at.desc');
  return (rows || []).map(slMapStory);
}
async function slLoadSystemConfigLive(){
  const rows = await slRestGet('system_config?select=*&id=eq.1');
  return (rows && rows[0]) || null;
}
async function slLoadGrowthMemoryLive(){
  const rows = await slRestGet('growth_memory?select=*&id=eq.1');
  return (rows && rows[0]) || null;
}
async function slLoadCostSummaryLive(){
  const rows = await slRestGet('v_token_cost_summary_idr?select=window_label,period_date,agent_name,model_id,total_runs,total_tokens,total_cost_idr');
  const out = { dailyCostIdr:0, dailyTokens:0, last30dCostIdr:0, empty:true };
  (rows || []).forEach(r => {
    out.empty = false;
    if(r.window_label === 'daily'){ out.dailyCostIdr += Number(r.total_cost_idr || 0); out.dailyTokens += Number(r.total_tokens || 0); }
    if(r.window_label === 'last_30d'){ out.last30dCostIdr += Number(r.total_cost_idr || 0); }
  });
  return out;
}
async function slLoadAgentRunLogsLive(){
  const rows = await slRestGet('agent_run_logs?select=agent_name,model_id,step_status,input_tokens,output_tokens,cost_estimate_idr,created_at&order=created_at.desc&limit=50');
  return rows || [];
}
async function slLoadAgentMessagesLive(){
  const rows = await slRestGet('agent_messages?select=id,msg_ref,ref_id,from_agent,to_agent,is_broadcast,msg_type,topic,priority,body,evidence,status,created_at,responded_at&order=created_at.desc&limit=30');
  window.__MC_LAST_AGENT_MESSAGES__ = Array.isArray(rows) ? rows : [];
  return window.__MC_LAST_AGENT_MESSAGES__;
}
async function slLoadErrorRegistryLive(){
  const rows = await slRestGet('v_error_registry?select=sumber,id_referensi,kelas,pesan,waktu&order=waktu.desc&limit=30');
  window.__MC_LAST_ERROR_REGISTRY__ = Array.isArray(rows) ? rows : [];
  return window.__MC_LAST_ERROR_REGISTRY__;
}
async function slLoadRunRequestsLive(){
  const rows = await slRestGet('run_requests?select=id,story_code,niche_override,requested_by,note,status,worker_id,claimed_at,finished_at,result_story_uuid,error_message,created_at,updated_at&order=created_at.desc&limit=10');
  return rows || [];
}

/* ---------- Adapter (satu bentuk data) ---------- */
const MockAdapter = {
  name: 'mock',
  loadStories: () => Promise.resolve(stories),
  loadSystemConfig: () => Promise.resolve({ id:1, autopilot_enabled:false,
    max_posts_per_day:3, max_image_gen_per_story:2, active_niche:'mistis_pov',
    min_part_gap_hours:4, usd_to_idr_rate:TokenIdr.getFxRate(),
    monthly_budget_cap_idr:TokenIdr.getCapIdr() }),
  loadGrowthMemory: () => Promise.resolve({ portfolio_ratio:{proven:70,adjacent:20,wild:10},
    winning_hypotheses:wins, kill_list:kills }),
  loadCostSummary: () => Promise.resolve(null),
  loadAgentRunLogs: () => Promise.resolve([]),
  loadRunRequests: () => Promise.resolve((typeof window !== 'undefined' && window.__MC_MOCK_RUN_REQUESTS__) || [])
};
const SupabaseLiveAdapter = {
  name: 'live',
  loadStories: slLoadStoriesLive,
  loadSystemConfig: slLoadSystemConfigLive,
  loadGrowthMemory: slLoadGrowthMemoryLive,
  loadCostSummary: slLoadCostSummaryLive,
  loadAgentRunLogs: slLoadAgentRunLogsLive,
  loadRunRequests: slLoadRunRequestsLive
};
window.DataSource = MockAdapter;

/* ---------- Muat ulang semua data live + render ---------- */
async function slRefreshLiveData(){
  if(slMode === 'mock') return;
  try{
    const liveStories = await SupabaseLiveAdapter.loadStories();
    if(Array.isArray(liveStories)) stories.splice(0, stories.length, ...liveStories);
  }catch(e){ if(typeof console !== 'undefined' && console.warn) console.warn('Gagal memuat cerita live'); }
  try{
    const cfg = await SupabaseLiveAdapter.loadSystemConfig();
    if(cfg){
      window.__MC_LAST_CONFIG__ = cfg;
      TokenIdr.setFxRate(Number(cfg.usd_to_idr_rate) || TokenIdr.DEFAULT_FX);
      TokenIdr.setCapIdr(Number(cfg.monthly_budget_cap_idr) || TokenIdr.DEFAULT_CAP_IDR);
    }
  }catch(e){ if(typeof console !== 'undefined' && console.warn) console.warn('Gagal memuat system_config live'); }
  try{
    const gm = await SupabaseLiveAdapter.loadGrowthMemory();
    if(gm){
      window.__MC_LAST_GROWTH__ = gm;
      if(Array.isArray(gm.winning_hypotheses)) wins.splice(0, wins.length, ...gm.winning_hypotheses);
      if(Array.isArray(gm.kill_list)) kills.splice(0, kills.length, ...gm.kill_list);
    }
  }catch(e){ if(typeof console !== 'undefined' && console.warn) console.warn('Gagal memuat growth_memory live'); }
  try{
    window.__MC_LAST_COST__ = await SupabaseLiveAdapter.loadCostSummary();
  }catch(e){ window.__MC_LAST_COST__ = null; }
  try{
    window.__MC_LAST_RUN_REQUESTS__ = await SupabaseLiveAdapter.loadRunRequests();
  }catch(e){ window.__MC_LAST_RUN_REQUESTS__ = []; }
  window.__MC_LAST_HEALTH__ = [
    ['Supabase (DB + Realtime)', 'Terhubung • ' + (window.__MC_LAST_LATENCY_MS__ || 0) + 'ms', 'ok'],
    ['Realtime (5 Tabel)', slRealtimeConnected ? 'Tersambung (stories, config, logs, growth, run_requests)' : 'Putus — pembaruan berkala 30 dtk', slRealtimeConnected ? 'ok' : 'warn'],
    ['DAG Engine Python (17 Node)', 'Siap via run_requests & cron presisi WIB', 'ok'],
    ['Renderer (Playwright + Sharp)', 'Dual-viewport native 1080x1920 & 1080x1350', 'ok'],
    ['Google Drive (Arsip)', 'Siap via OAuth refresh token backend', 'ok'],
    ['Telegram (Human Gate 1-Klik)', 'Siap via Webhook / Poller idempoten', 'ok'],
    ['IG / Threads / TikTok (Publish)', 'Mode Kalibrasi • publish ditahan sampai approve', 'warn']
  ];
  if(typeof renderKanban === 'function') renderKanban();
  if(typeof renderCosts === 'function') renderCosts();
  if(typeof renderCalc === 'function') renderCalc();
  if(typeof renderHyp === 'function') renderHyp();
  if(typeof renderHealth === 'function') renderHealth();
  if(typeof renderRunQueue === 'function') renderRunQueue();
    if(typeof renderLapisSPanel === 'function') renderLapisSPanel();
  if(typeof addFeed === 'function'){
    addFeed('Supabase_Live','DONE','—','Rp 0','{\n  "mode": "' + slMode + '",\n  "realtime": "' + (slRealtimeConnected ? 'tersambung' : 'polling 30 dtk') + '",\n  "sumber": "Supabase (stories, system_config, growth_memory, run_requests, v_token_cost_summary_idr)"\n}','ok');
  }
}

/* ---------- Realtime (WebSocket mentah, protokol Phoenix) ---------- */
let slWs = null, slWsRef = 0, slHeartbeatTimer = null, slHeartbeatMiss = 0;
let slRealtimeConnected = false, slReconnectDelay = 1000, slPollTimer = null, slReconnectTimer = null;
const slPendingTables = new Set();
let slDebounceTimer = null;
window.__MC_LIVE_STATS__ = { eventsReceived:0, flushes:0, lastFlushAt:null };

function slQueueLiveRefresh(table){
  slPendingTables.add(table);
  if(slDebounceTimer) clearTimeout(slDebounceTimer);
  slDebounceTimer = setTimeout(slFlushLiveRefresh, REALTIME_DEBOUNCE_MS);
}
async function slFlushLiveRefresh(){
  slDebounceTimer = null;
  if(!slPendingTables.size) return;
  slPendingTables.clear();
  window.__MC_LIVE_STATS__.flushes++;
  window.__MC_LIVE_STATS__.lastFlushAt = new Date().toISOString();
  await slRefreshLiveData();
}
function slStartPollFallback(){
  if(slPollTimer) return;
  slPollTimer = setInterval(() => { slRefreshLiveData(); }, POLL_FALLBACK_MS);
}
function slStopPollFallback(){
  if(slPollTimer){ clearInterval(slPollTimer); slPollTimer = null; }
}
function slWsSend(obj){
  if(slWs && slWs.readyState === 1){ try{ slWs.send(JSON.stringify(obj)); }catch(e){} }
}
function slJoinChannel(table){
  slWsRef++;
  slWsSend({ topic:'realtime:public:' + table, event:'phx_join',
    payload:{ config:{ broadcast:{ self:false }, postgres_changes:[{ event:'*', schema:'public', table:table }] } },
    ref: String(slWsRef), join_ref: String(slWsRef) });
}
function slScheduleReconnect(){
  if(slMode === 'mock') return;
  if(slReconnectTimer) return;
  const delay = slReconnectDelay;
  slReconnectDelay = Math.min(30000, slReconnectDelay * 2);
  slReconnectTimer = setTimeout(() => { slReconnectTimer = null; slConnectRealtime(); }, delay);
}
function slMarkRealtimeDown(reason){
  const was = slRealtimeConnected;
  slRealtimeConnected = false;
  slStartPollFallback();
  if(typeof renderModeBadge === 'function'){ try{ renderModeBadge(); }catch(e){} }
  if(was && typeof toast === 'function') toast(reason || 'Realtime putus — memakai pembaruan berkala 30 detik');
}
function slConnectRealtime(){
  const c = slGetConfig();
  if(!slIsConfigured() || slMode === 'mock') return;
  if(slWs && (slWs.readyState === 0 || slWs.readyState === 1)) return;
  let url = 'wss://' + SUPABASE_HOST + '/realtime/v1/websocket?apikey=' + encodeURIComponent(c.anonKey) + '&vsn=1.0.0';
  const s = slGetSession();
  if(s && s.access_token) url += '&access_token=' + encodeURIComponent(s.access_token);
  let ws;
  try{ ws = new WebSocket(url); }catch(e){ slMarkRealtimeDown(); slScheduleReconnect(); return; }
  slWs = ws;
  ws.onopen = () => {
    REALTIME_TABLES.forEach(slJoinChannel);
    slHeartbeatMiss = 0;
    if(slHeartbeatTimer) clearInterval(slHeartbeatTimer);
    slHeartbeatTimer = setInterval(() => {
      slHeartbeatMiss++;
      slWsSend({ topic:'phoenix', event:'heartbeat', payload:{}, ref:String(++slWsRef) });
      if(slHeartbeatMiss >= 2){ try{ ws.close(); }catch(e){} }
    }, HEARTBEAT_MS);
  };
  ws.onmessage = (ev) => {
    let m; try{ m = JSON.parse(ev.data); }catch(e){ return; }
    if(m.event === 'phx_reply' && m.payload && m.payload.status === 'ok'){
      if(m.topic === 'phoenix'){ slHeartbeatMiss = 0; return; }
      if(!slRealtimeConnected){
        slRealtimeConnected = true; slReconnectDelay = 1000; slStopPollFallback();
        if(typeof renderModeBadge === 'function'){ try{ renderModeBadge(); }catch(e){} }
        if(typeof renderHealth === 'function'){ try{ renderHealth(); }catch(e){} }
      }
      return;
    }
    if(m.event === 'phx_reply' && m.payload && m.payload.status !== 'ok'){
      if(typeof toast === 'function') toast('Realtime ditolak server — memakai pembaruan berkala');
      try{ ws.close(); }catch(e){}
      return;
    }
    if(m.event === 'postgres_changes'){
      window.__MC_LIVE_STATS__.eventsReceived++;
      const t = m.payload && m.payload.data && m.payload.data.table;
      if(t) slQueueLiveRefresh(t);
      return;
    }
    if(m.event === 'phx_error' || m.event === 'phx_close'){ slMarkRealtimeDown(); }
  };
  ws.onclose = () => {
    if(slHeartbeatTimer){ clearInterval(slHeartbeatTimer); slHeartbeatTimer = null; }
    if(slWs === ws) slWs = null;
    slMarkRealtimeDown();
    slScheduleReconnect();
  };
  ws.onerror = () => { try{ ws.close(); }catch(e){} };
}
function slDisconnectRealtime(){
  if(slHeartbeatTimer){ clearInterval(slHeartbeatTimer); slHeartbeatTimer = null; }
  if(slReconnectTimer){ clearTimeout(slReconnectTimer); slReconnectTimer = null; }
  if(slDebounceTimer){ clearTimeout(slDebounceTimer); slDebounceTimer = null; }
  slStopPollFallback();
  slRealtimeConnected = false;
  if(slWs){ const ws = slWs; slWs = null; try{ ws.onclose = null; ws.close(); }catch(e){} }
}

/* ---------- Masuk / keluar mode live ---------- */
function slEnterLiveMode(){
  if(!slIsConfigured()){
    if(typeof toast === 'function') toast('Mode LIVE belum siap — kunci publik belum dipasang');
    return false;
  }
  window.DataSource = SupabaseLiveAdapter;
  slSetMode(slSessionValid() ? 'live-auth' : 'live-anon');
  slConnectRealtime();
  slRefreshLiveData();
  return true;
}
function slExitLiveMode(){
  slDisconnectRealtime();
  window.DataSource = MockAdapter;
  window.__MC_LAST_COST__ = null;
  window.__MC_LAST_CONFIG__ = null;
  window.__MC_LAST_GROWTH__ = null;
  window.__MC_LAST_HEALTH__ = null;
  window.__MC_LAST_RUN_REQUESTS__ = null;
  window.__MC_LAST_AGENT_MESSAGES__ = null;
  window.__MC_LAST_ERROR_REGISTRY__ = null;
  slSetMode('mock');
  if(typeof renderAllMock === 'function'){ try{ renderAllMock(); }catch(e){} }
}

/* ---------- API publik ---------- */
const SupabaseLive = {
  REALTIME_DEBOUNCE_MS: REALTIME_DEBOUNCE_MS,
  REALTIME_TABLES: REALTIME_TABLES.slice(),
  OVERRIDE_KEY: LS_OVERRIDE_KEY,
  getConfig: slGetConfig,
  getConfigSource: function(){ return slGetConfig().source; },
  getOverride: slGetOverride,
  saveOverride: slSaveOverride,
  clearOverride: slClearOverride,
  isConfigured: slIsConfigured,
  isProxyMode: slIsProxyMode,
  setProxyMode: slSetProxyMode,
  getApiBase: slApiBase,
  buildAuthUrl: slAuthUrl,
  buildRestUrl: slRestUrl,
  getMode: slGetMode,
  setMode: slSetMode,
  resolveEnvMode: slResolveEnvMode,
  getSession: slGetSession,
  saveSession: slSaveSession,
  clearSession: slClearSession,
  isAuthenticated: () => slMode === 'live-auth' && slSessionValid(),
  signIn: slSignIn,
  signOut: slSignOut,
  ensureFreshToken: slEnsureFreshToken,
  restGet: slRestGet,
  callRpc: slCallRpc,
  loadStoriesLive: slLoadStoriesLive,
  loadSystemConfigLive: slLoadSystemConfigLive,
  loadGrowthMemoryLive: slLoadGrowthMemoryLive,
  loadCostSummaryLive: slLoadCostSummaryLive,
  loadAgentRunLogsLive: slLoadAgentRunLogsLive,
  loadRunRequestsLive: slLoadRunRequestsLive,
  loadAgentMessagesLive: slLoadAgentMessagesLive,
  loadErrorRegistryLive: slLoadErrorRegistryLive,
  refreshLiveData: slRefreshLiveData,
  connectRealtime: slConnectRealtime,
  disconnectRealtime: slDisconnectRealtime,
  queueLiveRefresh: slQueueLiveRefresh,
  flushLiveRefresh: slFlushLiveRefresh,
  enterLiveMode: slEnterLiveMode,
  exitLiveMode: slExitLiveMode,
  isRealtimeConnected: () => slRealtimeConnected,
  MockAdapter: MockAdapter,
  SupabaseLiveAdapter: SupabaseLiveAdapter
};
window.SupabaseLive = SupabaseLive;
window.LiveMode = { getMode: slGetMode, isLive: () => slMode !== 'mock' };

/* ---------- Snapshot data mock ---------- */
const SL_MOCK_SNAPSHOT = {
  stories: JSON.parse(JSON.stringify(stories)),
  wins: wins.slice(),
  kills: kills.slice()
};
window.renderAllMock = function(){
  stories.splice(0, stories.length, ...JSON.parse(JSON.stringify(SL_MOCK_SNAPSHOT.stories)));
  wins.splice(0, wins.length, ...SL_MOCK_SNAPSHOT.wins);
  kills.splice(0, kills.length, ...SL_MOCK_SNAPSHOT.kills);
  const setVal = (id, v) => { const el = document.getElementById(id); if(el) el.value = v; };
  setVal('cfgPosts', '3'); setVal('cfgImg', '2'); setVal('cfgNiche', 'mistis_pov');
  setVal('cfgGap', '4'); setVal('cfgFxRate', String(TokenIdr.DEFAULT_FX)); setVal('cfgBudgetCap', String(TokenIdr.DEFAULT_CAP_IDR));
  TokenIdr.setFxRate(TokenIdr.DEFAULT_FX);
  TokenIdr.setCapIdr(TokenIdr.DEFAULT_CAP_IDR);
  if(typeof resetMockRunQueue === 'function') resetMockRunQueue();
  if(typeof renderKanban === 'function') renderKanban();
  if(typeof renderCosts === 'function') renderCosts();
  if(typeof renderCalc === 'function') renderCalc();
  if(typeof renderHyp === 'function') renderHyp();
  if(typeof renderHealth === 'function') renderHealth();
  if(typeof renderRunQueue === 'function') renderRunQueue();
    if(typeof renderLapisSPanel === 'function') renderLapisSPanel();
};

document.addEventListener('DOMContentLoaded', function(){
  const q = (typeof location !== 'undefined' && location.search) || '';
  const envMode = slResolveEnvMode(q);
  if(envMode === 'mock'){ slSetMode('mock'); return; }
  let want = null;
  try{ want = localStorage.getItem(LS_MODE_KEY); }catch(e){}
  if(envMode === 'live') want = 'live-anon';
  if(want === 'live-anon' || want === 'live-auth'){
    if(!slIsConfigured()){
      slSetMode('mock');
      if(typeof toast === 'function') toast('Mode LIVE belum siap — kunci publik belum dipasang');
      return;
    }
    window.DataSource = SupabaseLiveAdapter;
    slSetMode(slSessionValid() ? 'live-auth' : 'live-anon');
    slConnectRealtime();
    slRefreshLiveData();
  } else {
    slSetMode('mock');
  }
});
