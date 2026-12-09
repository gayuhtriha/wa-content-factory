// WA Content Factory — Cloudflare Edge Webhook & 1-Slot Precision Cron Worker (Rp 0 Free Tier).
//
// Memakai HANYA 1 slot Cron Trigger akun Cloudflare (interval 5 menit):
//   - Tepat 06:00 WIB (23:00 UTC) -> memicu GitHub Actions mode "production-once"
//   - Tepat 23:00 WIB (16:00 UTC) -> memicu GitHub Actions mode "ops-check"
//   - 286 titik 5-menit lainnya   -> cek ringan PostgREST (< 30 ms, Rp 0); HANYA
//     memicu GitHub Actions mode "tick" bila ada run_requests 'pending' (tombol
//     Jalankan Cerita Sekarang) atau cerita 'scheduled' siap terbit.
//   - POST /telegram-webhook      -> jawab klik Setujui/Tolak < 200 ms + update Supabase
//   - POST /wakeup                -> pemicu instan ber-debounce 45 detik

let lastWakeupEpochMs = 0;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function resolveScheduledAction(scheduledTimeMs) {
  const ts = Number.isFinite(scheduledTimeMs) ? scheduledTimeMs : Date.now();
  // WIB = UTC + 7 jam tetap (tanpa DST)
  const wibDate = new Date(ts + 7 * 3600 * 1000);
  const wibHour = wibDate.getUTCHours();
  const wibMinute = wibDate.getUTCMinutes();

  if (wibHour === 6 && wibMinute >= 0 && wibMinute < 5) {
    return "production-once";
  }
  if (wibHour === 23 && wibMinute >= 0 && wibMinute < 5) {
    return "ops-check";
  }
  return "sweep-pending";
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === "/health") {
      return Response.json(
        {
          status: "ok",
          service: "wa-content-factory-edge",
          version: "1.6.2",
          cron_slots_used: 1,
        },
        { headers: CORS_HEADERS }
      );
    }

    if (url.pathname === "/telegram-webhook" && request.method === "POST") {
      const secret = env.TELEGRAM_WEBHOOK_SECRET || "";
      if (secret) {
        const hdr = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
        if (hdr !== secret) {
          return Response.json({ error: "forbidden" }, { status: 403 });
        }
      }
      const update = await request.json();
      return handleTelegramWebhook(update, env, ctx);
    }

    if (url.pathname === "/wakeup" && request.method === "POST") {
      const now = Date.now();
      if (now - lastWakeupEpochMs < 45000) {
        return Response.json(
          { ok: true, dispatched: false, reason: "debounced_45s" },
          { headers: CORS_HEADERS }
        );
      }
      const pending = await hasPendingWorkInSupabase(env);
      if (!pending.hasWork) {
        return Response.json(
          { ok: true, dispatched: false, reason: pending.reason },
          { headers: CORS_HEADERS }
        );
      }
      lastWakeupEpochMs = now;
      const dispatched = await dispatchGithubWorkflow(env, "tick");
      return Response.json(
        { ok: true, dispatched, reason: pending.reason },
        { headers: CORS_HEADERS }
      );
    }

    if (url.pathname === "/dispatch" && request.method === "POST") {
      const auth = request.headers.get("Authorization") || "";
      if (!env.WORKER_DISPATCH_TOKEN || auth !== `Bearer ${env.WORKER_DISPATCH_TOKEN}`) {
        return Response.json({ error: "unauthorized" }, { status: 401, headers: CORS_HEADERS });
      }
      const body = await request.json().catch(() => ({}));
      const ok = await dispatchGithubWorkflow(env, body.mode || "tick");
      return Response.json(
        { dispatched: ok, mode: body.mode || "tick" },
        { headers: CORS_HEADERS }
      );
    }

    return Response.json({ error: "not_found" }, { status: 404, headers: CORS_HEADERS });
  },

  async scheduled(event, env, ctx) {
    const action = resolveScheduledAction(event && event.scheduledTime);
    if (action === "production-once") {
      ctx.waitUntil(dispatchGithubWorkflow(env, "production-once"));
      return;
    }
    if (action === "ops-check") {
      ctx.waitUntil(dispatchGithubWorkflow(env, "ops-check"));
      return;
    }
    ctx.waitUntil(sweepPendingWorkAndDispatch(env));
  },
};

async function sweepPendingWorkAndDispatch(env) {
  const pending = await hasPendingWorkInSupabase(env);
  if (!pending.hasWork) return false;
  return dispatchGithubWorkflow(env, "tick");
}

async function hasPendingWorkInSupabase(env) {
  const base = (env.SUPABASE_URL || "").replace(/\/+$/, "");
  const srKey = env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!base || !srKey) {
    return { hasWork: false, reason: "missing_supabase_env" };
  }

  const headers = {
    apikey: srKey,
    Authorization: `Bearer ${srKey}`,
    Accept: "application/json",
  };

  const reqRes = await fetch(
    `${base}/rest/v1/run_requests?status=eq.pending&select=id,niche&order=created_at.asc&limit=1`,
    { headers }
  );
  const reqRows = await reqRes.json().catch(() => []);
  if (Array.isArray(reqRows) && reqRows.length > 0) {
    return { hasWork: true, reason: "pending_run_request" };
  }

  const schedRes = await fetch(
    `${base}/rest/v1/stories?status=eq.scheduled&select=id,story_code&limit=1`,
    { headers }
  );
  const schedRows = await schedRes.json().catch(() => []);
  if (Array.isArray(schedRows) && schedRows.length > 0) {
    return { hasWork: true, reason: "scheduled_story_ready" };
  }

  return { hasWork: false, reason: "idle" };
}

async function answerTelegramCallback(token, callbackId, text) {
  if (!token || !callbackId) return;
  await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ callback_query_id: callbackId, text: text.slice(0, 190) }),
  });
}

async function handleTelegramWebhook(update, env, ctx) {
  const cb = update && update.callback_query;
  if (!cb || typeof cb.data !== "string") {
    return Response.json({ ok: true, ignored: true });
  }
  const parts = cb.data.split(":");
  if (parts.length !== 3 || parts[0] !== "hg" || (parts[2] !== "approve" && parts[2] !== "reject")) {
    return Response.json({ ok: true, ignored: true });
  }
  const [, storyCode, decision] = parts;
  const targetStatus = decision === "approve" ? "scheduled" : "failed_dlq";

  // 1) Jawab callback SEGERA (< 200 ms) sebelum operasi Supabase agar tombol berhenti berputar
  await answerTelegramCallback(
    env.TELEGRAM_BOT_TOKEN,
    cb.id,
    `Memproses keputusan ${decision === "approve" ? "SETUJU" : "TOLAK"} untuk ${storyCode}...`
  );

  // 2) Mutasi idempoten di Supabase + langsung bangunkan publisher bila DISETUJUI
  ctx.waitUntil((async () => {
    await applyHumanGateToSupabase(env, storyCode, decision, targetStatus);
    if (targetStatus === "scheduled") {
      await dispatchGithubWorkflow(env, "tick");
    }
  })());
  return Response.json({ ok: true, story_code: storyCode, target_status: targetStatus });
}

async function applyHumanGateToSupabase(env, storyCode, decision, targetStatus) {
  const base = (env.SUPABASE_URL || "").replace(/\/+$/, "");
  const srKey = env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!base || !srKey) return;

  const headers = {
    apikey: srKey,
    Authorization: `Bearer ${srKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  const getRes = await fetch(
    `${base}/rest/v1/stories?story_code=eq.${encodeURIComponent(storyCode)}&select=id,story_code,status&order=part_number.desc&limit=1`,
    { headers }
  );
  const rows = await getRes.json().catch(() => []);
  const story = Array.isArray(rows) && rows[0];
  if (!story || story.status !== "pending_human") return;

  const patchRes = await fetch(
    `${base}/rest/v1/stories?id=eq.${story.id}&status=eq.pending_human`,
    {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify({ status: targetStatus }),
    }
  );
  const updated = await patchRes.json().catch(() => []);
  if (!Array.isArray(updated) || updated.length === 0) return;

  const msgRef = `MSG-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  await fetch(`${base}/rest/v1/agent_messages`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      msg_ref: msgRef,
      ref_id: storyCode,
      from_agent: "human-gate",
      to_agent: "orchestrator",
      msg_type: "DECISION_NEEDED",
      topic: "human-gate:decision",
      priority: "normal",
      body: `Keputusan Human Gate via Telegram Webhook: ${decision} -> status ${targetStatus}`,
      evidence: `story_id=${story.id}`,
      status: "decided",
      responded_at: new Date().toISOString(),
    }),
  });

  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text: `Keputusan Human Gate ${storyCode} tercatat: ${decision === "approve" ? "DISETUJUI -> scheduled" : "DITOLAK -> failed_dlq"}.`,
      }),
    });
  }
}

async function dispatchGithubWorkflow(env, mode) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return false;
  const res = await fetch(
    `https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/wa-factory-pipeline.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "wa-content-factory-edge-worker",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref: "main", inputs: { mode } }),
    }
  );
  return res.status === 204;
}
