<div align="center">

<img src="public/brand/arman-logo.png" alt="Arman Financial Services Ltd." width="340" />

<h1>Branch Expense Portal</h1>

<p><strong>Petty Cash and Rent claims, from branch to approval, in one secure place.</strong><br/>
Built for Arman Financial Services Ltd. by <a href="https://www.worklancio.in/"><strong>Worklancio</strong></a>.</p>

<p>
<img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-2b1714?style=for-the-badge&logo=nextdotjs&logoColor=white" />
<img alt="React 19" src="https://img.shields.io/badge/React-19-c80000?style=for-the-badge&logo=react&logoColor=white" />
<img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind-4-2b1714?style=for-the-badge&logo=tailwindcss&logoColor=white" />
<img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres-c80000?style=for-the-badge&logo=supabase&logoColor=white" />
<img alt="Drizzle ORM" src="https://img.shields.io/badge/Drizzle-ORM-2b1714?style=for-the-badge&logo=drizzle&logoColor=white" />
</p>

<p>
<a href="#-how-it-works">How it works</a> ·
<a href="#-features">Features</a> ·
<a href="#-security">Security</a> ·
<a href="#-local-setup">Setup</a> ·
<a href="#-deploying-on-vercel">Deploy</a> ·
<a href="#-credits">Credits</a>
</p>

</div>

---

## ✦ How it works

Every branch submits **one Petty Cash and one Rent entry per month**. Each entry moves through two approvals before it is paid. A Petty Cash claim with an item over the limit Head Office set for it goes to the Regional Manager instead of the Area Manager.

```mermaid
flowchart LR
    B["🏢 Branch<br/>submits entry"] --> AM{"👤 Area Manager<br/>reviews"}
    B -- "item over its limit" --> RM{"👥 Regional Manager<br/>reviews"}
    RM -- Approve --> HO
    RM -- Reject --> RB
    AM -- Approve --> HO{"🏛️ Head Office<br/>final review"}
    AM -- Reject --> RB["❌ Back to branch<br/>with remarks"]
    HO -- Approve --> OK["✅ Approved<br/>in monthly report"]
    HO -- Reject --> RB
    B -. "need another entry<br/>this month?" .-> RQ["🔁 Resubmit request"]
    RQ -- "Head Office allows" --> B
```

| Role | What they can do |
|---|---|
| **Branch** | Submit the month's Petty Cash and Rent (bank details, expense lines, bills). Upload the rent agreement when it is new or renewed. Ask Head Office for one more entry. Get notified when an entry is decided. |
| **Area Manager** | Approve or reject entries from branches mapped to them. Approved entries move to Head Office. |
| **Regional Manager** | Sees every branch of the Area Managers mapped to them. Decides Petty Cash claims with an item over its limit, and can decide any claim still waiting for one of their Area Managers. |
| **Head Office** | Final decision, rent agreements (approve, or upload for a branch), Petty Cash item limits (with a change log), resubmit permissions, monthly Excel reports, user approvals and roles, branch to Area Manager mapping. Each Head Office user can be limited to Petty Cash or Rent. |
| **Super Admin** | The master user. Everything Head Office can do, plus everyone's history, the Super Admin role, which modules each Head Office user handles, and the full audit log. |

There is no public sign-up. Head Office or the Super Admin adds each person on **Users & Roles** and shares a one-time temporary password; the user sets their own at first sign-in.

## ✦ Features

<table>
<tr>
<td width="50%" valign="top">

**🧾 Claims**
- Petty Cash sheet with grouped expense heads and live totals
- Rent with owner and bank details
- Rent agreements (one PDF per branch, up to 1 MB) with period, expiry date, Head Office approval, an alert in the month they expire, and a permission request for a second upload in the same month
- Bills and receipts upload (images and PDF)
- One entry per module per month, with resubmit requests

</td>
<td width="50%" valign="top">

**✅ Approvals**
- Two step review: Area Manager, then Head Office
- Remarks on every decision, full approval timeline
- Pending badges and alerts for each reviewer
- Claim PDF and bills right on each row, to view or download
- Branded A4 PDF of any claim, amount in words

</td>
</tr>
<tr>
<td valign="top">

**🔎 Find anything**
- Command palette (<kbd>Ctrl</kbd> <kbd>K</kbd>) across claims, people and pages
- Filters on every list: search, module, status, branch, month
- Date presets or any custom range on a branded calendar
- Shareable filtered views (filters live in the URL)

</td>
<td valign="top">

**🛡️ Control**
- Users and roles, branch mapping, account status
- Monthly approved reports as Excel
- Audit log in plain language: who did what, and what changed
- Every sign-in, review, change and export recorded

</td>
</tr>
</table>

## ✦ Security

- **Passwords:** Argon2id. Accounts lock for 15 minutes after 5 failed sign-ins, with per-IP limits on sign-in and registration.
- **Sessions:** only an HMAC of the cookie token is stored; `__Host-` cookie in production; 12 hour absolute and 2 hour idle limits. Changing a role, status or password signs that user out everywhere.
- **Access:** every page, action and API route checks the role on the server. Area Managers only see their mapped branches, branches only their own entries.
- **Bank data:** account numbers encrypted with AES-256-GCM. Only the last 4 digits are stored in plain text.
- **Uploads:** checked by file signature (JPEG, PNG, WebP, PDF; 5 MB, 5 files), kept in a private bucket, served only to people allowed to see the entry.
- **Web:** strict CSP and security headers. Excel exports guarded against formula injection.
- **Database:** private `afsl` schema, RLS on every table, no access for Supabase `anon` / `authenticated`, append-only audit log enforced by a trigger.

## ✦ Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, Cache Components, Server Actions), React 19, TypeScript |
| UI | Tailwind CSS 4, Lucide icons, custom SVG illustrations, branded loaders and top progress bar |
| Data | Supabase Postgres via Drizzle ORM and `pg`, Supabase Storage for bills |
| Hosting | Vercel (Mumbai region, next to the database) |

## ✦ Local setup

Requires **Node.js 22+**.

```powershell
npm install
copy .env.example .env.local   # then fill in the values
npm run db:migrate
npm run db:seed                # prints the first admin's one-time password
npm run dev
```

Open <http://localhost:3000>. The seeded admin sets a new password at first sign-in.

> **Test accounts (dev only).** `npx tsx scripts/dev-fixtures.ts` creates `dev_branch`, `dev_am`, `dev_rm`, `dev_ho` and `dev_admin` and writes their passwords to `storage/dev-fixtures.txt` (never committed). Remove them before go-live with `npx tsx scripts/dev-fixtures.ts --remove`.

## ✦ Deploying on Vercel

1. **Supabase**
   - Settings → API Keys: create a **secret key** (`sb_secret_…`) for `SUPABASE_SECRET_KEY`. Server-side only.
   - Storage: the app uses a **private** bucket named `attachments` (created automatically on the first upload).
   - Database → SSL Configuration: download the root certificate into `DATABASE_CA_CERT`.
2. **Vercel** → Project → Settings → Environment Variables: everything in `.env.example`, plus
   - `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` from `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
   - Function region: **Mumbai (bom1)**.
3. Run migrations against production once: `npm run db:migrate` with `DATABASE_URL_DIRECT` pointing at production, then `npm run db:seed`.
4. Deploy, sign in as the admin, set your password, approve users, set roles and map branches.

> [!IMPORTANT]
> **Never change `DATA_ENCRYPTION_KEY` once real data exists.** Without it, stored account numbers cannot be read. Keep a copy in a password manager.

## ✦ Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` · `npm start` | Production build and server |
| `npm run typecheck` · `npm run lint` | Type and lint checks |
| `npm run db:generate` | New migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Create the first admin |
| `npx tsx scripts/check-db.ts` | Show tables, RLS status and users |

## ✦ Project layout

```
src/app/(auth)        sign-in, request a User ID
src/app/(app)         dashboard, petty-cash, rent, submissions/[id], history,
                      resubmit, reports, admin (users, mapping, audit)
src/app/print         branded A4 claim documents
src/app/api           report export, permission-checked file downloads
src/server            data access and server actions (all role checks live here)
src/lib               session, crypto, validation, filters, rate limits, formatting
src/components        UI kit, brand, command palette, filters, loaders, illustrations
drizzle/              SQL migrations (incl. RLS and audit hardening)
```

---

## ✦ Credits

<div align="center">

<a href="https://www.worklancio.in/">
<img alt="Designed and developed by Worklancio" src="https://img.shields.io/badge/Designed_%26_developed_by-Worklancio-c80000?style=for-the-badge&labelColor=2b1714" />
</a>

<p>Product design, engineering and delivery by <a href="https://www.worklancio.in/"><strong>Worklancio</strong></a>.<br/>
Need a portal like this for your business? <a href="https://www.worklancio.in/">worklancio.in</a></p>

<sub>© Arman Financial Services Ltd. All rights reserved. Private and confidential; not for redistribution.</sub>

</div>
