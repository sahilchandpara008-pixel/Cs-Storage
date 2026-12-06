// Sends app events to Google Ads (App Conversion Tracking and Remarketing
// API v1.1, server to server) and saves Google's answer: did this install come
// from one of our Google ads? Woken every 2 minutes by pg_cron
// (public.google_ads_tick) only while tracking is on and something is queued.
// Needs the Edge Function secrets GOOGLE_ADS_DEV_TOKEN and GOOGLE_ADS_LINK_ID;
// without them it does nothing and leaves the queue alone.
import { createClient } from "npm:@supabase/supabase-js@2";

const BASE = "https://www.googleadservices.com/pagead/conversion/app/1.1";
const PRODUCT = "FlixvaultS2S/1.0"; // our own server-side sender, for the User-Agent
const ZERO_ID = "00000000-0000-0000-0000-000000000000";

type Ev = {
  id: number;
  event_type: "first_open" | "ecommerce_purchase";
  event_time: number;
  first_open_time: number;
  value: number | null;
  currency: string | null;
  ad_id: string | null;
  ip: string | null;
  gclid: string | null;
  meta_install: boolean;
  app_version: string;
  os_version: string | null;
  model: string | null;
  build: string | null;
  locale: string;
};

const secs = (t: number) => Number(t).toFixed(6);
const clean = (s: string | null | undefined, d: string) => (s && s.trim() ? s.trim() : d);

async function send(ev: Ev, dev: string, link: string) {
  const adId = ev.ad_id && ev.ad_id !== ZERO_ID ? ev.ad_id : null;
  if (!adId && !ev.gclid) return { skip: true, response: "no advertising ID or Google click ID on this install" };
  if (!ev.ip) return { skip: true, response: "no device IP" };

  const q = new URLSearchParams({
    dev_token: dev,
    link_id: link,
    app_event_type: ev.event_type,
    rdid: adId ?? ZERO_ID,
    id_type: "advertisingid",
    lat: adId ? "0" : "1",
    app_version: ev.app_version,
    os_version: clean(ev.os_version, "0"),
    sdk_version: "1.0",
    timestamp: secs(ev.event_time),
    eea: "0",
    ctry_c: "IN",
  });
  if (ev.event_type !== "first_open") q.set("fot", secs(ev.first_open_time));
  if (ev.value != null) {
    q.set("value", String(ev.value));
    q.set("currency_code", ev.currency ?? "INR");
  }
  if (ev.gclid) {
    q.set("market_referrer_gclid", ev.gclid);
    if (!adId) q.set("gclid_only_request", "1");
  }
  const headers = {
    "User-Agent": `${PRODUCT} (Android ${clean(ev.os_version, "0")}; ${ev.locale}; ${clean(ev.model, "_")}; Build/${clean(ev.build, "_")}; Proxy)`,
    "X-Forwarded-For": ev.ip,
    "Content-Length": "0",
  };

  let res: Response;
  try {
    res = await fetch(`${BASE}?${q}`, { method: "POST", headers });
  } catch (e) {
    return { retry: true, response: `network: ${String(e).slice(0, 300)}` };
  }
  const text = await res.text();
  // Never store the developer token in the response log.
  const logged = text.replaceAll(dev, "***").slice(0, 2000);
  if (res.status >= 500 || res.status === 429) return { retry: true, response: `${res.status}: ${logged}` };
  let body: { ad_events?: Record<string, unknown>[]; errors?: string[]; attributed?: boolean } = {};
  try {
    body = JSON.parse(text);
  } catch { /* not JSON */ }
  if (!res.ok || (body.errors && body.errors.length)) {
    return { ok: false, response: `${res.status}: ${logged}` };
  }

  const ad = (body.ad_events ?? [])[0];
  const attributed = Boolean(body.attributed) && !!ad;
  // Tell Google whose ad we credit. Meta-verified installs go to Meta.
  if (ad?.ad_event_id) {
    q.set("ad_event_id", String(ad.ad_event_id));
    q.set("attributed", ev.meta_install ? "0" : "1");
    try {
      await fetch(`${BASE}/cross_network?${q}`, { method: "POST", headers });
    } catch { /* best effort */ }
  }
  return {
    ok: true,
    attributed: attributed && !ev.meta_install,
    campaign_type: ad?.campaign_type ?? null,
    campaign_id: ad?.campaign_id != null ? String(ad.campaign_id) : null,
    campaign_name: ad?.campaign_name ?? null,
    response: logged,
  };
}

Deno.serve(async () => {
  const dev = Deno.env.get("GOOGLE_ADS_DEV_TOKEN");
  const link = Deno.env.get("GOOGLE_ADS_LINK_ID");
  if (!dev || !link) return Response.json({ skipped: "GOOGLE_ADS_DEV_TOKEN / GOOGLE_ADS_LINK_ID not set" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: settings } = await db.from("google_ads_settings").select("enabled").eq("id", 1).single();
  if (!settings?.enabled) return Response.json({ skipped: "disabled" });

  const { data: events, error } = await db.rpc("google_ads_claim", { p_limit: 50 });
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const results = [];
  for (const ev of (events ?? []) as Ev[]) {
    results.push({ id: ev.id, ...(await send(ev, dev, link)) });
  }
  if (results.length) {
    const { error: e2 } = await db.rpc("google_ads_finish", { p_results: results });
    if (e2) return Response.json({ error: e2.message }, { status: 500 });
  }
  return Response.json({
    sent: results.length,
    attributed: results.filter((r) => "attributed" in r && r.attributed).length,
  });
});
