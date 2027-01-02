// Browsers post here when the admin's script policy
// blocks something. Nothing is stored: one short log line each,
// so blocked items show in the Vercel logs.
export async function POST(request: Request) {
  const body = (await request.text()).slice(0, 2000);
  console.warn("csp-report", body.replace(/\s+/g, " "));
  return new Response(null, { status: 204 });
}
