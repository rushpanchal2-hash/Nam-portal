/** Dashboard layout choice, kept in a cookie so the server renders it without a flash. */
export const DASH_COOKIE = "afsl_dash";

export type DashPrefs = { order: string[]; hidden: string[] };

export function parseDashPrefs(raw: string | undefined): DashPrefs {
  try {
    const v = JSON.parse(raw ? decodeURIComponent(raw) : "{}") as Partial<DashPrefs>;
    const clean = (a: unknown) => (Array.isArray(a) ? a.filter((x): x is string => typeof x === "string" && x.length < 40).slice(0, 20) : []);
    return { order: clean(v.order), hidden: clean(v.hidden) };
  } catch {
    return { order: [], hidden: [] };
  }
}
