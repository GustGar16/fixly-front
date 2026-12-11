import type { Booking, CategoryRef } from "@/lib/api/types";

/**
 * Servicio que se agenda como visita para cotizar en sitio (Zelanto Garden). Los conceptos de
 * un trabajo cotizado son de la misma rama pero ya tienen precio (quote_line_id).
 */
export const isQuoteVisit = (item: { category: Pick<CategoryRef, "booking_mode">; quote_line_id?: string | null }) =>
  item.category.booking_mode === "QUOTE_VISIT" && !item.quote_line_id;

/** Visita en la que todo se cotiza en sitio: no hay precio ni pago todavía. */
export const isQuoteOnly = (booking: Pick<Booking, "items">) => booking.items.every(isQuoteVisit);
