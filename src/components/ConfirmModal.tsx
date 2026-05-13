type Props = {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  message?: string;
  busy?: boolean;
};

export function ConfirmModal({
  open,
  onCancel,
  onConfirm,
  message = "Are you sure you want to delete this item?",
  busy = false,
}: Props) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="card-soft w-full max-w-sm text-center relative"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "color-mix(in oklab, var(--card) 90%, var(--pink) 10%)",
        }}
      >
        <div className="font-display text-3xl text-[var(--pink)]">✦</div>
        <p className="mt-2 text-foreground/90">{message}</p>
        <div className="mt-6 flex flex-col items-center gap-3">
          <button
            onClick={onConfirm}
            disabled={busy}
            className="px-6 py-2 rounded-full font-semibold text-destructive-foreground disabled:opacity-50"
            style={{
              background: "var(--destructive)",
              boxShadow: "0 8px 20px -8px var(--destructive)",
            }}
          >
            {busy ? "Deleting…" : "Delete"}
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
