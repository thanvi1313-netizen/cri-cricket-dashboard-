import { useId } from 'react';

function RoundFlag({ size = 42, label, children }) {
  const rawId = useId();
  const id = `flag-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg className="flag" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={label}>
      <defs>
        <clipPath id={id}>
          <circle cx="20" cy="20" r="20" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>{children}</g>
    </svg>
  );
}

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

export function EnglandFlag({ size = 42 }) {
  return (
    <RoundFlag size={size} label="England flag">
      <rect width="40" height="40" fill="#ffffff" />
      <rect x="16" width="8" height="40" fill="#CE1124" />
      <rect y="16" width="40" height="8" fill="#CE1124" />
    </RoundFlag>
  );
}

export function SouthAfricaFlag({ size = 42 }) {
  return (
    <RoundFlag size={size} label="South Africa flag">
      <rect width="40" height="40" fill="#007A4D" />
      <rect width="40" height="13" fill="#DE3831" />
      <rect y="13" width="40" height="2" fill="#ffffff" />
      <rect y="25" width="40" height="2" fill="#ffffff" />
      <rect y="27" width="40" height="13" fill="#002395" />
      <path d="M0 0 L18 20 L0 40 Z" fill="#000000" />
    </RoundFlag>
  );
}

export function NewZealandFlag({ size = 42 }) {
  return (
    <RoundFlag size={size} label="New Zealand flag">
      <rect width="40" height="40" fill="#012169" />
      <g>
        <path d="M0 0 L20 20 M20 0 L0 20" stroke="#ffffff" strokeWidth="3.2" />
        <path d="M10 0 V20 M0 10 H20" stroke="#ffffff" strokeWidth="5" />
        <path d="M10 0 V20 M0 10 H20" stroke="#C8102E" strokeWidth="2.6" />
      </g>
      <g fill="#C8102E">
        <circle cx="29" cy="9" r="1.7" />
        <circle cx="34" cy="17" r="1.7" />
        <circle cx="26" cy="20" r="1.5" />
        <circle cx="32" cy="26" r="1.8" />
        <circle cx="23" cy="29" r="1.4" />
      </g>
    </RoundFlag>
  );
}

export function PakistanFlag({ size = 42 }) {
  return (
    <RoundFlag size={size} label="Pakistan flag">
      <rect width="40" height="40" fill="#01411C" />
      <rect width="9" height="40" fill="#ffffff" />
      <circle cx="24" cy="21" r="8.6" fill="none" stroke="#ffffff" strokeWidth="2.4" />
      <circle cx="28" cy="17" r="7" fill="#01411C" />
      <circle cx="30" cy="11" r="1.7" fill="#ffffff" />
    </RoundFlag>
  );
}

export function WestIndiesFlag({ size = 42 }) {
  return (
    <RoundFlag size={size} label="West Indies flag">
      <rect width="40" height="40" fill="#7B0041" />
      <circle cx="20" cy="14" r="4.6" fill="#FCD116" />
      <path
        d="M20 19 V32 M13 23 L20 32 L27 23"
        stroke="#FCD116"
        strokeWidth="2.4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </RoundFlag>
  );
}

export function SriLankaFlag({ size = 42 }) {
  return (
    <RoundFlag size={size} label="Sri Lanka flag">
      <rect width="40" height="40" fill="#FFB700" />
      <rect x="2" y="2" width="36" height="36" fill="#8D153A" />
      <rect width="8" height="40" fill="#00534E" />
      <rect x="8" width="8" height="40" fill="#EB7400" />
      <circle cx="28" cy="20" r="6.5" fill="#FFB700" />
    </RoundFlag>
  );
}

const flags = {
  india: IndiaFlag,
  australia: AustraliaFlag,
  england: EnglandFlag,
  southafrica: SouthAfricaFlag,
  newzealand: NewZealandFlag,
  pakistan: PakistanFlag,
  westindies: WestIndiesFlag,
  srilanka: SriLankaFlag,
};

export function TeamFlag({ flag, size = 42 }) {
  const Flag = flags[flag] ?? IndiaFlag;
  return <Flag size={size} />;
}
