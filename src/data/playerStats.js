// Shared helpers for the sample player dataset in matchData.js. A null `econ` means the
// player did not bowl in that fixture, so bowling figures are unavailable rather than zero.

export const roleLabel = (role) => (role === 'WK-Batter' ? 'Wicketkeeper' : role);

export const formatSr = (value) =>
  value == null || Number.isNaN(Number(value)) ? '—' : Number(value).toFixed(1);

export const formatEcon = (value) =>
  value == null || Number.isNaN(Number(value)) ? '—' : Number(value).toFixed(2);

export const didBowl = (player) => player.econ != null;

export const playerInitials = (name) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
