'use client';

import React from 'react';

interface ScoreData {
  [key: string]: number | string;
}

interface ScoreRadarChartProps {
  scores: {
    pro?: ScoreData;
    con?: ScoreData;
  };
  proName?: string;
  conName?: string;
}

const DEFAULT_METRICS = ['回應', '表達', '論據', '邏輯', '說服力'];

export default function ScoreRadarChart({
  scores,
  proName = '正方',
  conName = '反方',
}: ScoreRadarChartProps) {
  if (!scores) return null;

  const proScores = scores.pro || {};
  const conScores = scores.con || {};

  // Extract all metric keys (default to standard 5 if missing or match)
  const metricKeys = Array.from(
    new Set([
      ...DEFAULT_METRICS,
      ...Object.keys(proScores),
      ...Object.keys(conScores),
    ])
  );

  // If there are standard metrics available, keep order
  const metrics = DEFAULT_METRICS.every((m) => metricKeys.includes(m))
    ? DEFAULT_METRICS
    : metricKeys.slice(0, 8); // cap at 8 max if custom

  const N = metrics.length;
  if (N === 0) return null;

  // Numerical values
  const getProVal = (m: string) => Math.max(0, Number(proScores[m]) || 0);
  const getConVal = (m: string) => Math.max(0, Number(conScores[m]) || 0);

  const allVals = metrics.flatMap((m) => [getProVal(m), getConVal(m)]);
  const maxScore = Math.max(10, ...allVals);

  // Totals & Averages
  const proTotal = metrics.reduce((acc, m) => acc + getProVal(m), 0);
  const conTotal = metrics.reduce((acc, m) => acc + getConVal(m), 0);
  const proAvg = (proTotal / N).toFixed(1);
  const conAvg = (conTotal / N).toFixed(1);

  // SVG dimensions & radar math
  const cx = 180;
  const cy = 165;
  const R = 100;
  const rings = [2, 4, 6, 8, 10];

  // Helper to calculate coordinate for index & value
  const getPoint = (index: number, val: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / N;
    const r = (val / maxScore) * R;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    return { x, y, angle };
  };

  // Generate points string for polygons
  const proPolygonPoints = metrics
    .map((m, i) => {
      const { x, y } = getPoint(i, getProVal(m));
      return `${x},${y}`;
    })
    .join(' ');

  const conPolygonPoints = metrics
    .map((m, i) => {
      const { x, y } = getPoint(i, getConVal(m));
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="w-full bg-muted/40 rounded-3xl p-4 sm:p-6 border border-gray-200 dark:border-gray-800 backdrop-blur-sm">
      {/* Legend & Overall Summary Header */}
      <div className="flex flex-wrap items-center justify-center sm:justify-between gap-x-4 gap-y-2 mb-4 sm:mb-6 pb-4 border-b border-gray-200/60 dark:border-gray-800/60">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 max-w-full min-w-0">
          {/* Pro Legend */}
          <div className="flex items-center gap-2 min-w-0 max-w-full">
            <span className="w-3.5 h-3.5 rounded-full bg-primary shadow-xs inline-block shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-foreground flex items-center gap-1.5 min-w-0">
                <span className="truncate max-w-[140px] sm:max-w-none">{proName}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-mono shrink-0">
                  {proAvg} 分
                </span>
              </div>
            </div>
          </div>

          {/* Con Legend */}
          <div className="flex items-center gap-2 min-w-0 max-w-full">
            <span className="w-3.5 h-3.5 rounded-full bg-error shadow-xs inline-block shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-foreground flex items-center gap-1.5 min-w-0">
                <span className="truncate max-w-[140px] sm:max-w-none">{conName}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-error/10 text-error border border-error/20 font-mono shrink-0">
                  {conAvg} 分
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs font-medium text-muted-foreground">
          五維對比分析 (滿分 {maxScore} 分)
        </div>
      </div>

      {/* SVG Radar Chart */}
      <div className="relative w-full flex justify-center py-2">
        <svg
          viewBox="-35 0 430 330"
          className="w-full max-w-[400px] h-auto select-none"
        >
          <defs>
            {/* Gradients for fills */}
            <linearGradient id="proRadarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.15" />
            </linearGradient>
            <linearGradient id="conRadarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-error)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--color-error)" stopOpacity="0.15" />
            </linearGradient>
            <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.05" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Background Glow */}
          <circle cx={cx} cy={cy} r={R + 10} fill="url(#centerGlow)" />

          {/* Grid Rings */}
          {rings.map((ringVal) => {
            const rRing = (ringVal / maxScore) * R;
            const ringPoints = metrics
              .map((_, i) => {
                const { x, y } = getPoint(i, ringVal);
                return `${x},${y}`;
              })
              .join(' ');

            return (
              <polygon
                key={ringVal}
                points={ringPoints}
                fill="none"
                stroke="currentColor"
                className="text-gray-300 dark:text-gray-700/60"
                strokeWidth={ringVal === 10 ? '1.5' : '1'}
                strokeDasharray={ringVal === 10 ? undefined : '3,3'}
              />
            );
          })}

          {/* Axis Lines */}
          {metrics.map((_, i) => {
            const { x, y } = getPoint(i, maxScore);
            return (
              <line
                key={i}
                x1={cx}
                y1={cy}
                x2={x}
                y2={y}
                stroke="currentColor"
                className="text-gray-300 dark:text-gray-700/80"
                strokeWidth="1"
              />
            );
          })}

          {/* Con Polygon */}
          <polygon
            points={conPolygonPoints}
            fill="url(#conRadarGrad)"
            stroke="var(--color-error)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            className="transition-all duration-500 opacity-90"
          />

          {/* Pro Polygon */}
          <polygon
            points={proPolygonPoints}
            fill="url(#proRadarGrad)"
            stroke="var(--color-primary)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            className="transition-all duration-500 opacity-90"
          />

          {/* Points for Con */}
          {metrics.map((m, i) => {
            const { x, y } = getPoint(i, getConVal(m));
            return (
              <circle
                key={`con-pt-${i}`}
                cx={x}
                cy={y}
                r="4"
                fill="var(--color-error)"
                stroke="#ffffff"
                strokeWidth="1.5"
                className="drop-shadow-sm"
              />
            );
          })}

          {/* Points for Pro */}
          {metrics.map((m, i) => {
            const { x, y } = getPoint(i, getProVal(m));
            return (
              <circle
                key={`pro-pt-${i}`}
                cx={x}
                cy={y}
                r="4"
                fill="var(--color-primary)"
                stroke="#ffffff"
                strokeWidth="1.5"
                className="drop-shadow-sm"
              />
            );
          })}

          {/* Dimension Labels & Score Badges */}
          {metrics.map((metric, i) => {
            const angle = -Math.PI / 2 + (i * 2 * Math.PI) / N;
            const labelR = R + 26;
            const lx = cx + labelR * Math.cos(angle);
            const ly = cy + labelR * Math.sin(angle);

            // Alignment determination
            let textAnchor: 'start' | 'middle' | 'end' = 'middle';
            if (Math.cos(angle) > 0.2) textAnchor = 'start';
            else if (Math.cos(angle) < -0.2) textAnchor = 'end';

            let baseline: 'alphabetic' | 'middle' | 'hanging' = 'middle';
            if (Math.sin(angle) > 0.4) baseline = 'hanging';
            else if (Math.sin(angle) < -0.4) baseline = 'alphabetic';

            const proV = getProVal(metric);
            const conV = getConVal(metric);

            return (
              <g key={`label-${i}`}>
                {/* Metric Name */}
                <text
                  x={lx}
                  y={ly}
                  textAnchor={textAnchor}
                  dominantBaseline={baseline}
                  className="fill-foreground text-[13px] sm:text-[12px] font-bold tracking-wider"
                >
                  {metric}
                </text>
                {/* Mini comparison pill below label */}
                <text
                  x={lx}
                  y={
                    ly +
                    (baseline === 'hanging'
                      ? 16
                      : baseline === 'alphabetic'
                      ? -16
                      : 15)
                  }
                  textAnchor={textAnchor}
                  className="text-[11px] sm:text-[10px] font-mono font-semibold tracking-tight"
                >
                  <tspan className="fill-[var(--color-primary)] font-bold">{proV}</tspan>
                  <tspan className="fill-muted-foreground mx-1"> vs </tspan>
                  <tspan className="fill-[var(--color-error)] font-bold">{conV}</tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      
    </div>
  );
}
