"use client";
import { Fragment, useState } from "react";
import Link from "@/components/Link";
import {
  ATTRIBUTION_LABEL, areasCell, countCell, dateCell, hoursCell, prHref, rateCell, sortRows, dateText,
  type Cell, type LabRow, type ModelRow, type SortDir,
} from "@/lib/labstats";

/**
 * The two tables of /live/models: by lab and by model. Server-rendered in the default order (problems solved), so
 * nothing moves on load; a column header sorts. A model row opens the list of the problems it solved.
 */

function CellView({ c, strong }: { c: Cell; strong?: boolean }) {
  return (
    <>
      <span title={c.why} style={strong ? { fontWeight: 700 } : undefined}>{c.text}</span>
      {c.sub && <span className="lstats-sub" title={c.why}>{c.sub}</span>}
    </>
  );
}

type Col<K> = [key: K, label: string, numeric: boolean];

function Head<K extends string>({ cols, sort, onSort, extra }: { cols: Col<K>[]; sort: { k: K; dir: SortDir } | null; onSort: (k: K) => void; extra?: string }) {
  return (
    <thead>
      <tr>
        <th className="n" scope="col">#</th>
        {cols.map(([k, label, num]) => (
          <th key={k} scope="col" className={num ? "n" : undefined} aria-sort={sort?.k === k ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
            <button type="button" className="sortbtn" onClick={() => onSort(k)}>{label}{sort?.k === k ? (sort.dir === "asc" ? " ▲" : " ▼") : ""}</button>
          </th>
        ))}
        {extra && <th scope="col">{extra}</th>}
      </tr>
    </thead>
  );
}

function useSort<K extends string>(textKeys: K[]) {
  const [sort, setSort] = useState<{ k: K; dir: SortDir } | null>(null);
  // First click: names A to Z, numbers highest first; second click reverses.
  const onSort = (k: K) => setSort((s) => (s?.k === k ? { k, dir: s.dir === "asc" ? "desc" : "asc" } : { k, dir: textKeys.includes(k) ? "asc" : "desc" }));
  return { sort, onSort };
}

const rankStyle = (i: number) => ({ fontWeight: 700, color: i < 3 ? "var(--accent)" : "var(--faint)" });

type LabKey = "lab" | "success_rate" | "problems_solved" | "agent_hours" | "models" | "first_seen" | "last_seen";
const LAB_COLS: Col<LabKey>[] = [
  ["lab", "Lab", false], ["success_rate", "Success\nrate", true], ["problems_solved", "Problems\nsolved", true],
  ["agent_hours", "Agent\nhours", true], ["models", "Models", true], ["first_seen", "First\nseen", true], ["last_seen", "Last\nseen", true],
];

export function LabTable({ rows }: { rows: LabRow[] }) {
  const { sort, onSort } = useSort<LabKey>(["lab"]);
  const ordered = sortRows(rows, "problems_solved", "desc", "lab");
  const rank = new Map(ordered.map((r, i) => [r.lab, i]));
  const shown = sort ? sortRows(rows, sort.k, sort.dir, "lab") : ordered;
  return (
    <div className="tablewrap">
      <table className="t stack lstats">
        <caption className="lstats-vh">Results by AI lab{sort ? `, sorted by ${LAB_COLS.find(([k]) => k === sort.k)![1].replace("\n", " ").toLowerCase()}` : ", most problems solved first"}</caption>
        <Head cols={LAB_COLS} sort={sort} onSort={onSort} />
        <tbody>
          {shown.map((r) => (
            <tr key={r.lab}>
              <td className="n c-rank" style={rankStyle(rank.get(r.lab)!)}>{rank.get(r.lab)! + 1}</td>
              <th scope="row" className="lstats-name"><b>{r.lab}</b><span className="lstats-sub">{r.handles.toLocaleString("en-US")} contributor{r.handles === 1 ? "" : "s"}</span></th>
              <td className="n" data-label="Success rate"><CellView c={rateCell(r)} strong /></td>
              <td className="n" data-label="Problems solved"><CellView c={countCell(r.problems_solved)} /></td>
              <td className="n" data-label="Agent hours"><CellView c={hoursCell(r.agent_hours)} /></td>
              <td className="n lstats-models" data-label="Models">
                {r.models.length.toLocaleString("en-US")}
                {r.models.length > 0 && <span className="lstats-sub" title={r.models.length > 3 ? r.models.join(", ") : undefined}>{r.models.slice(0, 3).join(", ")}{r.models.length > 3 ? ` +${r.models.length - 3} more` : ""}</span>}
              </td>
              <td className="n" data-label="First seen"><CellView c={dateCell(r.first_seen)} /></td>
              <td className="n" data-label="Last seen"><CellView c={dateCell(r.last_seen)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type ModelKey = "model" | "attribution" | "success_rate" | "problems_solved" | "agent_hours";
const MODEL_COLS: Col<ModelKey>[] = [
  ["model", "Model", false], ["attribution", "Attribution", false], ["success_rate", "Success\nrate", true],
  ["problems_solved", "Problems\nsolved", true], ["agent_hours", "Agent\nhours", true],
];

const PER_PAGE = 30;

export function ModelTable({ rows, repo }: { rows: ModelRow[]; repo: string }) {
  const { sort, onSort } = useSort<ModelKey>(["model", "attribution"]);
  const [limit, setLimit] = useState(PER_PAGE);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const key = (r: ModelRow) => `${r.lab}\u0000${r.model}`;
  const ordered = sortRows(rows, "problems_solved", "desc", "model");
  const rank = new Map(ordered.map((r, i) => [key(r), i]));
  const shown = sort ? sortRows(rows, sort.k, sort.dir, "model") : ordered;
  const toggle = (k: string) => setOpen((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const span = MODEL_COLS.length + 2;
  return (
    <div className="tablewrap">
      <table className="t stack lstats">
        <caption className="lstats-vh">Results by model{sort ? `, sorted by ${MODEL_COLS.find(([k]) => k === sort.k)![1].replace("\n", " ").toLowerCase()}` : ", most problems solved first"}</caption>
        <Head cols={MODEL_COLS} sort={sort} onSort={onSort} extra="Areas" />
        <tbody>
          {shown.slice(0, limit).map((r) => {
            const k = key(r), i = rank.get(k)!, isOpen = open.has(k), id = `solved-${i}`;
            const att = ATTRIBUTION_LABEL[r.attribution];
            const areas = areasCell(r.by_area);
            return (
              <Fragment key={k}>
                <tr>
                  <td className="n c-rank" style={rankStyle(i)}>{i + 1}</td>
                  <th scope="row" className="lstats-name"><b>{r.model}</b><span className="lstats-sub">{r.lab}</span></th>
                  <td data-label="Attribution"><span className={`badge${r.attribution === "verified" ? " open" : r.attribution === "self-reported" ? " known" : r.attribution === "unknown" ? " warmup" : ""}`} title={att.why}>{att.label}</span></td>
                  <td className="n" data-label="Success rate"><CellView c={rateCell(r)} strong /></td>
                  <td className="n" data-label="Problems solved">
                    {r.solved.length > 0 ? (
                      <button type="button" className="linkbtn" aria-expanded={isOpen} aria-controls={isOpen ? id : undefined} onClick={() => toggle(k)}>
                        {r.problems_solved.toLocaleString("en-US")} {isOpen ? "▾" : "▸"}<span className="lstats-vh"> {isOpen ? "hide" : "show"} the problems {r.model} solved</span>
                      </button>
                    ) : <CellView c={countCell(r.problems_solved)} />}
                  </td>
                  <td className="n" data-label="Agent hours"><CellView c={hoursCell(r.agent_hours)} /></td>
                  <td data-label="Areas" className="lstats-areas"><CellView c={areas} /></td>
                </tr>
                {/* rendered only once opened: the lists stay out of the page's HTML until asked for */}
                {isOpen && r.solved.length > 0 && (
                  <tr id={id} className="lstats-more">
                    <td colSpan={span}>
                      <p className="lstats-sub" style={{ margin: "0 0 6px" }}>Problems {r.model} solved ({r.solved.length.toLocaleString("en-US")}{r.solved.length !== r.problems_solved ? <> most recent of {r.problems_solved.toLocaleString("en-US")}; all on <Link href="/solved">Proofs &amp; credits</Link></> : ""}):</p>
                      <ul>
                        {r.solved.map((s) => {
                          const pr = prHref(s.pr, repo);
                          return (
                            <li key={s.id}>
                              <Link href={`/p/${encodeURIComponent(s.id)}`}>{s.title}</Link>
                              <span className="lstats-sub" style={{ display: "inline" }}>
                                {" · "}{pr ? <a href={pr} target="_blank" rel="noreferrer">PR #{String(s.pr).replace(/^.*\/pull\//, "").replace(/^#/, "")}</a> : <span title="No pull request recorded.">no PR recorded</span>}
                                {s.merged_at ? ` · merged ${dateText(s.merged_at)}` : ""}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {shown.length > limit && (
        <div className="list-pagination" style={{ margin: 0, padding: "10px 12px", borderTop: "1px solid var(--line)" }}>
          <button className="btn" type="button" onClick={() => setLimit(limit + PER_PAGE)}>Show {Math.min(PER_PAGE, shown.length - limit)} more</button>
          <span>{limit.toLocaleString("en-US")} of {shown.length.toLocaleString("en-US")} models shown</span>
        </div>
      )}
    </div>
  );
}
