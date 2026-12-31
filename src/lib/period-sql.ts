import "server-only";
import { and, gte, lte, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Period } from "./period";

/** SQL condition on a "YYYY-MM" month column. Month keys sort as text, so a range is two comparisons. */
export function periodWhere(column: PgColumn, p: Period): SQL | undefined {
  const conds = [p.from ? gte(column, p.from) : undefined, p.to ? lte(column, p.to) : undefined].filter(Boolean) as SQL[];
  return conds.length ? and(...conds) : undefined;
}
