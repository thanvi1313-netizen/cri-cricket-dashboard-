// Rule-based demonstration helper: every answer is derived from the bundled sample dataset
// for the selected match. There is no AI model, backend or cricket API behind it.

import { formatEcon, formatSr } from './playerStats';

const containsAny = (text, phrases) => phrases.some((phrase) => text.includes(phrase));

export function answerQuestion(match, rawQuestion) {
  const question = String(rawQuestion ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim();

  if (!question) return null;

  const { teamA, teamB } = match;
  const winner = match.winner === teamA.code ? teamA : match.winner === teamB.code ? teamB : null;
  const lastPoint = match.winProbability[match.winProbability.length - 1];
  const topScorer = match.summary.find((row) => row.id === 'top-scorer');
  const bestBowler = match.summary.find((row) => row.id === 'best-bowler');
  const turning = match.turningPoint;
  const battingTeam = match.playerStats.find((player) => player.runs >= 40);

  const askedPlayer = match.playerStats.find((player) => {
    const name = player.name.toLowerCase();
    const surname = name.split(' ').filter(Boolean).pop();
    return question.includes(name) || (surname.length > 3 && question.includes(surname));
  });

  if (askedPlayer) {
    const line = `${askedPlayer.name} (${askedPlayer.team}, ${askedPlayer.role})`;
    if (askedPlayer.econ != null && askedPlayer.wickets > 0) {
      return `${line} took ${askedPlayer.wickets} wicket${askedPlayer.wickets > 1 ? 's' : ''} at an economy of ${formatEcon(askedPlayer.econ)}, with ${askedPlayer.runs} run${askedPlayer.runs === 1 ? '' : 's'} off ${askedPlayer.balls} ball${askedPlayer.balls === 1 ? '' : 's'} with the bat.`;
    }
    return `${line} scored ${askedPlayer.runs} off ${askedPlayer.balls} balls at a strike rate of ${formatSr(askedPlayer.sr)} in this match.`;
  }

  if (containsAny(question, ['won', 'winner', 'result', 'who came out', 'final score'])) {
    return `${match.result}. ${teamA.code} made ${teamA.score} in ${teamA.overs} overs and ${teamB.code} made ${teamB.score} in ${teamB.overs} overs.`;
  }

  if (containsAny(question, ['close', 'margin', 'tight', 'comfortable'])) {
    const margin = match.result.split('by ')[1] ?? '';
    return `It was decided by ${margin}. The win-probability line swung from ${lastPoint.a}% ${teamA.code} — ${lastPoint.b}% ${teamB.code} at the finish, with the decisive move around over ${turning.over}.`;
  }

  if (containsAny(question, ['top scorer', 'top run', 'most run', 'highest score', 'best batter', 'best batsman', 'leading run'])) {
    return `${topScorer.name} top-scored with ${topScorer.detail}. ${battingTeam ? `Their ${battingTeam.runs} off ${battingTeam.balls} balls set up the innings.` : ''}`.trim();
  }

  if (containsAny(question, ['bowler', 'bowling', 'wicket', 'best with the ball', 'economy'])) {
    const bestFigures = match.playerStats.find((player) => player.name === bestBowler.name);
    return `${bestBowler.name} was the best bowler with ${bestBowler.detail}.${bestFigures?.econ != null ? ` Their economy was ${formatEcon(bestFigures.econ)}.` : ''}`;
  }

  if (containsAny(question, ['turning point', 'momentum', 'swing', 'shift', 'key moment', 'turned'])) {
    return `The turning point was ${turning.score} at ${turning.overs} overs, where the model gave the batting side a ${turning.probability}% win probability.`;
  }

  if (containsAny(question, ['probability', 'chance', 'favourite', 'favorite', 'model', 'who was ahead'])) {
    return `The chart starts at ${match.winProbability[0].a}% ${teamA.code} and ends at ${lastPoint.a}% ${teamA.code} — ${lastPoint.b}% ${teamB.code}. The model weighed score, wickets in hand and required rate at each over marker.`;
  }

  if (containsAny(question, ['why', 'analysis', 'insight', 'how did', 'explain', 'reason'])) {
    return match.aiAnalysis.details.join(' ');
  }

  if (containsAny(question, ['venue', 'where', 'ground', 'stadium', 'city', 'played'])) {
    return `The match was played at ${match.venue} on ${match.date} (${match.format}, ${match.matchNumber}).`;
  }

  if (containsAny(question, ['when', 'date', 'day', 'time'])) {
    return `This fixture is dated ${match.date} and was played at ${match.venue}.`;
  }

  if (containsAny(question, ['compare', 'comparison', 'runs', 'run rate', 'extras', 'four', 'six'])) {
    const rows = match.comparisonMetrics
      .slice(0, 4)
      .map((row) => `${row.label}: ${teamA.code} ${row.a}, ${teamB.code} ${row.b}`)
      .join('; ');
    return `${rows}. Full totals: ${teamA.code} ${teamA.score} (${teamA.overs} ov), ${teamB.code} ${teamB.score} (${teamB.overs} ov).`;
  }

  if (question.includes(teamA.name.toLowerCase()) || question.includes(teamA.code.toLowerCase())) {
    return `${teamA.name} (${teamA.code}) made ${teamA.score} in ${teamA.overs} overs at ${match.venue}, with ${topScorer.name} their standout batter on ${topScorer.detail}.`;
  }

  if (question.includes(teamB.name.toLowerCase()) || question.includes(teamB.code.toLowerCase())) {
    return `${teamB.name} (${teamB.code}) made ${teamB.score} in ${teamB.overs} overs at ${match.venue}. ${match.result}.`;
  }

  return `I can answer from this fixture’s sample data: the result, top scorer, best bowler, turning point, win-probability path, venue and player lines. Try “Why did ${winner ? winner.name : teamA.name} win?” or ask about ${topScorer.name}.`;
}
