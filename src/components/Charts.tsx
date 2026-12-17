import React from 'react';
import { fmtMoney, MONTHS_AR, MONTHS_EN } from '../lib/financeUtils';
import type { AppLanguage } from '../types/finance';

export interface DonutItem {
  label: string;
  value: number;
  color: string;
}

export const DonutChart: React.FC<{
  items: DonutItem[];
  currency: string;
  privacyMode: boolean;
  emptyLabel: string;
  totalLabel: string;
}> = ({ items, currency, privacyMode, emptyLabel, totalLabel }) => {
  const positive = items.filter((i) => i.value > 0);
  const total = positive.reduce((s, i) => s + i.value, 0);

  if (!positive.length || total <= 0) {
    return (
      <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyLabel}
      </div>
    );
  }

  const size = 168;
  const cx = 84;
  const cy = 84;
  const r = 60;
  const strokeWidth = 22;

  let startAngle = -Math.PI / 2;
  const segments = positive.map((item) => {
    const slice = (item.value / total) * Math.PI * 2;
    const endAngle = startAngle + slice;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = slice > Math.PI ? 1 : 0;
    const d = `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
    startAngle = endAngle;
    return { ...item, d };
  });

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="w-42 h-42 shrink-0 mx-auto">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full">
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            className="stroke-slate-100 dark:stroke-slate-800"
            strokeWidth={strokeWidth}
          />
          {positive.length === 1 ? (
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={positive[0].color}
              strokeWidth={strokeWidth}
            />
          ) : (
            segments.map((seg, idx) => (
              <path
                key={idx}
                d={seg.d}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
              >
                <title>
                  {seg.label}: {fmtMoney(seg.value, currency, { privacyMode })}
                </title>
              </path>
            ))
          )}
          <text
            x={cx}
            y={cy - 4}
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-[11px] font-semibold"
          >
            {totalLabel}
          </text>
          <text
            x={cx}
            y={cy + 15}
            textAnchor="middle"
            className="fill-slate-900 dark:fill-slate-100 text-[12px] font-bold font-num"
          >
            {privacyMode
              ? '••••'
              : new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(total)}
          </text>
        </svg>
      </div>

      <div className="flex-1 min-w-[200px] space-y-2.5">
        {positive.map((item, idx) => {
          const pct = Math.round((item.value / total) * 1000) / 10;
          return (
            <div key={idx} className="text-xs">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="font-num font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {fmtMoney(item.value, currency, { privacyMode })}{' '}
                  <span className="text-slate-400 font-normal">({pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: item.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const YearBarChart: React.FC<{
  data: Array<{ income: number; expense: number }>;
  currency: string;
  privacyMode: boolean;
  language: AppLanguage;
}> = ({ data, currency, privacyMode, language }) => {
  const maxVal = Math.max(1, ...data.flatMap((m) => [m.income, m.expense]));
  const w = 780;
  const h = 230;
  const pL = 16;
  const pR = 16;
  const pT = 18;
  const pB = 34;
  const cH = h - pT - pB;
  const gW = (w - pL - pR) / 12;
  const labels = language === 'ar' ? MONTHS_AR : MONTHS_EN;

  return (
    <div className="overflow-x-auto pb-1">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[600px] h-auto block">
        {[0, 1, 2, 3, 4].map((i) => {
          const y = pT + (cH / 4) * i;
          return (
            <line
              key={i}
              x1={pL}
              y1={y}
              x2={w - pR}
              y2={y}
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeDasharray="3,3"
            />
          );
        })}
        {data.map((m, i) => {
          const gx = pL + i * gW;
          const bw = Math.min(18, (gW - 14) / 2);
          const iH = (m.income / maxVal) * cH;
          const eH = (m.expense / maxVal) * cH;
          return (
            <g key={i}>
              <rect
                x={gx + gW / 2 - bw - 2}
                y={pT + cH - iH}
                width={bw}
                height={Math.max(0, iH)}
                rx={4}
                fill="#059669"
              >
                <title>
                  {labels[i]}: {fmtMoney(m.income, currency, { privacyMode })}
                </title>
              </rect>
              <rect
                x={gx + gW / 2 + 2}
                y={pT + cH - eH}
                width={bw}
                height={Math.max(0, eH)}
                rx={4}
                fill="#dc2626"
              >
                <title>
                  {labels[i]}: {fmtMoney(m.expense, currency, { privacyMode })}
                </title>
              </rect>
              <text
                x={gx + gW / 2}
                y={h - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-semibold"
              >
                {labels[i]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
