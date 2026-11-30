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
import { turningPoint, winProbability } from '../data/matchData';
import Card, { CardHeader } from './Card';

function TurningPointLabel({ viewBox }) {
  if (!viewBox) return null;
  const cx = viewBox.x + viewBox.width / 2;
  const cy = viewBox.y + viewBox.height / 2;

  return (
    <g>
      <line x1={cx} y1={cy - 22} x2={cx} y2={cy} stroke="#e2e9e2" />
      <rect x={cx - 56} y={cy - 82} width="112" height="60" rx="9" fill="#ffffff" stroke="#e4ebe4" />
      <text x={cx} y={cy - 63} textAnchor="middle" fontSize="10.5" fill="#5f6a63">
        Turning Point
      </text>
      <text x={cx} y={cy - 47} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#1b2320">
        {turningPoint.score}
      </text>
      <text x={cx} y={cy - 33} textAnchor="middle" fontSize="10.5" fill="#5f6a63">
        ({turningPoint.overs} ov)
      </text>
    </g>
  );
}

export default function WinProbability({ className = '' }) {
  return (
    <Card className={`card--probability ${className}`.trim()}>
      <CardHeader icon={BarChart3} title="Win Probability">
        <div className="legend">
          <span>
            <i className="legend-dot ind" /> IND
          </span>
          <span>
            <i className="legend-dot aus" /> AUS
          </span>
        </div>
      </CardHeader>

      <div className="chart-wrap">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={winProbability} margin={{ top: 32, right: 12, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="winGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2fa84f" stopOpacity={0.24} />
                <stop offset="100%" stopColor="#2fa84f" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#eef2ee" vertical={false} />
            <XAxis
              dataKey="over"
              type="number"
              domain={[0, 50]}
              ticks={[0, 10, 20, 30, 40, 50]}
              axisLine={false}
              tickLine={false}
              tickMargin={8}
              tick={{ fill: '#4b554f', fontSize: 10.5 }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              width={44}
              axisLine={false}
              tickLine={false}
              tickMargin={6}
              tick={{ fill: '#4b554f', fontSize: 10.5 }}
              tickFormatter={(value) => `${value}%`}
            />
            <Tooltip
              cursor={{ stroke: '#cfe0cf', strokeDasharray: '4 4' }}
              contentStyle={{
                borderRadius: 10,
                border: '1px solid #e4ebe4',
                boxShadow: '0 8px 24px rgba(20, 40, 20, 0.08)',
                fontSize: 12,
                padding: '8px 10px',
              }}
              labelFormatter={(value) => `Over ${value}`}
              formatter={(value, name) => [`${value}%`, name === 'ind' ? 'IND' : 'AUS']}
            />
            <Area
              type="monotone"
              dataKey="ind"
              stroke="#1f8a3c"
              strokeWidth={2.5}
              fill="url(#winGradient)"
              dot={false}
              activeDot={{ r: 4, fill: '#1f8a3c', stroke: '#ffffff', strokeWidth: 2 }}
            />
            <Line
              type="monotone"
              dataKey="aus"
              stroke="#b8bfb9"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4, fill: '#8b948d', stroke: '#ffffff', strokeWidth: 2 }}
            />
            <ReferenceLine
              x={turningPoint.over}
              stroke="#7f8b82"
              strokeDasharray="4 4"
              strokeWidth={1.2}
            />
            <ReferenceDot
              x={turningPoint.over}
              y={turningPoint.probability}
              r={5}
              fill="#1f8a3c"
              stroke="#ffffff"
              strokeWidth={2}
              label={<TurningPointLabel />}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-caption">Overs</div>
    </Card>
  );
}
