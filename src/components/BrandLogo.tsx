import { Link } from 'react-router-dom';

export function BrandLogo({ className = '' }: { className?: string }) {
  return (
    <Link
      to="/"
      className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] rounded-md ${className}`}
      aria-label="CampusKart home"
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="8" fill="#14532D" />
        <path
          d="M7.5 9.5H20.5L19 16.5C18.8 17.4 18 18 17.1 18H10.9C10 18 9.2 17.4 9 16.5L7.5 9.5Z"
          stroke="#ECFDF5"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M11 9.5V8.5C11 6.8 12.3 5.5 14 5.5C15.7 5.5 17 6.8 17 8.5V9.5"
          stroke="#A7F3D0"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="11.5" cy="21" r="1.4" fill="#A7F3D0" />
        <circle cx="16.5" cy="21" r="1.4" fill="#A7F3D0" />
      </svg>
      <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
        Campus<span className="text-[#14532D]">Kart</span>
      </span>
    </Link>
  );
}
