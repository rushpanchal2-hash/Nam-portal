# Weekly backup

Every Sunday at 03:00 India time, GitHub Actions makes one backup file and puts it in Google Drive,
in a folder called **AFSL-Portal-Backups**. The last 8 weeks are kept; older files are deleted.

Each backup has:

- **The whole database** (schema `afsl`): claims, Petty Cash lines, users and roles, branch mapping,
  resubmit requests, reminders and the audit log.
- **Every bill**: all photos and PDFs from Supabase Storage, plus `manifest.json` with each file's size
  and SHA-256, so you can check nothing is missing or changed.
- `row-counts.txt` (rows per table) and `database-contents.txt` (what the dump holds).

The file is encrypted (GPG, AES-256) with your **backup passphrase**. Without that passphrase nobody can
open it, including Google. It costs nothing: GitHub Actions and Google Drive's free 15 GB are enough
for years at the current size (about 110 MB of bills a month, 8 copies kept).

> Bank account numbers are also encrypted inside the database with `DATA_ENCRYPTION_KEY`. To read them
> after a restore you need that key too. Keep it, and the backup passphrase, somewhere safe that is
> **not** the same Google Drive (a password manager is ideal).

---

## One-time setup (about 10 minutes)

### 1. Connect Google Drive with rclone (on your Windows laptop)

```powershell
winget install Rclone.Rclone
```

Close and reopen PowerShell, then:

```powershell
rclone config create gdrive drive scope=drive.file
```

A browser opens: sign in with the Google account that should hold the backups and click **Allow**.
(`drive.file` means rclone can only see the files it creates, not the rest of your Drive.)

Then print the config and copy all of it:

```powershell
Get-Content "$env:APPDATA\rclone\rclone.conf"
```

It starts with `[gdrive]` and has a `token = {...}` line. Treat it like a password.

### 2. Add the secrets to GitHub

GitHub → **afsl-ai/afsl-portal** → Settings → Secrets and variables → Actions → **New repository secret**.
Add these six:

| Name | Value |
|---|---|
| `BACKUP_DATABASE_URL` | the `DATABASE_URL_DIRECT` value from `.env.local` (session pooler, port 5432) |
| `SUPABASE_URL` | same as in Vercel |
| `SUPABASE_SECRET_KEY` | same as in Vercel (`sb_secret_...`) |
| `SUPABASE_BUCKET` | same as in Vercel (`attachments`) |
| `BACKUP_PASSPHRASE` | a new long password, e.g. 5 to 6 random words. Save it in your password manager first |
| `RCLONE_CONFIG` | everything you copied in step 1 |

### 3. Run it once by hand

GitHub → **Actions** → **Weekly backup** → **Run workflow**. In 2 to 4 minutes it should be green. Open
the run to see the row counts and the number of bills, and check Google Drive for
`AFSL-Portal-Backups/afsl-backup-YYYY-MM-DD_HHMM.tar.gz.gpg`.

If a scheduled run fails, GitHub emails the repository owner.

---

## Restoring

You need: the backup file, `BACKUP_PASSPHRASE`, the latest PostgreSQL 17 tools (`psql`), and Node. Easiest
from Git Bash or any Linux/Mac shell.

### Open the backup

```bash
gpg --decrypt afsl-backup-2026-12-13_0300.tar.gz.gpg | tar -xzf - -C restored/
```

(Create the `restored` folder first. GPG asks for the passphrase.)

Inside: `database.sql` (use this one to restore), `database.dump` (the untouched original), `bills/`,
`row-counts.txt`, `database-contents.txt`.

### Database

Into a **new, empty** Supabase project (or any Postgres 17):

```bash
psql "<new database URL>" -v ON_ERROR_STOP=1 -f restored/database.sql
```

Don't run `pg_restore` on `database.dump`. Supabase adds a `pg_attver` setting to every column that other
Postgres servers refuse, so the tables are not created. Backups made before this was fixed only have
`database.dump`. For those, make the SQL file first:

```bash
pg_restore --no-owner --no-privileges -f - restored/database.dump | grep -vE '^ALTER TABLE ONLY .* SET \(pg_attver=[0-9]+\);' > restored/database.sql
```

To put it back into the same project after a disaster, first drop the broken schema
(`drop schema afsl cascade;` in the SQL editor), then run the same command. Do this only when you are
sure: it replaces everything with the backup.

Then point Vercel's `DATABASE_URL` / `DATABASE_URL_DIRECT` at it, and keep `DATA_ENCRYPTION_KEY` the same.

### Bills

With `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `SUPABASE_BUCKET` set (or in `.env.local`):

```bash
node scripts/backup-bills.mjs restore restored/bills
```

It uploads every file that is not already in the bucket, under the same names, so the claims in the
database find their bills again.

### Just one bill

Open the backup as above and take the file from `restored/bills/<folder>/<name>`. To find which file
belongs to a claim, look up the claim's rows in the `attachments` table: `storage_key` is the path
inside `bills/`, and `original_name` is the name the branch uploaded.
