import { ArrowUpRight, CalendarDays, CalendarX, MapPin, RotateCcw, Trophy, X } from 'lucide-react';
import { matches } from '../data/matchData';
import { dateFilterLabel, filterMatchesByDate, sampleDateRangeLabel } from '../lib/dateRange';
import Card from '../components/Card';

export default function Matches({
  onNavigate,
  activeMatchId,
  dateFilter,
  teamFilter,
  onResetDate,
  onClearTeam,
}) {
  const dateMatches = filterMatchesByDate(matches, dateFilter);
  const visibleMatches = teamFilter
    ? dateMatches.filter(
        (item) => item.teamA.code === teamFilter || item.teamB.code === teamFilter,
      )
    : dateMatches;

  const team = teamFilter
    ? matches
        .flatMap((item) => [item.teamA, item.teamB])
        .find((item) => item.code === teamFilter)
    : null;

  const label = dateFilterLabel(dateFilter);
  const dateActive = (dateFilter?.preset ?? 'all') !== 'all';
  const hasFilters = dateActive || Boolean(teamFilter);
  const activeMatch = matches.find((item) => item.id === activeMatchId);
  const activeHidden =
    hasFilters &&
    visibleMatches.length > 0 &&
    activeMatch &&
    !visibleMatches.some((item) => item.id === activeMatch.id);

  const resetAll = () => {
    onResetDate();
    onClearTeam();
  };

  return (
    <div className="page-stack">
      <div className="matches-head">
        <div className="section-intro">
          <h2>Recent matches</h2>
          <p>
            Sample fixtures from the current international window. Every card opens its own
            analysis. Dates in this dataset: {sampleDateRangeLabel(matches)}.
          </p>
        </div>

        <div className="matches-filters">
          <span className="matches-chip">
            <CalendarDays size={13} aria-hidden="true" />
            {label}
          </span>

          {team && (
            <span className="matches-chip matches-chip--team">
              Team: {team.name} ({team.code})
              <button type="button" onClick={onClearTeam} aria-label={`Clear the ${team.name} team filter`}>
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          )}

          {hasFilters && (
            <button type="button" className="reset-btn" onClick={resetAll}>
              <RotateCcw size={13} aria-hidden="true" />
              Reset filters
            </button>
          )}
        </div>
      </div>

      <p className="matches-summary" aria-live="polite">
        Showing <strong>{visibleMatches.length}</strong> of {matches.length} sample matches
        {dateActive ? ` · ${label}` : ''}
        {team ? ` · ${team.name}` : ''}
      </p>

      {activeHidden && (
        <p className="matches-note">
          Your selected match ({activeMatch.teamA.code} vs {activeMatch.teamB.code}) is outside this
          filter. Analysis, Players, Compare and Reports still use it — date filters only change this
          match list.
        </p>
      )}

      {visibleMatches.length === 0 ? (
        <Card className="matches-empty">
          <CalendarX size={26} aria-hidden="true" />
          <h3>No sample matches in this range</h3>
          <p>
            {team
              ? `${team.name} has no fixtures for ${label}. The bundled dataset covers ${sampleDateRangeLabel(
                  matches,
                )}.`
              : `The bundled fixtures are dated ${sampleDateRangeLabel(
                  matches,
                )}, so there are no matches for ${label}. No matches were invented to fill this range.`}
          </p>
          <button type="button" className="reset-btn" onClick={resetAll}>
            <RotateCcw size={13} aria-hidden="true" />
            Reset date filter
          </button>
        </Card>
      ) : (
        <div className="matches-grid">
          {visibleMatches.map((item) => (
            <Card
              key={item.id}
              className={`match-card${item.featured ? ' featured' : ''}${
                item.id === activeMatchId ? ' is-active' : ''
              }`}
            >
              <div className="match-card-head">
                <span className="match-format">
                  {item.format} · {item.matchNumber}
                </span>
                <span className="result-chip">
                  <Trophy size={14} aria-hidden="true" />
                  {item.result}
                </span>
              </div>

              <div className="match-teams">
                <div className="match-team">
                  <span className="team-badge">{item.teamA.code}</span>
                  <strong>
                    {item.teamA.score} <span className="match-overs">({item.teamA.overs})</span>
                  </strong>
                </div>
                <span className="match-vs">vs</span>
                <div className="match-team">
                  <span className="team-badge">{item.teamB.code}</span>
                  <strong>
                    {item.teamB.score} <span className="match-overs">({item.teamB.overs})</span>
                  </strong>
                </div>
              </div>

              <div className="match-meta">
                <span>
                  <CalendarDays size={14} aria-hidden="true" />
                  {item.date}
                </span>
                <span>
                  <MapPin size={14} aria-hidden="true" />
                  {item.venue}
                </span>
              </div>

              <button
                type="button"
                className="ghost-btn"
                onClick={() => onNavigate('analysis', item.id)}
              >
                View analysis
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </Card>
          ))}
        </div>
      )}

      <p className="sample-note">
        Sample data — these four fixtures, their scores and their dates are fictional demo content,
        not live cricket data.
      </p>
    </div>
  );
}
