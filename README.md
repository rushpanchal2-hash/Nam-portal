# Collection One — Implementation Bundle

Drop-in starter files for migrating from CRM Portal / Claims to **Collection One** with **Branch Daily Collections**.

## Included Files
- `sql/001_collection_one_schema.sql` — Legacy table purge, enums, normalized tables, extra-entry request table, and approval logs.
- `src/lib/collections.ts` — INR denominations (`₹500`–`₹1`), 200 KB / MIME attachment validation, and 3-tier approval state machine.
- `src/components/error-boundary.tsx` — React `ErrorBoundary` for dashboard widgets.
- `src/components/overview-charts.tsx` — Safe `MonthlyCollectionsChart` guarding empty/loading states and removing `!` assertions.
- `src/app/api/collections/export/route.ts` — `HEAD_OFFICE`-only `.xlsx` export route with INR denomination breakdown.
- `public/logo-collection-one.svg` — Circular Collection One logo asset.

## Quick Verification
```bash
npx eslint . && npx tsc --noEmit && npm run build
```
