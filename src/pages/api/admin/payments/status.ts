import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "@/lib/server/auth";
import { toPaymentSummary, type DbRow } from "@/lib/server/rows";
import { getDb, nowIso } from "@/lib/server/supabaseAdmin";

interface PaymentStatusBody {
  payment_id?: string;
  status?: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const admin = await requireAdmin(req);
  if (!admin.ok) {
    return res.status(admin.status).json({ error: admin.error });
  }

  const body = (req.body || {}) as PaymentStatusBody;
  const paymentId = (body.payment_id || "").trim();
  const status = (body.status || "").trim().toLowerCase();

  if (!paymentId) {
    return res.status(400).json({ error: "payment_id is required" });
  }
  if (status !== "pending" && status !== "approved" && status !== "rejected") {
    return res.status(400).json({
      error: "Invalid status. Must be 'pending', 'approved', or 'rejected'",
    });
  }

  const db = getDb();
  if (!db) return res.status(404).json({ error: "Payment not found" });

  const { data, error } = await db
    .from("payments")
    .update({
      status,
      approved_at: status === "approved" ? nowIso() : null,
    })
    .eq("id", paymentId)
    .select("*")
    .maybeSingle();

  if (error) {
    return res.status(500).json({ error: `Database error: ${error.message}` });
  }
  if (!data) {
    return res.status(404).json({ error: "Payment not found" });
  }

  const payment = toPaymentSummary(data as DbRow);

  if (status === "approved") {
    await db
      .from("users")
      .update({ tier: "pro", updated_at: nowIso() })
      .eq("id", payment.user_id);
  }

  return res.status(200).json(payment);
}
