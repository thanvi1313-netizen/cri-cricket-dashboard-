import { Bell, CalendarDays, ChevronDown, Menu, Search } from 'lucide-react';

function todayLabel() {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());
}

export default function Topbar({ title, onOpenMenu }) {
  return (
    <header className="topbar">
      <button type="button" className="icon-btn menu-btn" onClick={onOpenMenu} aria-label="Open navigation">
        <Menu size={20} />
      </button>

      <h1 className="page-title">{title}</h1>

      <button type="button" className="date-pill">
        <CalendarDays size={17} strokeWidth={1.9} aria-hidden="true" />
        <span>Today, {todayLabel()}</span>
        <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
      </button>

      <label className="search">
        <Search size={18} strokeWidth={2} aria-hidden="true" />
        <input type="search" placeholder="Search match, player, team..." aria-label="Search match, player, team" />
      </label>

      <button type="button" className="icon-btn bell-btn" aria-label="Notifications">
        <Bell size={20} strokeWidth={1.9} />
        <span className="notif-dot" aria-hidden="true" />
      </button>
    </header>
  );
}
