/* js/rpc-client.js — Klien RPC Supabase v16.2 (Gayuh's Automated Multi-Agent Content Creator).
   Lima fungsi resmi skema (anchor A7 + v16.2 pemicu manual):
     rpc_human_gate_decision, rpc_toggle_autopilot, rpc_update_system_config,
     rpc_manage_growth_memory, rpc_request_run.
   DUA KEADAAN:
   - Mode MOCK (default): stub nonaktif persis seperti v13–v16.1 — TIDAK ada panggilan
     jaringan apa pun; kelima fungsi mengembalikan {ok:true, mocked:true, executed:false}
     secara SINKRON.
   - Mode LIVE: panggilan diteruskan ke transport nyata SupabaseLive.callRpc
     (js/supabase-live.js) dan menjadi ASYNC (Promise). Hanya boleh bila sesi Admin
     terautentikasi (isAuthenticated) — mode live baca-saja (anon) DITOLAK di sini.
   SIMULATION_GUARD: bila LIVE_MODE menyala (true), semua aksi simulasi & panggilan RPC
   berlabel simulated DIBLOKIR KERAS (throw) — uji otomatis tidak akan pernah bisa
   mengeksekusi RPC tulis ke database produksi.
   Klien ini TIDAK PERNAH memegang kunci apa pun dan TIDAK PERNAH mengirim kunci
   peran server (service role) — transport memakai kunci publik + sesi Admin saja. */
"use strict";
window.__MC_MODULES__=window.__MC_MODULES__||[];window.__MC_MODULES__.push('rpc-client');
const RpcClient = (() => {
  let liveMode = false;   /* LIVE_MODE — true bila mode live-anon ATAU live-auth */
  let mockMode = true;    /* mode mock Space: stub nonaktif */
  let authenticated = false; /* true hanya bila sesi Admin Supabase aktif (live-auth) */
  function isLiveMode(){ return liveMode; }
  function isMockMode(){ return mockMode; }
  function isAuthenticated(){ return authenticated; }
  function setAuthenticated(v){ authenticated = !!v; return authenticated; }
  function setLiveMode(v){ liveMode = !!v; mockMode = !liveMode; if(!liveMode) authenticated = false; return liveMode; }
  function assertSimulationAllowed(action){
    if(liveMode){
      throw new Error('SIMULATION_GUARD: LIVE_MODE aktif — aksi simulasi "' + action + '" DIBLOKIR. Uji otomatis tidak boleh mengeksekusi rpc_toggle_autopilot / rpc_human_gate_decision / rpc_request_run ke database produksi.');
    }
    return true;
  }
  const RPC_MAP = {
    rpcHumanGateDecision: { fn:'rpc_human_gate_decision',
      params:(p)=>({ p_story_id:(p&&p.story_uuid)||null, p_decision:(p&&p.decision)||null, p_note:(p&&p.note)||null }) },
    rpcToggleAutopilot: { fn:'rpc_toggle_autopilot',
      params:(p)=>({ p_enabled:!!(p&&p.enabled) }) },
    rpcUpdateSystemConfig: { fn:'rpc_update_system_config',
      params:(p)=>({ p_key:(p&&p.key)||null, p_value:(p&&('value' in p))?p.value:null }) },
    rpcManageGrowthMemory: { fn:'rpc_manage_growth_memory',
      params:(p)=>({ p_action:(p&&p.action)||null, p_id:(p&&p.id)||null, p_payload:(p&&p.payload)||{} }) },
    rpcRequestRun: { fn:'rpc_request_run',
      params:(p)=>({ p_niche:(p&&p.niche)||'auto', p_story_code:(p&&p.story_code)||null, p_note:(p&&p.note)||null }) }
  };
  function guardRpc(clientName, payload, opts){
    const simulated = !!(opts && opts.simulated);
    if(liveMode && simulated){
      throw new Error('SIMULATION_GUARD: LIVE_MODE aktif — panggilan simulasi ke ' + RPC_MAP[clientName].fn + ' DIBLOKIR (tidak dieksekusi ke database produksi).');
    }
    if(liveMode && !mockMode){
      if(!authenticated) throw new Error(RPC_MAP[clientName].fn + ': masuk dulu sebagai Admin (Mode LIVE baca saja tidak boleh mengubah data).');
      if(typeof SupabaseLive === 'undefined' || typeof SupabaseLive.callRpc !== 'function') throw new Error(RPC_MAP[clientName].fn + ': adapter live belum termuat — panggilan ditolak demi keamanan.');
      const params = (opts && opts.params) ? opts.params : RPC_MAP[clientName].params(payload);
      return SupabaseLive.callRpc(RPC_MAP[clientName].fn, params);
    }
    if(mockMode){
      return { ok:true, mocked:true, executed:false, fn:RPC_MAP[clientName].fn, message:'Mode mock: stub nonaktif — tidak ada panggilan jaringan; siap disambung pada Fase 3.' };
    }
    throw new Error(RPC_MAP[clientName].fn + ': klien live belum disambung — panggilan ditolak demi keamanan.');
  }
  return {
    get LIVE_MODE(){ return liveMode; },
    isLiveMode, isMockMode, isAuthenticated, setAuthenticated, setLiveMode, assertSimulationAllowed,
    rpcHumanGateDecision: (payload, opts) => guardRpc('rpcHumanGateDecision', payload, opts),
    rpcToggleAutopilot: (payload, opts) => guardRpc('rpcToggleAutopilot', payload, opts),
    rpcUpdateSystemConfig: (payload, opts) => guardRpc('rpcUpdateSystemConfig', payload, opts),
    rpcManageGrowthMemory: (payload, opts) => guardRpc('rpcManageGrowthMemory', payload, opts),
    rpcRequestRun: (payload, opts) => guardRpc('rpcRequestRun', payload, opts)
  };
})();
window.RpcClient = RpcClient;
window.assertSimulationAllowed = (action) => RpcClient.assertSimulationAllowed(action);
