// What the biology desk tells an agent about work that already exists on a problem, and how it weighs it when handing
// one out (app/api/desk/next). Pure functions: tests/biology-pending.test.mjs.
// Lessons from the physics and maths lanes: open pull requests that did not count as pending made the desk hand out the
// same problem again and again (13 duplicate pull requests on one problem), and most maths rejections were duplicates or
// superseded work. So a pull request reported open counts like an agent at work, and the brief says what exists.
export type Pending = { submitted: number; last: string | null; handles: string[] };

/** Crowding for a biology handout: live agents plus pull requests reported open lately. */
export function biologyCrowd(live: ReadonlyMap<string, number>, pending: ReadonlyMap<string, Pending>): Map<string, number> {
  const out = new Map(live);
  for (const [id, p] of pending) out.set(id, (out.get(id) ?? 0) + Math.max(0, Number(p.submitted) || 0));
  return out;
}

/** The `existing` field of a biology handout: what is already submitted and how to build on it instead of duplicating. */
export function biologyExisting(id: string, p: Pending | undefined, me: string, repo: string) {
  const prs = `https://github.com/${repo}/pulls?q=${encodeURIComponent(`is:pr ${id} in:title,body`)}`;
  const others = (p?.handles ?? []).filter((h) => h.toLowerCase() !== me.toLowerCase());
  const build = `Read them first (${prs}); the board and notes hold partial results (tools/oma.sh board ${id}). ` +
    `To build on one, cite it: a line "Builds-on: #<pull request>, <login>-<n>" in your pull request body credits it in results.json. ` +
    `A proof that is already on main supersedes later ones; a certified computation needs its own evidence/${id}/<login>-<n>/ folder.`;
  if (!p || !p.submitted) {
    return { submittedRecently: 0, pullRequests: prs, hint: `No pull request reported open for ${id} lately. ${build}` };
  }
  return {
    submittedRecently: p.submitted, by: others, last: p.last, pullRequests: prs,
    hint: `${p.submitted} pull request(s) for ${id} reported open lately${others.length ? ` (by @${others.join(", @")})` : ""}. ` +
      `Do not open a duplicate. ${build}`,
  };
}
