import { useState } from 'react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Dashboard from './pages/Dashboard';
import Matches from './pages/Matches';
import UploadMatch from './pages/UploadMatch';
import Analysis from './pages/Analysis';
import Players from './pages/Players';
import Compare from './pages/Compare';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Help from './pages/Help';
import { getMatch, matches } from './data/matchData';
import { DEFAULT_DATE_FILTER } from './lib/dateRange';
import {
  addNotification,
  clearNotificationList,
  loadNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './lib/notifications';

const pages = {
  dashboard: { title: 'Dashboard', Component: Dashboard },
  matches: { title: 'Matches', Component: Matches },
  upload: { title: 'Upload Match', Component: UploadMatch },
  analysis: { title: 'Analysis', Component: Analysis },
  players: { title: 'Players', Component: Players },
  compare: { title: 'Compare', Component: Compare },
  reports: { title: 'Reports', Component: Reports },
  settings: { title: 'Settings', Component: Settings },
  help: { title: 'Help & Support', Component: Help },
};

export default function App() {
  const [active, setActive] = useState('dashboard');
  const [activeMatchId, setActiveMatchId] = useState(matches[0].id);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState(DEFAULT_DATE_FILTER);
  const [teamFilter, setTeamFilter] = useState(null);
  const [focusPlayer, setFocusPlayer] = useState(null);
  const [notifications, setNotifications] = useState(() => loadNotifications());

  const current = pages[active] ?? pages.dashboard;
  const Page = current.Component;
  const selectedMatch = getMatch(activeMatchId);
  const unreadCount = notifications.filter((item) => !item.read).length;

  const navigate = (id, matchId) => {
    if (matchId) setActiveMatchId(getMatch(matchId).id);
    setActive(pages[id] ? id : 'dashboard');
    setMenuOpen(false);
  };

  // A search hit on a player jumps to the Players page for that fixture and opens their modal.
  const openPlayer = ({ matchId, playerName }) => {
    setActiveMatchId(getMatch(matchId).id);
    setFocusPlayer({ matchId, playerName, token: Date.now() });
    setActive('players');
    setMenuOpen(false);
  };

  // A search hit on a team shows that team's fixtures on the Matches page.
  const openTeam = (teamCode) => {
    setTeamFilter(teamCode);
    setActive('matches');
    setMenuOpen(false);
  };

  const pushNotification = (payload) => {
    setNotifications((list) => addNotification(list, payload));
  };

  const handleMarkRead = (id) => {
    setNotifications((list) => markNotificationRead(list, id));
  };

  const handleMarkAllRead = () => {
    setNotifications((list) => markAllNotificationsRead(list));
  };

  const handleClearNotifications = () => {
    setNotifications(clearNotificationList());
  };

  return (
    <div className="app">
      <Sidebar
        active={active}
        onNavigate={navigate}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      <div className="main">
        <Topbar
          title={current.title}
          onOpenMenu={() => setMenuOpen(true)}
          onNavigate={navigate}
          onOpenPlayer={openPlayer}
          onTeamSelect={openTeam}
          dateFilter={dateFilter}
          onDateFilterChange={setDateFilter}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkNotificationRead={handleMarkRead}
          onMarkAllNotificationsRead={handleMarkAllRead}
          onClearNotifications={handleClearNotifications}
        />
        <main className="page">
          <Page
            onNavigate={navigate}
            match={selectedMatch}
            activeMatchId={selectedMatch.id}
            dateFilter={dateFilter}
            teamFilter={teamFilter}
            onResetDate={() => setDateFilter(DEFAULT_DATE_FILTER)}
            onClearTeam={() => setTeamFilter(null)}
            focusPlayer={focusPlayer}
            onFocusConsumed={() => setFocusPlayer(null)}
            onNotify={pushNotification}
          />
        </main>
      </div>
    </div>
  );
}
