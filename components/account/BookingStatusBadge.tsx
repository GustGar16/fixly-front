import type { BookingStatus, QuoteStatus } from "@/lib/api/types";
import { QUOTE_STATUS_INFO, STATUS_INFO } from "@/lib/format";
import { cn } from "@/lib/utils";

/** El estado de la visita; si es de cotización y ya terminó, el de su cotización. */
export default function BookingStatusBadge({
  status,
  quote,
}: {
  status: BookingStatus;
  quote?: { status: QuoteStatus } | null;
}) {
  const info = status === "COMPLETED" && quote ? QUOTE_STATUS_INFO[quote.status] : STATUS_INFO[status];
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", info.tone)}>
      {info.label}
    </span>
  );
}
