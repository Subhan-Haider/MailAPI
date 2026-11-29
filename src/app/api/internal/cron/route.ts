import { NextResponse } from "next/server";
import { processEmailQueue } from "@/lib/queue/worker";

export async function POST(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") || "";
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await processEmailQueue();
  return NextResponse.json({ success: true, ...result });
}

export async function GET(req: Request) {
  return POST(req);
}
