import { useEffect, useState } from "react";
import { Gauge } from "@phosphor-icons/react";
import { getSupabaseEgress, type SupabaseEgress } from "../../lib/dashboard-api";
import MetricCard from "./MetricCard";

const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });

export default function EgressCard() {
  const [data, setData] = useState<SupabaseEgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await getSupabaseEgress();
      if (!Number.isFinite(result.remainingGb) || !Number.isFinite(result.quotaGb)) {
        throw new Error();
      }
      setData(result);
    } catch (reason) {
      setData(null);
      const message = reason instanceof Error ? reason.message : "";
      setError(message.includes("Chưa cấu hình Supabase")
        ? "Chưa cấu hình Supabase Usage"
        : message.includes("quyền đọc Supabase")
          ? "Kiểm tra quyền đọc Supabase"
          : "Không tải được · Bấm thử lại");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const fetchedAt = data && new Date(data.fetchedAt).toLocaleTimeString("vi-VN", {
    hour: "2-digit", minute: "2-digit",
  });
  return (
    <MetricCard
      icon={Gauge}
      label="Egress còn lại"
      value={data ? `${format.format(data.remainingGb)} GB` : "—"}
      note={loading ? "Đang tải từ Supabase…" : data ? `Hạn mức ${format.format(data.quotaGb)} GB · ${fetchedAt}` : error}
      loading={loading}
      onClick={() => void load()}
    />
  );
}
