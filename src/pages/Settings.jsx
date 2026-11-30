import { useState } from 'react';
import { Bell, Mail, RefreshCw, Settings as SettingsIcon } from 'lucide-react';
import Card, { CardHeader } from '../components/Card';

const preferenceItems = [
  {
    id: 'matchAlerts',
    label: 'Match notifications',
    description: 'Wickets, milestones and final results as they happen.',
    icon: Bell,
  },
  {
    id: 'emailReports',
    label: 'Email match reports',
    description: 'Send a match report to your inbox after every game.',
    icon: Mail,
  },
  {
    id: 'weeklyDigest',
    label: 'Weekly digest',
    description: 'A Monday summary of performances and key moments.',
    icon: SettingsIcon,
  },
  {
    id: 'autoRefresh',
    label: 'Auto-refresh dashboard',
    description: 'Keep scores and win probability up to date automatically.',
    icon: RefreshCw,
  },
];

export default function Settings() {
  const [preferences, setPreferences] = useState({
    matchAlerts: true,
    emailReports: true,
    weeklyDigest: false,
    autoRefresh: true,
  });

  const toggle = (id) => {
    setPreferences((current) => ({ ...current, [id]: !current[id] }));
  };

  return (
    <div className="settings-grid">
      <Card className="profile-card">
        <span className="profile-avatar" aria-hidden="true">P</span>
        <div>
          <h3>Pooja Sharma</h3>
          <p>pooja@example.com</p>
        </div>
        <span className="plan-chip">Free plan</span>
        <p className="profile-note">
          Analyst workspace for international and domestic cricket. Sample profile data.
        </p>
      </Card>

      <Card>
        <CardHeader icon={Bell} title="Preferences" />
        <ul className="settings-list">
          {preferenceItems.map((item) => (
            <li key={item.id}>
              <div className="setting-text">
                <strong>{item.label}</strong>
                <span>{item.description}</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences[item.id]}
                aria-label={item.label}
                className={`switch${preferences[item.id] ? ' on' : ''}`}
                onClick={() => toggle(item.id)}
              >
                <span className="sr-only">
                  {preferences[item.id] ? 'Enabled' : 'Disabled'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
