"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  reservationId: string;
  bookingStatus: string;
  paymentStatus: string;
};

export function AdminReservationActions({
  reservationId,
  bookingStatus,
  paymentStatus,
}: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelMessage, setCancelMessage] = useState("");

  const canApprove =
    bookingStatus !== "confirmed" &&
    bookingStatus !== "completed" &&
    bookingStatus !== "cancelled";
  const canConfirmPayment =
    bookingStatus === "confirmed" &&
    paymentStatus !== "confirmed" &&
    paymentStatus !== "cancelled";
  const canCancel = bookingStatus !== "cancelled" && bookingStatus !== "completed";

  const patch = async (body: Record<string, unknown>) => {
    setMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/reservations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId, ...body }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMsg(json.error ?? "No se pudo actualizar la solicitud.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setMsg("Error de red al actualizar la solicitud.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-[var(--dove-grey)]/70 bg-white p-5">
      <h2 className="font-[family-name:var(--heading-font)] text-lg font-semibold text-[var(--charcoal)]">
        Revisar y aprobar
      </h2>
      <p className="mt-2 text-sm text-[var(--charcoal)]/70">
        Al aprobar, el huésped recibe un correo automático con fechas, pago, contrato y horarios.
      </p>
      {msg ? <p className="mt-3 text-sm text-red-700/90">{msg}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {canApprove ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void patch({ action: "confirm_stay" })}
            className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Aprobar solicitud
          </button>
        ) : null}
        {canConfirmPayment ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void patch({ action: "confirm_payment" })}
            className="rounded-full bg-teal-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Confirmar pago
          </button>
        ) : null}
        {canCancel ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setCancelOpen(true);
              setCancelMessage("");
              setMsg(null);
            }}
            className="rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Rechazar / cancelar
          </button>
        ) : null}
      </div>

      {cancelOpen ? (
        <div className="mt-4 rounded-xl border border-[var(--dove-grey)]/60 bg-[var(--ivory)]/50 p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--charcoal)]/70">
            Motivo para el huésped
          </label>
          <textarea
            value={cancelMessage}
            onChange={(e) => setCancelMessage(e.target.value)}
            rows={3}
            className="mt-2 w-full rounded-xl border border-[var(--dove-grey)] bg-white px-3 py-2 text-sm"
            placeholder="Escribe el motivo de la cancelación"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || cancelMessage.trim().length < 3}
              onClick={() =>
                void patch({
                  status: "cancelled",
                  cancellationMessage: cancelMessage.trim(),
                }).then((ok) => {
                  if (ok) setCancelOpen(false);
                })
              }
              className="rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Confirmar cancelación
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setCancelOpen(false)}
              className="rounded-full border border-[var(--dove-grey)] px-4 py-2 text-xs font-semibold"
            >
              Cerrar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
