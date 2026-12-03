import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { orgFilePreviewUrl } from "@/lib/wa-upload";

/**
 * Show one company file inside the dashboard.
 *
 * The files sit in WordPress's uploads folder and are readable by anyone who
 * has the link, which is fine for a logo but not a place to park a certificate
 * of incorporation in front of a stranger. More practically: a host that sends
 * X-Frame-Options makes an <iframe> of that link go blank, and a blank box is
 * what the admin would otherwise see when they press Preview.
 *
 * So the bytes come through here. The signed pass is made on the server and
 * never reaches the browser, and only the four types a browser can actually
 * draw are let through inline -- anything else is a download, never something
 * that could run as a script on this origin.
 */
const INLINE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf"]);

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  if (!me) return new NextResponse("Not signed in", { status: 401 });

  const { id } = await params;
  if (!/^\d+$/.test(id)) return new NextResponse("No file.", { status: 400 });

  let res: Response;
  try {
    res = await fetch(orgFilePreviewUrl(Number(id), me), { cache: "no-store" });
  } catch {
    return new NextResponse("Could not reach the website to open that file.", { status: 503 });
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    let message = "";
    try {
      message = JSON.parse(body)?.message || "";
    } catch {
      // A WAF page or a PHP warning: the status is the honest part.
    }
    return new NextResponse(message || `The website refused that file (HTTP ${res.status}).`, {
      status: res.status,
    });
  }

  const type = (res.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (!INLINE_TYPES.has(type)) {
    return new NextResponse("That kind of file cannot be shown here. Download it instead.", { status: 415 });
  }

  const wanted = new URL(req.url).searchParams.get("download");
  const name = wanted === "1" ? `name="${safeName(req.headers.get("Content-Disposition") || "")}"` : "";
  return new Response(res.body, {
    headers: {
      "Content-Type": type,
      "Content-Security-Policy": "sandbox",
      "X-Content-Type-Options": "nosniff",
      ...(name ? { "Content-Disposition": `attachment; ${name}` } : {}),
      // A file can be replaced under the same id, so the browser may hold it
      // for a while but must ask again rather than trust its own copy.
      "Cache-Control": "private, max-age=60",
    },
  });
}

/** The plugin already put a filename in its own header; keep it, quote-free. */
function safeName(header: string) {
  const match = /filename="?([^";]+)"?/i.exec(header);
  return (match?.[1] || "file").replace(/["\\]/g, "");
}
