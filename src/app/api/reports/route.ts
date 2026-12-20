import { requireViewer } from "@/lib/auth";
import { json } from "@/lib/http";
import { listReports } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const reports = await listReports();
  return json({ reports });
}
