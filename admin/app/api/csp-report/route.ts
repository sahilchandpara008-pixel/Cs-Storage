// Browsers post here when the admin's script policy (report-only for now)
// would have blocked something. Nothing is stored: one short log line each,
// so we can check the Vercel logs before turning the policy on for real.
export async function POST(request: Request) {
  const body = (await request.text()).slice(0, 2000);
  console.warn("csp-report", body.replace(/\s+/g, " "));
  return new Response(null, { status: 204 });
}
