"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ALLOWED_RECEIPT_MIME,
  calculateDenominationTotal,
  INR_DENOMINATIONS,
  MAX_RECEIPT_BYTES,
} from "@/lib/closing-validation";
import {
  createClosingEntry,
  requestSameDayExtraEntry,
} from "@/server/closing-actions";

interface Props {
  branchId: string;
  todayDate: string; // YYYY-MM-DD
  hasEntryToday: boolean;
  hasApprovedExtraPermission: boolean;
}

export default function BranchClosingPage({
  branchId,
  todayDate,
  hasEntryToday,
  hasApprovedExtraPermission,
}: Props) {
  const [collectionAmount, setCollectionAmount] = useState<string>("0");
  const [counts, setCounts] = useState({
    denom500: 0,
    denom200: 0,
    denom100: 0,
    denom50: 0,
    denom20: 0,
    denom10: 0,
    denom5: 0,
    denom2: 0,
    denom1: 0,
  });
  const [remarks, setRemarks] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [extraReason, setExtraReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const denomTotal = useMemo(() => calculateDenominationTotal(counts), [counts]);
  const parsedCollection = Number(collectionAmount) || 0;
  const matchesTotal = Math.abs(denomTotal - parsedCollection) < 0.009;

  const isLockedByDailyLimit = hasEntryToday && !hasApprovedExtraPermission;

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const selected = Array.from(event.target.files ?? []);
    if (selected.length === 0) return;

    for (const file of selected) {
      if (!ALLOWED_RECEIPT_MIME.has(file.type)) {
        setError(`"${file.name}" is not supported. Only JPG, PNG, and PDF are allowed.`);
        return;
      }
      if (file.size > MAX_RECEIPT_BYTES) {
        setError(`"${file.name}" exceeds the 200 KB max size per file.`);
        return;
      }
    }
    setFiles((prev) => [...prev, ...selected]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (isLockedByDailyLimit) {
      setError("Daily limit reached. Request same-day extra entry permission first.");
      return;
    }
    if (files.length < 1) {
      setError("Attach at least 1 receipt (JPG, PNG, or PDF, max 200 KB each).");
      return;
    }
    if (!matchesTotal) {
      setError(
        `Denomination total (₹${denomTotal.toLocaleString("en-IN")}) must match daily collection (₹${parsedCollection.toLocaleString("en-IN")}).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      // Replace with your Supabase Storage upload helper before production push.
      const receipts = files.map((file) => ({
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        storagePath: `closings/${branchId}/${todayDate}/${file.name}`,
      }));

      const res = await createClosingEntry({
        branchId,
        closingDate: todayDate,
        collectionAmount: parsedCollection,
        ...counts,
        remarks,
        receipts,
      });

      if (!res.ok) {
        setError(res.error);
      } else {
        setMessage("Daily accounting closing submitted for Area Manager approval.");
        setFiles([]);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestExtraEntry(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const res = await requestSameDayExtraEntry(branchId, todayDate, extraReason);
    if (!res.ok) {
      setError(res.error);
    } else {
      setMessage("Same-day extra entry request sent to your Area Manager (web & mobile).");
      setExtraReason("");
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Branch Accounting Closing</h1>
          <p className="text-sm text-stone-600">Date: {todayDate} · 1 entry/day default</p>
        </div>
        <Link
          href="/closing/history"
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-stone-50"
        >
          View History
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {isLockedByDailyLimit ? (
        <form
          onSubmit={handleRequestExtraEntry}
          className="space-y-4 rounded-xl border border-amber-300 bg-amber-50 p-6"
        >
          <h2 className="text-lg font-bold text-amber-950">
            Same-Day Extra Entry Permission Required
          </h2>
          <p className="text-sm text-amber-900">
            You have already submitted today&apos;s closing entry. Request permission from your Area
            Manager (approvable on Web Portal or Mobile App) to unlock a second entry.
          </p>
          <textarea
            required
            rows={3}
            value={extraReason}
            onChange={(e) => setExtraReason(e.target.value)}
            placeholder="Reason for additional same-day closing entry..."
            className="w-full rounded-lg border border-amber-300 bg-white p-3 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
          >
            Request Same-Day Extra Entry
          </button>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6 rounded-xl border border-stone-200 bg-white p-6">
          <div>
            <label className="block text-sm font-semibold">Daily Collection Amount (₹)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={collectionAmount}
              onChange={(e) => setCollectionAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm tabular"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">INR Cash Denominations</h2>
              <span
                className={`text-sm font-semibold tabular ${
                  matchesTotal ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                Denomination Total: ₹{denomTotal.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {INR_DENOMINATIONS.map((denom) => {
                const count = counts[denom.key];
                return (
                  <div key={denom.key} className="rounded-lg border border-stone-200 p-3">
                    <div className="flex items-center justify-between text-sm font-semibold">
                      <span>{denom.label}</span>
                      <span className="text-stone-500 tabular">
                        ₹{(count * denom.value).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <input
                      type="number"
                      min="0"
                      value={count}
                      onChange={(e) =>
                        setCounts((prev) => ({
                          ...prev,
                          [denom.key]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="mt-2 w-full rounded border border-stone-300 px-2.5 py-1.5 text-sm tabular"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-semibold">
              Receipts (JPG, PNG, PDF · max 200 KB each · at least 1 required)
            </label>
            <input
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              onChange={handleFileChange}
              className="block w-full text-sm"
            />
            {files.length > 0 && (
              <ul className="space-y-1 text-xs text-stone-700">
                {files.map((f, idx) => (
                  <li key={`${f.name}-${idx}`} className="flex items-center justify-between">
                    <span>
                      {f.name} ({Math.ceil(f.size / 1024)} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold">Remarks (Optional)</label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 p-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !matchesTotal || files.length < 1}
            className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {submitting ? "Submitting..." : "Submit Closing Entry"}
          </button>
        </form>
      )}
    </div>
  );
}
