import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Menu,
  RotateCcw,
  Save,
  Search,
  SearchX,
  User,
  Users,
  X,
} from 'lucide-react';
import { matches } from '../data/matchData';
import { flatSearchResults, searchCriciq } from '../data/search';
import {
  DATE_PRESETS,
  dateFilterLabel,
  formatLongDate,
  sampleDateBounds,
  toInputDate,
} from '../lib/dateRange';

const GROUP_ICONS = {
  matches: CalendarDays,
  players: User,
  teams: Users,
};

const GROUP_LABELS = {
  matches: 'Matches',
  players: 'Players',
  teams: 'Teams',
};

const NOTIF_ICONS = {
  report: FileText,
  pdf: Download,
  csv: FileSpreadsheet,
  save: Save,
  info: Bell,
};

const relativeTime = (iso, now) => {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'Just now';

  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 45) return 'Just now';
  if (seconds < 90) return '1 min ago';

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;

  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;

  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return `${
    sameYear
      ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } · ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};

const absoluteTime = (iso) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })} at ${date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};

export default function Topbar({
  title,
  onOpenMenu,
  onNavigate,
  onOpenPlayer,
  onTeamSelect,
  dateFilter,
  onDateFilterChange,
  notifications,
  unreadCount,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onClearNotifications,
}) {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dateOpen, setDateOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [dateDraft, setDateDraft] = useState({ from: '', to: '' });
  const [dateError, setDateError] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const dateRef = useRef(null);
  const notifRef = useRef(null);

  const results = useMemo(() => searchCriciq(query), [query]);
  const flat = useMemo(() => flatSearchResults(results), [results]);
  const sampleBounds = useMemo(() => sampleDateBounds(matches), []);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) setSearchOpen(false);
      if (dateRef.current && !dateRef.current.contains(event.target)) setDateOpen(false);
      if (notifRef.current && !notifRef.current.contains(event.target)) setNotifOpen(false);
    };

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setSearchOpen(false);
      setDateOpen(false);
      setNotifOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!notifOpen) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, [notifOpen]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [query]);

  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(`search-result-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const closeSearch = () => {
    setSearchOpen(false);
    setActiveIndex(-1);
  };

  const clearSearch = () => {
    setQuery('');
    setActiveIndex(-1);
    setSearchOpen(false);
    searchInputRef.current?.focus();
  };

  const selectResult = (item) => {
    if (!item) return;
    closeSearch();
    setQuery('');

    if (item.kind === 'match') {
      onNavigate('analysis', item.matchId);
    } else if (item.kind === 'player') {
      onOpenPlayer({ matchId: item.matchId, playerName: item.playerName });
    } else if (item.kind === 'team') {
      onTeamSelect(item.teamCode);
    }
  };

  const onSearchKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!searchOpen) setSearchOpen(true);
      setActiveIndex((index) => (flat.length === 0 ? -1 : (index + 1) % flat.length));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!searchOpen) setSearchOpen(true);
      setActiveIndex((index) =>
        flat.length === 0 ? -1 : index <= 0 ? flat.length - 1 : index - 1,
      );
      return;
    }

    if (event.key === 'Enter') {
      if (!searchOpen && query.trim()) {
        event.preventDefault();
        if (flat.length > 0) selectResult(flat[0]);
        return;
      }
      if (searchOpen && flat.length > 0) {
        event.preventDefault();
        selectResult(flat[activeIndex >= 0 ? activeIndex : 0]);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      closeSearch();
    }
  };

  const toggleDate = () => {
    setSearchOpen(false);
    setNotifOpen(false);
    setDateError('');
    setCustomOpen(dateFilter.preset === 'custom');
    setDateDraft({
      from: dateFilter.from || toInputDate(sampleBounds.first),
      to: dateFilter.to || toInputDate(sampleBounds.last),
    });
    setDateOpen((open) => !open);
  };

  const applyPreset = (preset) => {
    setDateError('');
    if (preset === 'custom') {
      setCustomOpen(true);
      return;
    }
    setCustomOpen(false);
    onDateFilterChange({ ...dateFilter, preset });
    setDateOpen(false);
  };

  const applyCustomRange = () => {
    if (!dateDraft.from && !dateDraft.to) {
      setDateError('Choose a start date, an end date, or both.');
      return;
    }
    if (dateDraft.from && dateDraft.to && dateDraft.from > dateDraft.to) {
      setDateError('The start date must be on or before the end date.');
      return;
    }
    setDateError('');
    onDateFilterChange({ preset: 'custom', from: dateDraft.from, to: dateDraft.to });
    setCustomOpen(false);
    setDateOpen(false);
  };

  const resetDate = () => {
    setCustomOpen(false);
    setDateDraft({
      from: toInputDate(sampleBounds.first),
      to: toInputDate(sampleBounds.last),
    });
    setDateError('');
    onDateFilterChange({ preset: 'all', from: '', to: '' });
    setDateOpen(false);
  };

  const toggleNotifications = () => {
    setSearchOpen(false);
    setDateOpen(false);
    setNotifOpen((open) => !open);
  };

  const dateLabel = dateFilterLabel(dateFilter);
  const dateLabelCompact = dateFilterLabel(dateFilter, true);
  const hasActiveDate = (dateFilter?.preset ?? 'all') !== 'all';

  return (
    <header className="topbar">
      <button type="button" className="icon-btn menu-btn" onClick={onOpenMenu} aria-label="Open navigation">
        <Menu size={20} />
      </button>

      <h1 className="page-title">{title}</h1>

      <div className="date-wrap" ref={dateRef}>
        <button
          type="button"
          className={`date-pill${hasActiveDate ? ' date-pill--active' : ''}`}
          onClick={toggleDate}
          aria-haspopup="dialog"
          aria-expanded={dateOpen}
          aria-label={`Date filter: ${dateLabel}`}
          title={`Date filter: ${dateLabel}`}
        >
          <CalendarDays size={17} strokeWidth={1.9} aria-hidden="true" />
          <span className="date-pill-label">{dateLabel}</span>
          <span className="date-pill-short">{dateLabelCompact}</span>
          <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
        </button>

        {dateOpen && (
          <div className="topbar-popover date-panel" role="dialog" aria-label="Filter matches by date">
            <div className="date-panel-head">
              <span className="date-panel-icon">
                <CalendarDays size={15} aria-hidden="true" />
              </span>
              <div>
                <strong>Filter by date</strong>
                <span>Applies to the Matches page</span>
              </div>
            </div>

            <div className="date-options" role="group" aria-label="Date presets">
              {DATE_PRESETS.map((preset) => {
                const active = customOpen
                  ? preset.id === 'custom'
                  : (dateFilter?.preset ?? 'all') === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`date-option${active ? ' active' : ''}`}
                    onClick={() => applyPreset(preset.id)}
                    aria-pressed={active}
                  >
                    <span>{preset.label}</span>
                    {active && <Check className="date-check" size={14} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            {(customOpen || dateError) && (
              <div className="date-custom">
                <div className="date-custom-fields">
                  <label className="date-field">
                    <span>From</span>
                    <input
                      type="date"
                      value={dateDraft.from}
                      onChange={(event) => {
                        setDateDraft((draft) => ({ ...draft, from: event.target.value }));
                        setDateError('');
                      }}
                    />
                  </label>
                  <label className="date-field">
                    <span>To</span>
                    <input
                      type="date"
                      value={dateDraft.to}
                      onChange={(event) => {
                        setDateDraft((draft) => ({ ...draft, to: event.target.value }));
                        setDateError('');
                      }}
                    />
                  </label>
                </div>
                {dateError && (
                  <p className="date-error" role="alert">
                    {dateError}
                  </p>
                )}
                <div className="date-custom-actions">
                  <button type="button" className="notif-text-btn" onClick={resetDate}>
                    Reset date filter
                  </button>
                  <button type="button" className="date-apply" onClick={applyCustomRange}>
                    Apply range
                  </button>
                </div>
              </div>
            )}

            {!customOpen && !dateError && (
              <button type="button" className="date-custom-trigger" onClick={() => applyPreset('custom')}>
                Choose a custom date range
              </button>
            )}

            <div className="date-panel-foot">
              <span>
                Sample fixtures:{' '}
                {formatLongDate(sampleBounds.first)} – {formatLongDate(sampleBounds.last)}
              </span>
              {hasActiveDate && (
                <button type="button" className="notif-text-btn" onClick={resetDate}>
                  <RotateCcw size={11} aria-hidden="true" />
                  Reset
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="topbar-search" ref={searchRef}>
        <label className="search">
          <Search size={18} strokeWidth={2} aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            placeholder="Search match, player, team..."
            aria-label="Search matches, players and teams"
            role="combobox"
            aria-expanded={searchOpen && Boolean(query.trim())}
            aria-controls="global-search-results"
            aria-autocomplete="list"
            aria-activedescendant={
              searchOpen && activeIndex >= 0 ? `search-result-${activeIndex}` : undefined
            }
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => {
              if (query.trim()) setSearchOpen(true);
            }}
            onKeyDown={onSearchKeyDown}
          />
          {query && (
            <button type="button" className="search-clear" onClick={clearSearch} aria-label="Clear search">
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </label>

        {searchOpen && query.trim() && (
          <div className="topbar-popover search-results" id="global-search-results" role="listbox">
            {results.total === 0 ? (
              <div className="sr-empty">
                <SearchX size={22} aria-hidden="true" />
                <p>No results for “{query.trim()}”</p>
                <span>
                  Try a team code like IND, a player like Kohli, or a venue like Wankhede. Search
                  covers the bundled sample data only.
                </span>
              </div>
            ) : (
              ['matches', 'players', 'teams'].map((group) => {
                const items = results[group];
                if (items.length === 0) return null;
                const Icon = GROUP_ICONS[group];

                return (
                  <div className="sr-group" key={group} role="group" aria-label={GROUP_LABELS[group]}>
                    <p className="sr-group-label">
                      <Icon size={12} aria-hidden="true" />
                      {GROUP_LABELS[group]}
                      <span>{items.length}</span>
                    </p>

                    {items.map((item) => {
                      const index = flat.findIndex((entry) => entry.key === item.key);
                      return (
                        <button
                          key={item.key}
                          id={`search-result-${index}`}
                          type="button"
                          role="option"
                          aria-selected={index === activeIndex}
                          className={`sr-item${index === activeIndex ? ' active' : ''}`}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => selectResult(item)}
                        >
                          <span className="sr-icon">
                            {group === 'teams' ? (
                              <span className="sr-team-code">{item.teamCode}</span>
                            ) : (
                              <Icon size={15} aria-hidden="true" />
                            )}
                          </span>
                          <span className="sr-body">
                            <span className="sr-title">{item.label}</span>
                            <span className="sr-meta">{item.meta}</span>
                          </span>
                          <span className="sr-action">
                            {group === 'matches' ? 'Analysis' : group === 'players' ? 'Open' : 'Matches'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}

            <p className="sr-foot">
              Sample data · {results.total} result{results.total === 1 ? '' : 's'} · ↑↓ to move, Enter
              to open, Esc to close
            </p>
          </div>
        )}
      </div>

      <div className="notif-wrap" ref={notifRef}>
        <button
          type="button"
          className={`icon-btn bell-btn${unreadCount > 0 ? ' has-unread' : ''}`}
          aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
          aria-haspopup="dialog"
          aria-expanded={notifOpen}
          onClick={toggleNotifications}
        >
          <Bell size={20} strokeWidth={1.9} />
          {unreadCount > 0 && (
            <span className="notif-count" aria-hidden="true">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {notifOpen && (
          <div className="topbar-popover notif-panel" role="dialog" aria-label="Notifications">
            <div className="notif-head">
              <h3>Notifications</h3>
              {unreadCount > 0 && (
                <span className="notif-unread-pill">{unreadCount} unread</span>
              )}
              <div className="notif-actions">
                <button
                  type="button"
                  className="notif-text-btn"
                  onClick={onMarkAllNotificationsRead}
                  disabled={unreadCount === 0}
                >
                  <CheckCheck size={12} aria-hidden="true" />
                  Mark all read
                </button>
                <button
                  type="button"
                  className="notif-text-btn notif-text-btn--muted"
                  onClick={onClearNotifications}
                  disabled={notifications.length === 0}
                >
                  Clear all
                </button>
              </div>
            </div>

            {notifications.length === 0 ? (
              <div className="notif-empty">
                <BellOff size={24} aria-hidden="true" />
                <p>No notifications yet</p>
                <span>
                  Generate a report, download a PDF, export a CSV or save a report and it will appear
                  here. Notifications stay in this browser.
                </span>
              </div>
            ) : (
              <ul className="notif-list">
                {notifications.map((item) => {
                  const Icon = NOTIF_ICONS[item.kind] ?? Bell;
                  return (
                    <li key={item.id} className={`notif-item${item.read ? '' : ' unread'}`}>
                      <span className="notif-kind">
                        <Icon size={15} aria-hidden="true" />
                      </span>
                      <div className="notif-body">
                        <div className="notif-title-row">
                          <span className="notif-title">{item.title}</span>
                          {!item.read && <span className="notif-unread-dot" aria-label="Unread" />}
                        </div>
                        <p className="notif-desc">{item.description}</p>
                        <time className="notif-time" dateTime={item.createdAt} title={absoluteTime(item.createdAt)}>
                          {relativeTime(item.createdAt, now)}
                        </time>
                      </div>
                      {!item.read && (
                        <button
                          type="button"
                          className="notif-read-btn"
                          onClick={() => onMarkNotificationRead(item.id)}
                          aria-label={`Mark “${item.title}” as read`}
                          title="Mark as read"
                        >
                          <Check size={13} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="notif-foot">
              Stored locally in this browser · sample app notifications, not live cricket alerts
            </p>
          </div>
        )}
      </div>
    </header>
  );
}
