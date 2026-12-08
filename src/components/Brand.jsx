export default function Brand() {
  return (
    <div className="brand">
      <svg className="brand-mark" width="38" height="36" viewBox="0 0 38 36" fill="none" aria-hidden="true">
        <g strokeLinecap="round" strokeWidth="5">
          <path d="M7 31 L14 8" stroke="#9BF4FF" />
          <path d="M17 31 L25 11" stroke="#00E5FF" />
          <path d="M27 31 L34 17" stroke="#4BE3FF" />
        </g>
      </svg>
      <div className="brand-text">
        <span className="brand-name">CricIQ</span>
        <span className="brand-sub">Cricket Analysis</span>
      </div>
    </div>
  );
}
