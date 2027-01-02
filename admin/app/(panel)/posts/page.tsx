import Link from "next/link";
import { DatePresets } from "@/components/date-range";
import { ChannelViews, type ChannelViewData } from "@/components/channel-views";
import { DeleteButton } from "@/components/delete-button";
import {
  AudienceBadge,
  Badge,
  Button,
  Empty,
  Flash,
  Input,
  LinkButton,
  PageHeader,
  Select,
  StatusBadge,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { dayEnd, dayStart, isDate } from "@/lib/dates";
import { AUDIENCES, STATUSES, formatDate } from "@/lib/format";
import { publicUrl } from "@/lib/supabase/browser";
import { deletePost } from "./actions";

type Row = {
  id: string;
  title: string;
  audience: string;
  status: string;
  published_at: string | null;
  view_count: number;
  channels: { name: string } | null;
  channel_folders: { name: string } | null;
  post_items: { is_premium: boolean; thumb_key: string | null; position: number; processing_status: string }[];
};

type ViewStats = { post_id: string; previews: number; viewers: number; last7: number };

// Why a published post isn't live in the app yet (the database hides it).
function hiddenReason(p: Row, now: number) {
  if (p.status !== "published") return null;
  if (p.post_items.some((i) => i.processing_status === "failed")) return { tone: "red" as const, text: "Video failed" };
  if (p.post_items.some((i) => i.processing_status === "pending")) return { tone: "blue" as const, text: "Encoding…" };
  if (p.published_at && new Date(p.published_at).getTime() > now) {
    const hours = Math.max(1, Math.round((new Date(p.published_at).getTime() - now) / 3_600_000));
    return { tone: "blue" as const, text: `Scheduled · in ${hours} h` };
  }
  return null;
}

type SortKey = "newest" | "published" | "title" | "views" | "previews" | "viewers" | "last7";
const SORT_KEYS: SortKey[] = ["newest", "published", "title", "views", "previews", "viewers", "last7"];
const defaultDir = (k: SortKey): "asc" | "desc" => (k === "title" ? "asc" : "desc");

// A clickable column title with an up/down arrow (desktop table).
function SortHead({
  label,
  href,
  state,
  right,
}: {
  label: string;
  href: string;
  state: "asc" | "desc" | null;
  right?: boolean;
}) {
  return (
    <Th className={`md:px-2! ${right ? "text-right" : ""}`}>
      <Link
        href={href}
        scroll={false}
        aria-label={`Sort by ${label}${state === "desc" ? ", now highest first" : state === "asc" ? ", now lowest first" : ""}`}
        className={`group inline-flex items-center gap-1 rounded transition-colors hover:text-gray-900 ${
          right ? "flex-row-reverse" : ""
        } ${state ? "text-gray-900" : ""}`}
      >
        {label}
        <svg aria-hidden="true" viewBox="0 0 12 16" width="9" height="12" className="shrink-0">
          <path d="M6 1 10 6H2z" fill="currentColor" className={state === "asc" ? "text-brand-500" : "opacity-30 group-hover:opacity-60"} />
          <path d="M6 15 2 10h8z" fill="currentColor" className={state === "desc" ? "text-brand-500" : "opacity-30 group-hover:opacity-60"} />
        </svg>
      </Link>
    </Th>
  );
}

// "23 Nov 2026, 05:10 pm" -> date line and a smaller time line.
function DateTime({ value }: { value: string | null }) {
  const text = formatDate(value);
  const [day, time] = text.split(", ");
  return (
    <span className="whitespace-nowrap">
      {day}
      {time && <span className="block text-xs text-gray-500 max-md:inline max-md:before:content-['_·_']">{time}</span>}
    </span>
  );
}

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; channel?: string; folder?: string; audience?: string; status?: string; q?: string; sort?: string; dir?: string; from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();

  // Started now, awaited together with the posts query below.
  const channelsReq = supabase.from("channels").select("id, name").order("name");

  let query = supabase
    .from("posts")
    .select("id, title, audience, status, published_at, view_count, channels(name), channel_folders(name), post_items(is_premium, thumb_key, position, processing_status)")
    .limit(300);
  const from = isDate(sp.from) ? sp.from : undefined;
  const to = isDate(sp.to) ? sp.to : undefined;
  if (dayStart(from)) query = query.gte("created_at", dayStart(from)!);
  if (dayEnd(to)) query = query.lt("created_at", dayEnd(to)!);
  // Sort: a column (sort=…) and a direction (dir=asc|desc). Clicking a
  // column title flips the direction; "oldest" is the old link for newest↑.
  const sortKey: SortKey = SORT_KEYS.includes(sp.sort as SortKey) ? (sp.sort as SortKey) : "newest";
  const dir: "asc" | "desc" =
    sp.sort === "oldest" ? "asc" : sp.dir === "asc" || sp.dir === "desc" ? sp.dir : defaultDir(sortKey);
  const asc = dir === "asc";
  if (sortKey === "views") query = query.order("view_count", { ascending: asc });
  else if (sortKey === "title") query = query.order("title", { ascending: asc });
  else if (sortKey === "published") query = query.order("published_at", { ascending: asc, nullsFirst: false });
  else query = query.order("created_at", { ascending: sortKey === "newest" ? asc : false });
  const isUuid = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v);
  if (isUuid(sp.channel)) query = query.eq("channel_id", sp.channel!);
  if (isUuid(sp.folder)) query = query.eq("folder_id", sp.folder!);
  if (sp.audience) query = query.eq("audience", sp.audience);
  if (sp.status) query = query.eq("status", sp.status);
  const q = sp.q?.trim();
  if (q) query = query.ilike("title", `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  const [{ data: channels }, { data, error: loadError }] = await Promise.all([channelsReq, query]);
  const rows = (data ?? []) as unknown as Row[];

  // Previews, viewers (different phones) and last-7-day plays for these posts,
  // and view totals for exactly the posts in this list (all, or the filter).
  // Both need the post ids, so they run together after the posts query.
  const ids = rows.map((r) => r.id);
  const [{ data: statRows }, { data: totals }] = rows.length
    ? await Promise.all([
        supabase.rpc("admin_post_view_stats", { p_ids: ids }),
        supabase.rpc("admin_posts_view_totals", { p_ids: ids }),
      ])
    : [{ data: [] }, { data: null }];
  const stats = new Map(((statRows ?? []) as ViewStats[]).map((s) => [s.post_id, s]));
  const filtered = !!(sp.channel || sp.folder || sp.audience || sp.status || sp.q || sp.from || sp.to);
  const stat = (id: string, k: "previews" | "viewers" | "last7") => Number(stats.get(id)?.[k] ?? 0);
  if (sortKey === "previews" || sortKey === "viewers" || sortKey === "last7") {
    const k = sortKey;
    rows.sort((a, b) => (stat(a.id, k) - stat(b.id, k)) * (asc ? 1 : -1));
  }
  // Link for a column title: same filters, that column, flipped if it is
  // already the sorted one.
  const sortHref = (k: SortKey) => {
    const p = new URLSearchParams();
    for (const [name, v] of Object.entries(sp)) if (v && !["ok", "error", "sort", "dir"].includes(name)) p.set(name, v);
    p.set("sort", k);
    p.set("dir", sortKey === k ? (asc ? "desc" : "asc") : defaultDir(k));
    return `/posts?${p.toString()}`;
  };
  const head = (label: string, k: SortKey, right = false) => (
    <SortHead label={label} href={sortHref(k)} state={sortKey === k ? dir : null} right={right} />
  );

  const now = Date.now();
  // Where a Delete from this list returns to: the same filters, no old message.
  const backParams = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (v && k !== "ok" && k !== "error") backParams.set(k, v);
  const back = backParams.size ? `/posts?${backParams.toString()}` : "/posts";

  return (
    <>
      <PageHeader
        title="Posts"
        subtitle="Everything posted to channels. Published posts appear in the app's Explore and Feed."
        action={
          <div className="flex gap-2">
            <LinkButton variant="secondary" href={sp.channel ? `/posts/new?mode=bulk&channel=${sp.channel}` : "/posts/new?mode=bulk"}>
              Bulk upload
            </LinkButton>
            <LinkButton href={sp.channel ? `/posts/new?channel=${sp.channel}` : "/posts/new"}>New post</LinkButton>
          </div>
        }
      />
      <Flash ok={sp.ok} error={sp.error ?? loadError?.message} />

      {totals && (
        <ChannelViews
          channelId={sp.channel ?? ""}
          data={{ ...(totals as Omit<ChannelViewData, "top">), top: [] }}
          showTop={false}
          caption={`${rows.length.toLocaleString("en-IN")} post${rows.length === 1 ? "" : "s"} ${filtered ? "in this filter" : "in total"}`}
        />
      )}

      <DatePresets
        className="mb-3"
        from={isDate(sp.from) ? sp.from : undefined}
        to={isDate(sp.to) ? sp.to : undefined}
        href={(f, t) => {
          const p = new URLSearchParams();
          for (const [k, v] of Object.entries({ ...sp, ok: undefined, error: undefined, from: f, to: t })) if (v) p.set(k, v);
          return `/posts?${p.toString()}`;
        }}
      />
      <form className="mb-4 grid gap-3 sm:grid-cols-4 lg:grid-cols-8">
        <Input name="q" defaultValue={sp.q ?? ""} placeholder="Search titles" aria-label="Search titles" />
        {sp.folder && <input type="hidden" name="folder" value={sp.folder} />}
        <Select name="channel" defaultValue={sp.channel ?? ""} aria-label="Channel">
          <option value="">All channels</option>
          {(channels ?? []).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Select name="audience" defaultValue={sp.audience ?? ""} aria-label="Audience">
          <option value="">Any audience</option>
          {AUDIENCES.map((a) => (
            <option key={a.value} value={a.value}>{a.label}</option>
          ))}
        </Select>
        <Select name="status" defaultValue={sp.status ?? ""} aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </Select>
        <Select key={`${sortKey}-${dir}`} name="sort" defaultValue={sp.sort === "oldest" ? "oldest" : sortKey} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="published">Latest published</option>
          <option value="views">Most full views</option>
          <option value="previews">Most previews</option>
          <option value="viewers">Most viewers</option>
          <option value="last7">Most views this week</option>
          <option value="title">Title A–Z</option>
        </Select>
        <Input type="date" name="from" defaultValue={isDate(sp.from) ? sp.from : ""} aria-label="Uploaded from" title="Uploaded from" />
        <Input type="date" name="to" defaultValue={isDate(sp.to) ? sp.to : ""} aria-label="Uploaded to" title="Uploaded to" />
        <Button variant="secondary" type="submit">Filter</Button>
      </form>


      {rows.length === 0 ? (
        <Empty>No posts match. Create a post to get started.</Empty>
      ) : (
        <Table>
          <thead>
            <tr>
              {head("Post", "title")}
              <Th className="md:px-2!">Status</Th>
              <Th className="md:px-2!">Media</Th>
              {head("Full views", "views", true)}
              {head("Previews", "previews", true)}
              {head("Viewers", "viewers", true)}
              {head("7 days", "last7", true)}
              {head("Published", "published")}
              <Th className="md:px-2!">
                <span className="sr-only">Delete</span>
              </Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((p) => {
              const premium = p.post_items.filter((i) => i.is_premium).length;
              const thumb = [...p.post_items].sort((a, b) => a.position - b.position)[0]?.thumb_key;
              const hidden = hiddenReason(p, now);
              return (
                <tr key={p.id} className="transition-colors hover:bg-gray-50">
                  <Td main className="md:min-w-56 md:max-w-80 md:pr-2!">
                    <Link href={`/posts/${p.id}`} className="group flex items-center gap-3">
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={publicUrl(thumb)!}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-gray-200"
                        />
                      ) : (
                        <span className="h-11 w-11 shrink-0 rounded-lg bg-gray-100 ring-1 ring-gray-200" />
                      )}
                      <span className="min-w-0">
                        <span className="block font-medium text-gray-900 [overflow-wrap:anywhere] group-hover:text-brand-700">
                          {p.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-gray-500 [overflow-wrap:anywhere]">
                          {p.channels?.name ?? "No channel"}
                          {p.channel_folders && <> › {p.channel_folders.name}</>}
                        </span>
                      </span>
                    </Link>
                  </Td>
                  <Td side className="md:px-2!">
                    <span className="flex flex-col items-start gap-1 max-md:flex-row max-md:flex-wrap max-md:items-center">
                      {hidden ? <Badge tone={hidden.tone}>{hidden.text}</Badge> : <StatusBadge status={p.status} />}
                      <AudienceBadge audience={p.audience} />
                    </span>
                  </Td>
                  <Td label="Media" className="whitespace-nowrap md:px-2!">
                    <span className="inline-flex items-center gap-1.5">
                      {p.post_items.length} {p.post_items.length === 1 ? "file" : "files"}
                      {premium > 0 && <Badge tone="amber">👑 {premium}</Badge>}
                    </span>
                  </Td>
                  <Td className="text-right tabular-nums font-semibold text-gray-900 md:px-2!" label="Full" num>
                    {p.view_count.toLocaleString("en-IN")}
                  </Td>
                  <Td className="text-right tabular-nums md:px-2!" label="Previews" num>{stat(p.id, "previews").toLocaleString("en-IN")}</Td>
                  <Td className="text-right tabular-nums md:px-2!" label="Viewers" num>{stat(p.id, "viewers").toLocaleString("en-IN")}</Td>
                  <Td className="text-right tabular-nums md:px-2!" label="7 days" num>{stat(p.id, "last7").toLocaleString("en-IN")}</Td>
                  <Td className="md:px-2!" label="Published">
                    <DateTime value={p.published_at} />
                  </Td>
                  <Td actions className="md:px-2! md:text-right">
                    <form action={deletePost.bind(null, p.id, back)}>
                      <DeleteButton
                        label="Delete"
                        pendingLabel="Deleting…"
                        compact
                        confirmText={`Delete "${p.title}" and permanently remove its videos and images? This cannot be undone.`}
                      />
                    </form>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}
