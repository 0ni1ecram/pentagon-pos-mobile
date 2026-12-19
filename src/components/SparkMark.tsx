"use client";

export function SparkMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 2.2v4.6M12 17.2v4.6M3.5 7.1l4 2.3M16.5 14.6l4 2.3M20.5 7.1l-4 2.3M7.5 14.6l-4 2.3"
        stroke="#FFC220"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
