import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Observation, Language, Metric } from './types';
import { copy, formatValue } from './i18n';

export default function History({
  id,
  metric,
  lang,
}: {
  id: string;
  metric: Metric;
  lang: Language;
}) {
  const [data, setData] = useState<Observation[] | null>(null),
    [error, setError] = useState(false);
  const t = copy[lang];
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/stations/${encodeURIComponent(id)}/history`, {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => setData(d.observations))
      .catch((e) => {
        if (e.name !== 'AbortError') setError(true);
      });
    return () => controller.abort();
  }, [id]);
  const points = (data || []).map((o) => ({
    time: o.fetchedAt,
    value: o.values[metric] ?? null,
  }));
  // Preserve visible gaps instead of joining outages with an invented trend.
  const chart: { time: number; value: number | null }[] = [];
  points.forEach((p, i) => {
    if (i && p.time - points[i - 1].time > 3600000)
      chart.push({ time: p.time - 1, value: null });
    chart.push(p);
  });
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const date = (v: number, full = false) =>
    new Intl.DateTimeFormat(lang, {
      month: 'short',
      day: 'numeric',
      ...(full ? { hour: '2-digit', minute: '2-digit' } : {}),
    }).format(v);
  return (
    <section className="history" aria-label={t.history}>
      <div className="section-heading">
        <h3>{t.history}</h3>
        <span className="chip">{metric === 'pm25' ? 'PM2.5' : 'PM10'}</span>
      </div>
      {error ? (
        <p className="empty-chart" role="alert">
          {t.historyError}
        </p>
      ) : data === null ? (
        <p className="empty-chart">{t.loading}</p>
      ) : values.length < 2 ? (
        <p className="empty-chart">
          {t.noHistory}
          <small>
            {values.length} {t.readingsCount}
          </small>
        </p>
      ) : (
        <>
          <figure
            className="chart"
            aria-label={`${t.history}: ${values.length} ${t.readingsCount}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chart}
                margin={{ top: 12, right: 6, left: -25, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="historyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4ca98a" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#4ca98a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#e8eee9"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(v) => date(v)}
                  tick={{ fontSize: 10, fill: '#7b8981' }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={45}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#7b8981' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  labelFormatter={(v) => date(Number(v), true)}
                  formatter={(v) => [
                    `${formatValue(Number(v), lang)} µg/m³`,
                    metric === 'pm25' ? 'PM2.5' : 'PM10',
                  ]}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #e0e8e1',
                    fontSize: 12,
                  }}
                />
                <Area
                  dataKey="value"
                  type="linear"
                  stroke="#368f73"
                  strokeWidth={2}
                  fill="url(#historyFill)"
                  dot={{ r: 2, strokeWidth: 0, fill: '#368f73' }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </figure>
          <div className="history-stats">
            <div>
              <span>{t.average}</span>
              <strong>
                {formatValue(
                  values.reduce((a, b) => a + b, 0) / values.length,
                  lang,
                )}
              </strong>
            </div>
            <div>
              <span>{t.maximum}</span>
              <strong>{formatValue(Math.max(...values), lang)}</strong>
            </div>
            <small>µg/m³</small>
          </div>
        </>
      )}
      <p className="footnote">{t.historyNote}</p>
    </section>
  );
}
