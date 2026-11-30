import { useId } from 'react';

export function IndiaFlag({ size = 42 }) {
  const rawId = useId();
  const id = `india-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg className="flag" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="India flag">
      <defs>
        <clipPath id={id}>
          <circle cx="20" cy="20" r="20" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="40" height="13.34" fill="#FF9933" />
        <rect y="13.34" width="40" height="13.33" fill="#ffffff" />
        <rect y="26.67" width="40" height="13.33" fill="#138808" />
        <circle cx="20" cy="20" r="4.7" fill="none" stroke="#000080" strokeWidth="1" />
        {[0, 30, 60, 90, 120, 150].map((angle) => (
          <line
            key={angle}
            x1={20 + 4.7 * Math.cos((angle * Math.PI) / 180)}
            y1={20 + 4.7 * Math.sin((angle * Math.PI) / 180)}
            x2={20 - 4.7 * Math.cos((angle * Math.PI) / 180)}
            y2={20 - 4.7 * Math.sin((angle * Math.PI) / 180)}
            stroke="#000080"
            strokeWidth="0.8"
          />
        ))}
      </g>
    </svg>
  );
}

export function AustraliaFlag({ size = 42 }) {
  const rawId = useId();
  const id = `aus-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg className="flag" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="Australia flag">
      <defs>
        <clipPath id={id}>
          <circle cx="20" cy="20" r="20" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="40" height="40" fill="#00247D" />
        <g>
          <path d="M0 0 L18 18 M18 0 L0 18" stroke="#ffffff" strokeWidth="3.6" />
          <path d="M9 0 V18 M0 9 H18" stroke="#ffffff" strokeWidth="5.4" />
          <path d="M9 0 V18 M0 9 H18" stroke="#CF142B" strokeWidth="2.8" />
        </g>
        <g fill="#ffffff">
          <circle cx="29" cy="8" r="1.4" />
          <circle cx="33" cy="16" r="1.5" />
          <circle cx="29" cy="24" r="1.4" />
          <circle cx="34" cy="30" r="1.6" />
          <circle cx="24" cy="32" r="1.2" />
        </g>
      </g>
    </svg>
  );
}

export function TeamFlag({ flag, size = 42 }) {
  return flag === 'australia' ? <AustraliaFlag size={size} /> : <IndiaFlag size={size} />;
}
