export function Doodles() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-60" aria-hidden="true">
      <defs>
        <pattern id="stars" x="0" y="0" width="120" height="120" patternUnits="userSpaceOnUse">
          <circle cx="10" cy="20" r="1" fill="currentColor" opacity="0.5" />
          <path d="M50 40 l3 3 m0 -3 l-3 3" stroke="currentColor" strokeWidth="1" opacity="0.4" />
          <circle cx="90" cy="80" r="1.5" fill="currentColor" opacity="0.6" />
          <path d="M30 90 q5 -5 10 0" stroke="currentColor" strokeWidth="1" fill="none" opacity="0.4" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#stars)" />
    </svg>
  );
}

export function Squiggle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 20" className={className} fill="none">
      <path d="M2 10 Q 25 -2, 50 10 T 100 10 T 150 10 T 200 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function HeartDoodle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-7-4.5-9.5-9C.8 8.5 3 4 7 4c2 0 3.5 1 5 3 1.5-2 3-3 5-3 4 0 6.2 4.5 4.5 8-2.5 4.5-9.5 9-9.5 9z" />
    </svg>
  );
}

export function Star({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 2l2 7 7 1-5 5 1 7-5-3-5 3 1-7-5-5 7-1z" />
    </svg>
  );
}
