import { useEffect } from 'react';
import { X } from 'lucide-react';
import { formatEcon, formatSr, playerInitials, roleLabel } from '../data/playerStats';

export default function PlayerModal({ player, match, onClose }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <span className="modal-avatar" aria-hidden="true">
            {playerInitials(player.name)}
          </span>
          <div className="modal-identity">
            <h3 className="modal-name" id="player-modal-title">
              {player.name}
            </h3>
            <p className="modal-meta">
              <span className="team-badge">{player.team}</span>
              <span className="modal-role">{roleLabel(player.role)}</span>
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close player details" autoFocus>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p className="modal-match">
          {match.teamA.code} vs {match.teamB.code} · {match.format} · {match.matchNumber} ·{' '}
          {match.venue} · {match.date}
        </p>

        <section className="modal-section">
          <h4>Batting</h4>
          <dl className="modal-stats">
            <div className="modal-stat">
              <dt>Runs</dt>
              <dd>{player.runs}</dd>
            </div>
            <div className="modal-stat">
              <dt>Balls faced</dt>
              <dd>{player.balls}</dd>
            </div>
            <div className="modal-stat">
              <dt>Strike rate</dt>
              <dd>{formatSr(player.sr)}</dd>
            </div>
          </dl>
        </section>

        <section className="modal-section">
          <h4>Bowling</h4>
          {player.econ == null ? (
            <p className="modal-missing">
              Did not bowl in this match — bowling figures are unavailable.
            </p>
          ) : (
            <dl className="modal-stats">
              <div className="modal-stat">
                <dt>Wickets</dt>
                <dd>{player.wickets}</dd>
              </div>
              <div className="modal-stat">
                <dt>Economy</dt>
                <dd>{formatEcon(player.econ)}</dd>
              </div>
            </dl>
          )}
        </section>

        <p className="modal-note">
          Sample data — these figures are fictional demo statistics for this fixture, not live
          cricket data.
        </p>
      </div>
    </div>
  );
}
