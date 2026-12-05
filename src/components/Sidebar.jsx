import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  FileText,
  HelpCircle,
  LayoutGrid,
  Scale,
  Settings,
  Upload,
  User,
  X,
} from 'lucide-react';
import Brand from './Brand';

const overviewLinks = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'matches', label: 'Matches', icon: CalendarDays },
  { id: 'upload', label: 'Upload Match', icon: Upload },
  { id: 'analysis', label: 'Analysis', icon: BarChart3 },
  { id: 'players', label: 'Players', icon: User },
  { id: 'compare', label: 'Compare', icon: Scale },
  { id: 'reports', label: 'Reports', icon: FileText },
];

const accountLinks = [
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'help', label: 'Help & Support', icon: HelpCircle },
];

function NavItem({ item, active, onNavigate }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      className={`nav-item${active ? ' active' : ''}`}
      onClick={() => onNavigate(item.id)}
      aria-current={active ? 'page' : undefined}
    >
      <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
      <span>{item.label}</span>
    </button>
  );
}

export default function Sidebar({ active, onNavigate, open, onClose }) {
  return (
    <>
      {open && <div className="scrim" onClick={onClose} aria-hidden="true" />}
      <aside className={`sidebar${open ? ' open' : ''}`} aria-label="Sidebar">
        <div className="brand-row">
          <Brand />
          <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <nav className="nav">
          <p className="nav-section">Overview</p>
          {overviewLinks.map((item) => (
            <NavItem key={item.id} item={item} active={active === item.id} onNavigate={onNavigate} />
          ))}

          <p className="nav-section nav-section--account">Account</p>
          {accountLinks.map((item) => (
            <NavItem key={item.id} item={item} active={active === item.id} onNavigate={onNavigate} />
          ))}
        </nav>

        <div className="sidebar-user">
          <span className="avatar-sm" aria-hidden="true">P</span>
          <div className="user-meta">
            <span className="user-name">Pooja</span>
            <span className="user-email">pooja@example.com</span>
          </div>
          <ChevronDown size={16} className="user-chevron" aria-hidden="true" />
        </div>
      </aside>
    </>
  );
}
