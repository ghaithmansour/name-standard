/** Placeholder while a certificate record is looked up. Static, so it can ship in the prerendered shell. */
export function Checking() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center" role="status">
      <svg width="120" height="120" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="96" fill="none" stroke="rgb(206 216 211 / 0.35)" strokeWidth="1.5" strokeDasharray="5 4" />
        <circle cx="100" cy="100" r="68" fill="rgb(0 0 0 / 0.18)" />
      </svg>
      <span className="text-[15px] text-ink-2">Checking the certificate record…</span>
    </div>
  );
}
