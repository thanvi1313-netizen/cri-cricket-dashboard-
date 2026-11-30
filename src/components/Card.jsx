export default function Card({ className = '', children }) {
  return <section className={`card ${className}`.trim()}>{children}</section>;
}

export function CardHeader({ icon: Icon, title, badge = false, children }) {
  return (
    <div className="card-head">
      {Icon &&
        (badge ? (
          <span className="head-badge" aria-hidden="true">
            <Icon size={16} strokeWidth={2.4} />
          </span>
        ) : (
          <Icon className="head-icon" size={20} strokeWidth={2} aria-hidden="true" />
        ))}
      <h3>{title}</h3>
      {children && <div className="head-right">{children}</div>}
    </div>
  );
}
