import { Card, Stat } from "@/components/ui";

export type PostViewData = {
  full_views: number;
  previews: number;
  viewers: number;
  ads_viewers: number;
  last7: number;
  daily: { day: string; full: number; previews: number }[];
};

const n = (v: number) => Number(v ?? 0).toLocaleString("en-IN");
const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

// "Views" section of a post's page: totals, views per day (last 30 days) and
// who watched (ads / organic). Numbers come from admin_post_views.
export function PostViews({ data }: { data: PostViewData }) {
  const daily = data.daily ?? [];
  const max = Math.max(1, ...daily.map((d) => d.full + d.previews));
  const rate = data.previews > 0 ? Math.round((data.full_views / data.previews) * 100) : null;
  const organic = Math.max(0, data.viewers - data.ads_viewers);
  const adsPct = data.viewers > 0 ? (data.ads_viewers / data.viewers) * 100 : 0;

  return (
    <section className="mb-6" aria-label="Views">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Full views" value={n(data.full_views)} hint="full video played" icon="▶" tone="brand" />
        <Stat label="Preview views" value={n(data.previews)} hint="trailer / preview played" icon="◷" tone="blue" />
        <Stat label="Viewers" value={n(data.viewers)} hint="different phones" icon="👤" tone="purple" />
        <Stat
          label="Preview → full"
          value={rate === null ? "—" : `${rate}%`}
          hint="full views per preview"
          icon="↗"
          tone="green"
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-gray-900">Views per day · last 30 days</h2>
            <p className="text-xs text-gray-500">{n(data.last7)} in the last 7 days</p>
          </div>
          <div className="mt-4 flex h-36 items-end gap-[3px]" role="img" aria-label="Views per day for the last 30 days">
            {daily.map((d) => (
              <div
                key={d.day}
                className="flex h-full min-w-0 flex-1 flex-col-reverse gap-px"
                title={`${dayLabel(d.day)}: ${d.full} full, ${d.previews} previews`}
              >
                <span className="block rounded-t-sm bg-brand-500" style={{ height: `${(d.full / max) * 100}%` }} />
                <span className="block rounded-t-sm bg-[#6d7cff]" style={{ height: `${(d.previews / max) * 100}%` }} />
              </div>
            ))}
          </div>
          {daily.length > 0 && (
            <div className="mt-1.5 flex justify-between text-xs text-gray-500">
              <span>{dayLabel(daily[0].day)}</span>
              <span>{dayLabel(daily[daily.length - 1].day)}</span>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Full views
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#6d7cff]" /> Previews
            </span>
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-semibold text-gray-900">Who watched</h2>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-gray-200">
            <span className="block bg-brand-500" style={{ width: `${adsPct}%` }} />
            <span className="block bg-[#6d7cff]" style={{ width: `${data.viewers > 0 ? 100 - adsPct : 0}%` }} />
          </div>
          <div className="mt-3 grid gap-1.5 text-sm text-gray-700">
            <p className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> From ads
              </span>
              <b className="tabular-nums">{n(data.ads_viewers)}</b>
            </p>
            <p className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#6d7cff]" /> Organic
              </span>
              <b className="tabular-nums">{n(organic)}</b>
            </p>
          </div>
          <p className="mt-4 text-xs leading-5 text-gray-500">
            A view is one press of play. The same phone watching twice counts twice in views but once in viewers. Counted
            since 3 Oct 2026.
          </p>
        </Card>
      </div>
    </section>
  );
}
