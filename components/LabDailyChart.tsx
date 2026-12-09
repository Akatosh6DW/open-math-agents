import { dailySeries, dateText, type DailyRow } from "@/lib/labstats";

/**
 * Accepted results per day, one small bar chart per lab, all on the same scale (inline SVG, no chart library, in the
 * site's one accent colour: a lab is named by its row, not by a colour). Hover a day for its numbers (SVG <title>);
 * the same numbers are in a table under the chart.
 */
const n = (x: number) => x.toLocaleString("en-US");
const sub = (x: number | null) => (x === null ? "submissions not recorded" : `${n(x)} submitted`);
const short = (d: string) => new Date(Date.parse(d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default function LabDailyChart({ daily, window, order }: { daily: DailyRow[]; window: { from: string; to: string }; order: string[] }) {
  const { days, series, max } = dailySeries(daily, window, order);
  if (!days.length || !series.length) return <p className="callout">No daily figures in this file.</p>;
  const W = days.length * 10, H = 40;
  const mid = days[Math.floor((days.length - 1) / 2)];
  return (
    <figure className="pchart" style={{ margin: "0 0 8px" }}>
      <figcaption>
        <p className="sub">
          Each bar is one UTC day from {dateText(days[0])} to {dateText(days[days.length - 1])}; all rows share one scale, the tallest bar being {n(max)} accepted
          in a day. Days with none are left empty. Hover a bar for that day&apos;s numbers; the table gives each day&apos;s accepted results and,
          in brackets, the files sent that day (a dash where the source has no submission records).
        </p>
      </figcaption>
      <div className="lmult">
        {series.map((s) => (
          <div className="lmult-row" key={s.lab}>
            <div className="lmult-l"><b>{s.lab}</b><span className="lstats-sub">{n(s.total)} accepted</span></div>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="pchart-svg lmult-svg" role="img"
              aria-label={`${s.lab}: ${n(s.total)} accepted over ${days.length} days, at most ${n(Math.max(...s.accepted))} in a day`}>
              <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="base" vectorEffect="non-scaling-stroke" />
              {s.accepted.map((v, i) => (
                <g key={days[i]}>
                  {v > 0 && max > 0 && <rect x={i * 10 + 1.5} width="7" y={H - (v / max) * (H - 2)} height={(v / max) * (H - 2)} className="bar" />}
                  <rect x={i * 10} y="0" width="10" height={H} className="hitr">
                    <title>{`${short(days[i])} · ${s.lab}: ${n(v)} accepted · ${sub(s.submissions[i])}`}</title>
                  </rect>
                </g>
              ))}
            </svg>
          </div>
        ))}
        <div className="lmult-row lmult-axis" aria-hidden="true">
          <span />
          <div><span>{short(days[0])}</span><span>{days.length > 2 ? short(mid) : ""}</span><span>{short(days[days.length - 1])}</span></div>
        </div>
      </div>
      <details className="more-feed" style={{ marginTop: 10 }}>
        <summary>The numbers as a table</summary>
        <div className="tablewrap" style={{ marginTop: 8 }}>
          <table className="t">
            <caption className="lstats-vh">Accepted results per day and lab, with the files submitted that day</caption>
            <thead><tr><th scope="col">Day (UTC)</th>{series.map((s) => <th key={s.lab} scope="col" className="n">{s.lab}</th>)}</tr></thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}>
                  <th scope="row" style={{ textTransform: "none", letterSpacing: 0, fontSize: ".85rem", fontWeight: 400, color: "var(--text)", borderTop: "1px solid var(--line)" }}>{short(d)}</th>
                  {series.map((s) => <td key={s.lab} className="n">{n(s.accepted[i])} <span style={{ color: "var(--faint)" }} title={s.submissions[i] === null ? "No submission records for this day." : undefined}>({s.submissions[i] === null ? "—" : n(s.submissions[i]!)} sent)</span></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
