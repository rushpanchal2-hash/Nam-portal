import "server-only";
export type LimitChange = Record<string, unknown>;
export async function limitLookup(..._args: unknown[]) { return null; }
export async function getLimits(..._args: unknown[]) { return []; }
export async function getLimitHistory(..._args: unknown[]) { return []; }
export async function areaManagersWithoutRm(..._args: unknown[]) { return []; }
