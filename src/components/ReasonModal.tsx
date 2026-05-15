import { useState, useEffect } from "react";

type Props = {
  open: boolean;
  title?: string;
  message?: string;
  placeholder?: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
};

export function ReasonModal({
  open,
  title = "Reason required",
  message = "Tell the user why this is being removed. They'll see this in their notifications.",
  placeholder = "e.g. Off-topic, hateful language, spam…",
  confirmLabel = "Remove",
  busy = false,
  onCancel,
  onConfirm,
}: Props) {
  const [reason, setReason] = useState("");
  useEffect(() => { if (open) setReason(""); }, [open]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="card-soft w-full max-w-md relative"
        onClick={(e) => e.stopPropagation()}
        style={{ background: "color-mix(in oklab, var(--card) 92%, var(--pink) 8%)" }}
      >
        <h3 className="font-display text-2xl">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={placeholder}
          rows={4}
          maxLength={400}
          className="w-full mt-4 bg-input border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary resize-y"
          autoFocus
        />
        <div className="mt-4 flex flex-col items-center gap-3">
          <button
            onClick={() => reason.trim() && onConfirm(reason.trim())}
            disabled={busy || !reason.trim()}
            className="px-6 py-2 rounded-full font-semibold text-white disabled:opacity-40"
            style={{ background: "color-mix(in oklab, var(--destructive) 75%, transparent)" }}
          >
            {busy ? "…" : confirmLabel}
          </button>
          <button
            onClick={onCancel}
            className="text-sm text-muted-foreground hover:text-foreground transition"
          >
            Nevermind
          </button>
        </div>
      </div>
    </div>
  );
}
