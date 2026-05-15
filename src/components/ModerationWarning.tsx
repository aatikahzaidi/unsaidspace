type Props = {
  open: boolean;
  flagged: { reason: string; tag?: string } | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

// Soft warning for AI / keyword flagged content. Allows override.
export function ModerationWarning({ open, flagged, busy, onCancel, onConfirm }: Props) {
  if (!open || !flagged) return null;
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4 bg-black/70 backdrop-blur-sm" onClick={onCancel}>
      <div
        className="card-soft w-full max-w-md relative"
        onClick={(e) => e.stopPropagation()}
        style={{ background: "color-mix(in oklab, var(--card) 90%, var(--yellow) 10%)" }}
      >
        <h3 className="font-display text-2xl">Hold on a sec ✦</h3>
        <p className="mt-2 text-sm text-foreground/90">
          This {flagged.tag ?? "post"} looks like it might contain <strong>{flagged.reason}</strong>.
          Unsaid is meant to feel safe — could you reword it?
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          If you still want to share it, an admin will be notified to review.
        </p>
        <div className="mt-5 flex flex-col items-center gap-3">
          <button
            onClick={onCancel}
            className="px-6 py-2 rounded-full font-semibold bg-primary text-primary-foreground"
          >
            Let me edit it
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="text-sm text-muted-foreground hover:text-foreground transition disabled:opacity-50"
          >
            {busy ? "…" : "Post it anyway"}
          </button>
        </div>
      </div>
    </div>
  );
}
