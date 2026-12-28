import { ArrowClockwise, ArrowUpRight, type Users } from "@phosphor-icons/react";
import { Link } from "react-router-dom";

type MetricIcon = typeof Users;

export default function MetricCard({
  icon: Icon,
  label,
  value,
  note,
  to,
  onClick,
  loading,
  emphasis = false,
}: {
  icon: MetricIcon;
  label: string;
  value: string;
  note: string;
  emphasis?: boolean;
} & ({ to: string; onClick?: never; loading?: never } | { to?: never; onClick: () => void; loading: boolean })) {
  const className = "group flex min-h-[92px] items-start gap-1 sm:gap-3 rounded-lg border border-outline-variant/60 bg-surface-container-lowest p-2.5 text-left sm:p-3.5 shadow-[0_8px_22px_rgba(91,49,63,0.04)] transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";
  const content = (
    <>
      <span className="hidden sm:grid size-9 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
        <Icon aria-hidden="true" size={19} weight="bold" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-on-surface-variant">{label}</span>
        <span className={`mt-1 block text-xl font-extrabold tabular-nums tracking-tight ${emphasis ? "text-primary" : "text-on-surface"}`}>
          {value}
        </span>
        <span className="mt-1 block text-[11px] leading-4 text-on-surface-variant">{note}</span>
      </span>
      {onClick
        ? <ArrowClockwise aria-hidden="true" size={16} className={`shrink-0 text-outline group-hover:text-primary ${loading ? "animate-spin" : ""}`} />
        : <ArrowUpRight aria-hidden="true" size={16} className="hidden sm:block text-outline transition-colors group-hover:text-primary" />}
    </>
  );
  return onClick
    ? <button type="button" data-refresh-egress className={className} onClick={onClick} disabled={loading}
        title="Tải lại từ Supabase" aria-busy={loading} aria-live="polite">{content}</button>
    : <Link to={to} className={className}>{content}</Link>;
}
