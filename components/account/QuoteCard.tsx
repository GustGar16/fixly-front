"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import TimePicker, { type Slot } from "@/components/book/TimePicker";
import Button from "@/components/ui/Button";
import { Alert, Card, Field, Spinner, inputClass } from "@/components/ui/form";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { Booking, PaymentMethod, SchedulingRules, WorkQuote } from "@/lib/api/types";
import { PAYMENT_LABELS, UNIT_LABELS, dateOnly, duration, money, timeOnly } from "@/lib/format";
import { toRequestedStart } from "@/lib/schedule";
import { whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { LIMITS, check, problem } from "@/lib/validation";

type Mode = "idle" | "proposed" | "other" | "reject";

const lineLabel = (line: WorkQuote["lines"][number]) =>
  line.quantity && line.unit ? `${line.description} · ${Number(line.quantity)} ${UNIT_LABELS[line.unit]}` : line.description;

/** "viernes, 11 de diciembre, de 10:00 a 13:00". */
function whenLabel(start: string, minutes: number | null) {
  const end = minutes ? timeOnly(new Date(new Date(start).getTime() + minutes * 60_000).toISOString()) : null;
  return `${dateOnly(start)}, ${end ? `de ${timeOnly(start)} a ${end}` : `a las ${timeOnly(start)}`}`;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * La cotización de una visita de cotización. Enviada, trae el día y la hora que propone el
 * colaborador: el cliente la acepta (el trabajo queda confirmado), elige otra hora (queda por
 * confirmar) o la rechaza. Vence a los 15 días.
 */
export default function QuoteCard({
  booking,
  rules,
  onChange,
}: {
  booking: Booking;
  rules: SchedulingRules | null;
  onChange: (next: Booking) => void;
}) {
  const router = useRouter();
  const quote = booking.quote;
  const [mode, setMode] = useState<Mode>("idle");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>("CASH");
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!quote) return null;

  if (quote.status === "DRAFT") {
    return (
      <Card className="space-y-1">
        <h3 className="text-lg font-semibold">Tu cotización</h3>
        <p className="text-sm text-zelanto-ink/75">
          {quote.version > 0
            ? "Estamos actualizando tu cotización. Te avisaremos aquí cuando esté lista."
            : "Estamos preparando tu cotización. Te avisaremos aquí cuando esté lista."}
        </p>
      </Card>
    );
  }

  const open = (next: Mode) => {
    setError(null);
    setMode(next);
  };

  const accept = async () => {
    const proposed = mode === "proposed";
    if (!proposed && !slot?.time) return setError("Elige el día y la hora para el trabajo");
    const invalid = problem(check.notes, notes);
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      const job = await api<Booking>(`/bookings/${booking.id}/quote/accept`, {
        method: "POST",
        body: {
          // Sin hora, se acepta la que propuso el colaborador.
          requested_start: proposed || !slot ? null : toRequestedStart(slot.date, slot.time),
          payment_method: payment,
          client_notes: notes.trim() || null,
        },
      });
      router.push(`/account/bookings/${job.id}?created=1`);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo agendar el trabajo";
      // Si la hora propuesta ya se ocupó o ya pasó, que elija otra.
      if (proposed && message.includes("ya no está disponible")) setMode("other");
      setError(message);
      setBusy(false);
    }
  };

  const reject = async () => {
    const invalid = problem(check.reason, reason);
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      onChange(await api<Booking>(`/bookings/${booking.id}/quote/reject`, { method: "POST", body: { reason: reason.trim() || null } }));
      setMode("idle");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo rechazar la cotización");
    } finally {
      setBusy(false);
    }
  };

  const paymentAndNotes = (
    <>
      <section>
        <h4 className="mb-3 font-semibold">¿Cómo prefieres pagar?</h4>
        <div className="grid grid-cols-2 gap-3">
          {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((method) => (
            <button
              key={method}
              type="button"
              onClick={() => setPayment(method)}
              aria-pressed={payment === method}
              className={cn(
                "rounded-xl border p-3 text-sm font-medium transition-colors",
                payment === method
                  ? "border-zelanto-navy bg-zelanto-navy/5 ring-2 ring-zelanto-navy/20"
                  : "border-zelanto-navy/15 hover:border-zelanto-navy/40",
              )}
            >
              {PAYMENT_LABELS[method]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-zelanto-ink/55">Pagas al terminar el trabajo.</p>
      </section>
      <Field label="¿Algo que debamos saber?" htmlFor="quote-notes" optional>
        <textarea
          id="quote-notes"
          rows={2}
          maxLength={LIMITS.notes}
          className={inputClass}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
    </>
  );

  const back = (
    <Button type="button" variant="ghost" onClick={() => open("idle")}>
      Volver
    </Button>
  );

  return (
    <Card className={cn("space-y-4", quote.status === "SENT" && "border-orange-200")}>
      <div>
        <h3 className="text-lg font-semibold">Tu cotización</h3>
        <p className="mt-1 text-sm text-zelanto-ink/65">
          {quote.status === "SENT" && quote.valid_until && `Vigente hasta el ${dateOnly(quote.valid_until)}.`}
          {quote.status === "ACCEPTED" && "Aceptaste esta cotización y pediste el trabajo."}
          {quote.status === "REJECTED" && "Rechazaste esta cotización."}
          {quote.status === "EXPIRED" && quote.valid_until && `Venció el ${dateOnly(quote.valid_until)}.`}
        </p>
      </div>

      {quote.description && <p className="whitespace-pre-line text-sm text-zelanto-ink/85">{quote.description}</p>}
      <dl className="space-y-2 text-sm">
        {quote.lines.map((line, index) => (
          <div key={index} className="flex justify-between gap-4">
            <dt>{lineLabel(line)}</dt>
            <dd className="shrink-0">{money(line.amount)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t border-zelanto-navy/10 pt-2 text-base font-semibold text-zelanto-navy">
          <dt>Total</dt>
          <dd>{quote.total ? money(quote.total) : "—"}</dd>
        </div>
        {quote.duration_min && (
          <div className="flex justify-between gap-4 text-zelanto-ink/60">
            <dt>Duración estimada</dt>
            <dd>{duration(quote.duration_min)}</dd>
          </div>
        )}
      </dl>

      {quote.status === "SENT" && quote.proposed_start && (
        <div className="flex gap-3 rounded-xl bg-zelanto-mist p-4">
          <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-zelanto-navy" aria-hidden />
          <div className="text-sm">
            <p className="font-semibold text-zelanto-navy">Fecha propuesta</p>
            <p className="mt-0.5 text-zelanto-ink/80">
              {capitalize(whenLabel(quote.proposed_start, quote.duration_min))}
              {booking.provider && ` con ${booking.provider.name}`}.
            </p>
          </div>
        </div>
      )}

      {quote.status === "ACCEPTED" && quote.job_booking_id && (
        <Button href={`/account/bookings/${quote.job_booking_id}`} variant="secondary">
          Ver el trabajo agendado
        </Button>
      )}
      {quote.status === "REJECTED" && quote.rejection_reason && (
        <p className="text-sm text-zelanto-ink/65">Tu comentario: “{quote.rejection_reason}”</p>
      )}
      {quote.status === "EXPIRED" && (
        <p className="text-sm text-zelanto-ink/75">
          Si todavía te interesa,{" "}
          <a href={whatsappLink("Hola Zelanto, mi cotización venció y me gustaría una nueva.")} className="font-semibold underline">
            escríbenos por WhatsApp
          </a>{" "}
          y te enviamos una nueva.
        </p>
      )}

      {quote.status === "SENT" && mode === "idle" && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {quote.proposed_start ? (
            <>
              <Button type="button" onClick={() => open("proposed")}>
                Aceptar
              </Button>
              <Button type="button" variant="secondary" onClick={() => open("other")}>
                Elegir otra hora
              </Button>
            </>
          ) : (
            <Button type="button" onClick={() => open("other")}>
              Aceptar y elegir hora
            </Button>
          )}
          <Button type="button" variant={quote.proposed_start ? "ghost" : "secondary"} onClick={() => open("reject")}>
            Rechazar
          </Button>
        </div>
      )}

      {quote.status === "SENT" && mode === "proposed" && quote.proposed_start && (
        <div className="space-y-5 border-t border-zelanto-navy/10 pt-4">
          <p className="text-sm text-zelanto-ink/75">
            El trabajo queda confirmado para el{" "}
            <strong className="font-semibold text-zelanto-navy">{whenLabel(quote.proposed_start, quote.duration_min)}</strong>.
          </p>
          {paymentAndNotes}
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="button" onClick={() => void accept()} disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : `Confirmar el trabajo por ${money(quote.total ?? 0)}`}
            </Button>
            {back}
          </div>
        </div>
      )}

      {quote.status === "SENT" && mode === "other" && quote.duration_min && (
        <div className="space-y-5 border-t border-zelanto-navy/10 pt-4">
          <div>
            <h4 className="font-semibold">¿Cuándo hacemos el trabajo?</h4>
            <p className="mt-1 text-sm text-zelanto-ink/65">Lo hace quien te cotizó y te confirmará la hora.</p>
          </div>
          {error && <Alert tone="warning">{error}</Alert>}
          {rules ? (
            <TimePicker rules={rules} durationMin={quote.duration_min} value={slot} onChange={setSlot} />
          ) : (
            <Spinner className="h-5 w-5" />
          )}
          {paymentAndNotes}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="button" onClick={() => void accept()} disabled={busy || !slot?.time}>
              {busy ? <Spinner className="h-4 w-4" /> : `Pedir el trabajo por ${money(quote.total ?? 0)}`}
            </Button>
            {back}
          </div>
        </div>
      )}

      {quote.status === "SENT" && mode === "reject" && (
        <div className="space-y-3 border-t border-zelanto-navy/10 pt-4">
          <Field label="¿Qué no te convenció?" htmlFor="quote-reason" optional hint="Nos ayuda a enviarte una mejor propuesta.">
            <input
              id="quote-reason"
              maxLength={LIMITS.reason}
              className={inputClass}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="button" variant="dark" onClick={() => void reject()} disabled={busy}>
              {busy ? <Spinner className="h-4 w-4 text-white" /> : "Rechazar cotización"}
            </Button>
            {back}
          </div>
        </div>
      )}
    </Card>
  );
}
