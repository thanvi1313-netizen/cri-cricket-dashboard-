import { useState } from 'react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Dashboard from './pages/Dashboard';
import Matches from './pages/Matches';
import Analysis from './pages/Analysis';
import Players from './pages/Players';
import Compare from './pages/Compare';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Help from './pages/Help';

const pages = {
  dashboard: { title: 'Dashboard', Component: Dashboard },
  matches: { title: 'Matches', Component: Matches },
  analysis: { title: 'Analysis', Component: Analysis },
  players: { title: 'Players', Component: Players },
  compare: { title: 'Compare', Component: Compare },
  reports: { title: 'Reports', Component: Reports },
  settings: { title: 'Settings', Component: Settings },
  help: { title: 'Help & Support', Component: Help },
};

export default function App() {
  const [active, setActive] = useState('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);

  const current = pages[active] ?? pages.dashboard;
  const Page = current.Component;

  const navigate = (id) => {
    setActive(pages[id] ? id : 'dashboard');
    setMenuOpen(false);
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
        <Topbar title={current.title} onOpenMenu={() => setMenuOpen(true)} />
        <main className="page">
          <Page onNavigate={navigate} />
        </main>
      </div>
    </div>
  );
}
