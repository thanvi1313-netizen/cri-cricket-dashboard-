import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import Card, { CardHeader } from './Card';

function TurningPointLabel({ viewBox, turningPoint }) {
  if (!viewBox) return null;
  const cx = viewBox.x + viewBox.width / 2;
  const cy = viewBox.y + viewBox.height / 2;

  return (
    <g>
      <line x1={cx} y1={cy - 22} x2={cx} y2={cy} stroke="#24354D" />
      <rect x={cx - 56} y={cy - 82} width="112" height="60" rx="9" fill="#14243C" stroke="#24354D" />
      <text x={cx} y={cy - 63} textAnchor="middle" fontSize="10.5" fill="#94A3B8">
        Turning Point
      </text>
      <text x={cx} y={cy - 47} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#F1F5F9">
        {turningPoint.score}
      </text>
      <text x={cx} y={cy - 33} textAnchor="middle" fontSize="10.5" fill="#94A3B8">
        {turningPoint.overs} ov · {turningPoint.probability}%
      </text>
    </g>
  );
}

export default function WinProbability({ match, className = '' }) {
  const { teamA, teamB, winProbability, turningPoint, totalOvers } = match;
  const finalPoint = winProbability[winProbability.length - 1];
  const ticks = totalOvers <= 20 ? [0, 5, 10, 15, 20] : [0, 10, 20, 30, 40, 50];
  const gradientId = `win-gradient-${match.id}`;
  const turningColor = turningPoint.team === 'A' ? '#00E5FF' : '#8FA3BF';

  return (
    <Card className={`card--probability ${className}`.trim()}>
      <CardHeader icon={BarChart3} title="Win Probability">
        <div className="legend">
          <span>
            <i className="legend-dot legend-dot--a" /> {teamA.code}
            <span className="legend-pct">{finalPoint.a}%</span>
          </span>
          <span>
            <i className="legend-dot legend-dot--b" /> {teamB.code}
            <span className="legend-pct">{finalPoint.b}%</span>
          </span>
        </div>
      </CardHeader>

      {/* Fixed-height wrapper so ResponsiveContainer always has a definite box to measure. */}
      <div className="chart-wrap">
        <ResponsiveContainer key={match.id} width="100%" height="100%">
          <ComposedChart
            data={winProbability}
            margin={{ top: 32, right: 12, left: -12, bottom: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00E5FF" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#00E5FF" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(148, 163, 184, 0.14)" vertical={false} />
            <XAxis
              dataKey="over"
              type="number"
              domain={[0, totalOvers]}
              ticks={ticks}
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tickMargin={8}
              tick={{ fill: '#94A3B8', fontSize: 10.5 }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              width={44}
              axisLine={false}
              tickLine={false}
              tickMargin={6}
              tick={{ fill: '#94A3B8', fontSize: 10.5 }}
              tickFormatter={(value) => `${value}%`}
            />
            <Tooltip
              cursor={{ stroke: 'rgba(0, 229, 255, 0.35)', strokeDasharray: '4 4' }}
              contentStyle={{
                borderRadius: 10,
                border: '1px solid #24354D',
                background: '#14243C',
                color: '#F1F5F9',
                boxShadow: '0 18px 40px rgba(2, 8, 20, 0.55)',
                fontSize: 12,
                padding: '8px 10px',
              }}
              labelFormatter={(value) => `Over ${value}`}
              formatter={(value, name) => [`${value}%`, name]}
            />
            <Area
              type="monotone"
              dataKey="a"
              name={teamA.code}
              stroke="#00E5FF"
              strokeWidth={2.5}
              fill={`url(#${gradientId})`}
              dot={false}
              activeDot={{ r: 4, fill: '#00E5FF', stroke: '#0B1224', strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="b"
              name={teamB.code}
              stroke="#8FA3BF"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4, fill: '#8FA3BF', stroke: '#0B1224', strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <ReferenceLine
              x={turningPoint.over}
              stroke="#64748B"
              strokeDasharray="4 4"
              strokeWidth={1.2}
            />
            <ReferenceDot
              x={turningPoint.over}
              y={turningPoint.probability}
              r={5}
              fill={turningColor}
              stroke="#0B1224"
              strokeWidth={2}
              label={<TurningPointLabel turningPoint={turningPoint} />}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-caption">Overs</div>
    </Card>
  );
}
