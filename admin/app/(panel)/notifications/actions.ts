"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { withMessage } from "@/lib/format";

const AUDIENCES = ["all", "members", "channels", "premium", "not_premium", "ads", "organic", "guests", "logged_in"];
const ACTIONS = ["home", "post", "channel", "premium", "url"];

// Send (or schedule) a push message; "test" goes only to the owner's phones.
export async function sendPush(formData: FormData) {
  const { supabase } = await requireOwner();
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const test = get("mode") === "test";
  const title = get("title");
  const action = ACTIONS.includes(get("action_type")) ? get("action_type") : "home";
  const audience = test ? "test" : AUDIENCES.includes(get("audience")) ? get("audience") : "all";
  const channels = formData.getAll("channel_ids").map(String).filter((v) => /^[0-9a-f-]{36}$/i.test(v));
  const when = get("when") === "later" && get("scheduled_at") ? get("scheduled_at") : "";
  if (!title) redirect(withMessage("/notifications", "error", "Enter a title."));

  let scheduledAt: string | null = null;
  if (!test && when) {
    // datetime-local is India time (the admin works in IST).
    const d = new Date(`${when}:00+05:30`);
    if (Number.isNaN(d.getTime())) redirect(withMessage("/notifications", "error", "Pick a valid date and time."));
    scheduledAt = d.toISOString();
  }

  const { error } = await supabase.rpc("admin_push_create", {
    p_title: title,
    p_body: get("body"),
    p_image_url: get("image_url") || null,
    p_action_type: action,
    p_action_id: action === "post" ? get("post_id") : action === "channel" ? get("channel_id") : null,
    p_action_url: action === "url" ? get("url") : null,
    p_audience: audience,
    p_channel_ids: audience === "channels" ? channels : [],
    p_scheduled_at: scheduledAt,
  });
  if (error) redirect(withMessage("/notifications", "error", error.message));
  if (!scheduledAt) await supabase.rpc("admin_push_kick");
  revalidatePath("/notifications");
  redirect(
    withMessage(
      test ? "/notifications" : "/notifications?tab=history",
      "ok",
      test
        ? "Test sent to your phone. It should arrive within a minute."
        : scheduledAt
          ? "Message scheduled."
          : "Message is being sent.",
    ),
  );
}

export async function cancelPush(id: string) {
  const { supabase } = await requireOwner();
  const { error } = await supabase.rpc("admin_push_cancel", { p_id: id });
  if (error) redirect(withMessage("/notifications?tab=history", "error", error.message));
  revalidatePath("/notifications");
  redirect(withMessage("/notifications?tab=history", "ok", "Scheduled message cancelled."));
}

const AUTO_KINDS = [
  "payment_reminder",
  "payment_failed",
  "payment_approved",
  "plan_ending",
  "plan_ended",
  "welcome",
  "come_back",
  "new_videos",
];

// Automatic messages: on/off, title and text (and for new videos: who, how often).
export async function saveAuto(kind: string, formData: FormData) {
  const { supabase } = await requireOwner();
  if (!AUTO_KINDS.includes(kind)) redirect(withMessage("/notifications?tab=auto", "error", "Unknown message type."));
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const mode = get("nv_mode");
  const hours = Number(get("interval_hours"));
  const num = (k: string) => {
    const n = Number(get(k));
    return get(k) !== "" && Number.isInteger(n) && n >= 1 && n <= 90 ? n : null;
  };
  const opt = (k: string) => (formData.has(k) ? get(k) : null);
  const video = get("video_post_id");
  const { error } = await supabase.rpc("admin_push_auto_save3", {
    p_kind: kind,
    p_enabled: formData.get("enabled") === "on",
    p_title: get("title"),
    p_body: get("body"),
    p_title2: opt("title2"),
    p_body2: opt("body2"),
    p_title3: opt("title3"),
    p_body3: opt("body3"),
    p_delay1: num("delay1"),
    p_delay2: num("delay2"),
    p_delay3: num("delay3"),
    p_video_post_id: /^[0-9a-f-]{36}$/.test(video) ? video : null,
    p_nv_mode: mode === "members" || mode === "all" ? mode : null,
    p_interval_hours: Number.isInteger(hours) && hours >= 1 && hours <= 48 ? hours : null,
  });
  if (error) redirect(withMessage("/notifications?tab=auto", "error", error.message));
  revalidatePath("/notifications");
  redirect(withMessage("/notifications?tab=auto", "ok", "Saved."));
}

export async function saveChannelMode(channelId: string, formData: FormData) {
  const { supabase } = await requireOwner();
  const mode = String(formData.get("mode") ?? "default");
  const { error } = await supabase.rpc("admin_push_channel_mode", { p_channel_id: channelId, p_mode: mode });
  if (error) redirect(withMessage("/notifications?tab=auto", "error", error.message));
  revalidatePath("/notifications");
  redirect(withMessage("/notifications?tab=auto", "ok", "Channel setting saved."));
}

export async function saveQuiet(formData: FormData) {
  const { supabase } = await requireOwner();
  const { error } = await supabase.rpc("admin_push_quiet_save", {
    p_on: formData.get("quiet_on") === "on",
    p_from: Number(formData.get("quiet_from")),
    p_to: Number(formData.get("quiet_to")),
  });
  if (error) redirect(withMessage("/notifications?tab=auto", "error", error.message));
  revalidatePath("/notifications");
  redirect(withMessage("/notifications?tab=auto", "ok", "Quiet hours saved."));
}

export async function saveNonbuyer(formData: FormData) {
  const { supabase } = await requireOwner();
  const hours = formData
    .getAll("hour")
    .map(Number)
    .filter((h) => Number.isInteger(h) && h >= 0 && h <= 23);
  const msgs: { pos: number; title: string; body: string; enabled: boolean }[] = [];
  for (const [k, v] of formData.entries()) {
    const m = /^title_(\d+)$/.exec(k);
    if (!m) continue;
    const pos = Number(m[1]);
    msgs.push({
      pos,
      title: String(v).trim(),
      body: String(formData.get(`body_${pos}`) ?? "").trim(),
      enabled: formData.get(`on_${pos}`) === "on",
    });
  }
  const { error } = await supabase.rpc("admin_push_nonbuyer_save", {
    p_enabled: formData.get("enabled") === "on",
    p_audience: formData.get("audience") === "ads" ? "ads" : "all",
    p_days: Number(formData.get("days")) || 14,
    p_hours: hours,
    p_msgs: msgs,
  });
  if (error) redirect(withMessage("/notifications?tab=auto", "error", error.message));
  revalidatePath("/notifications");
  redirect(withMessage("/notifications?tab=auto", "ok", "Daily messages saved."));
}
