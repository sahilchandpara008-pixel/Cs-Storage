import Link from "next/link";
import { deletePost } from "@/app/(panel)/posts/actions";
import { DeleteButton } from "@/components/delete-button";
import { Card, Stat, Table, Td, Th } from "@/components/ui";

export type ChannelViewData = {
  posts: number;
  full_views: number;
  previews: number;
  viewers: number;
  last7: number;
  top: { id: string; title: string; status: string; full_views: number; previews: number; viewers: number; last7: number }[];
};

const n = (v: number) => Number(v ?? 0).toLocaleString("en-IN");

// "Views" box on a channel's page: channel totals and its most-watched posts
// (from admin_channel_views), each with a Delete button.
// showTop false: totals only (the Posts page lists every post itself).
export function ChannelViews({
  channelId,
  data,
  showTop = true,
  caption,
}: {
  channelId: string;
  data: ChannelViewData;
  showTop?: boolean;
  caption?: string;
}) {
  const back = `/channels/${channelId}`;
  return (
    <Card className="mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-gray-900">Views</h2>
        <p className="text-sm text-gray-500">
          {caption ?? `${n(data.posts)} post${data.posts === 1 ? "" : "s"} in this channel`}
        </p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Full views" value={n(data.full_views)} hint="full video played" />
        <Stat label="Preview views" value={n(data.previews)} hint="trailer / preview played" />
        <Stat label="Viewers" value={n(data.viewers)} hint="different phones" />
        <Stat label="Last 7 days" value={n(data.last7)} hint="views this week" />
      </div>

      {showTop && data.top.length > 0 && (
        <div className="mt-4">
          <Table>
            <thead>
              <tr>
                <Th>Post</Th>
                <Th className="text-right md:px-2!">Full views</Th>
                <Th className="text-right md:px-2!">Previews</Th>
                <Th className="text-right md:px-2!">Viewers</Th>
                <Th className="text-right md:px-2!">7 days</Th>
                <Th>
                  <span className="sr-only">Delete</span>
                </Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.top.map((p, i) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <Td main className="md:max-w-80">
                    <Link
                      href={`/posts/${p.id}`}
                      className="font-medium text-gray-900 [overflow-wrap:anywhere] hover:text-brand-700"
                    >
                      <span className="mr-2 tabular-nums text-gray-500">{i + 1}.</span>
                      {p.title}
                    </Link>
                  </Td>
                  <Td className="text-right tabular-nums font-semibold md:px-2!" label="Full" num>
                    {n(p.full_views)}
                  </Td>
                  <Td className="text-right tabular-nums md:px-2!" label="Previews" num>
                    {n(p.previews)}
                  </Td>
                  <Td className="text-right tabular-nums md:px-2!" label="Viewers" num>
                    {n(p.viewers)}
                  </Td>
                  <Td className="text-right tabular-nums md:px-2!" label="7 days" num>
                    {n(p.last7)}
                  </Td>
                  <Td actions className="text-right">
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
              ))}
            </tbody>
          </Table>
          {data.posts > data.top.length && (
            <Link
              href={`/posts?channel=${channelId}&sort=views`}
              className="mt-3 inline-flex min-h-10 items-center text-sm font-medium text-brand-700 hover:underline"
            >
              See all {n(data.posts)} posts with views →
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}
