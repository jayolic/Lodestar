export function LodestarMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#08141b" />
      <circle cx="32" cy="32" r="24" fill="none" stroke="#8fd4e6" strokeOpacity="0.45" strokeWidth="1.5" />
      <path
        d="M32 8.5 36.4 25.2 54 28.2 36.4 31.4 32 55.5 27.6 31.4 10 28.2 27.6 25.2Z"
        fill="#8fd4e6"
      />
      <circle cx="32" cy="28.4" r="3.2" fill="#f4fbff" />
    </svg>
  );
}
