type Series = { v: number[]; cls?: string };

/** Line chart, ported from the demo's SVG chart. */
export function Chart({ series, min, max, ticks, label }: { series: Series[]; min: number; max: number; ticks: number[]; label: string }) {
  const W = 520, H = 200, pl = 40, pr = 18, pt = 24, pb = 26;
  const n = series[0].v.length;
  const x = (i: number) => pl + (n > 1 ? (i * (W - pl - pr)) / (n - 1) : (W - pl - pr) / 2);
  const y = (v: number) => pt + ((max - v) / (max - min)) * (H - pt - pb);
  return (
    <svg className="ch" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {ticks.map((v) => (
        <g key={v}>
          <line className="g" x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} />
          <text x={pl - 6} y={y(v) + 3} textAnchor="end">{v}</text>
        </g>
      ))}
      {series.map((s, si) => (
        <path key={si} className={`ln${s.cls ?? ""}`} d={s.v.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" ")} />
      ))}
      {series.map((s, si) =>
        s.v.map((v, i) => (
          <g key={`${si}-${i}`}>
            <circle className={`dot${s.cls ?? ""}`} cx={x(i)} cy={y(v)} r={5} />
            {(series.length === 1 || i === n - 1) && (
              <text className="v" x={x(i)} y={y(v) - 11} textAnchor="middle">{v}</text>
            )}
          </g>
        )),
      )}
      {series[0].v.map((_, i) => (
        <text key={i} x={x(i)} y={H - 8} textAnchor="middle">#{i + 1}</text>
      ))}
    </svg>
  );
}

export const TotalChart = ({ totals, label }: { totals: number[]; label: string }) => (
  <Chart series={[{ v: totals }]} min={400} max={1600} ticks={[400, 800, 1200, 1600]} label={label} />
);

export const SectionChart = ({ rw, math, label }: { rw: number[]; math: number[]; label: string }) => (
  <Chart series={[{ v: rw }, { v: math, cls: " y" }]} min={200} max={800} ticks={[200, 400, 600, 800]} label={label} />
);
