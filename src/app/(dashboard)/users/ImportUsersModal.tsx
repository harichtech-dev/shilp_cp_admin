"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AxiosError } from "axios";
import {
  previewImportUsers,
  confirmImportUsers,
  ImportPreview,
  ImportPreviewRow,
  ImportResult,
} from "@/services/user.service";

/**
 * ImportUsersModal - Imports users from a CSV / Excel file in three steps:
 *   1. Pick a file  ->  2. Preview what will be created / updated  ->  3. Confirm.
 * Existing users are matched by email (else phone) and updated in place,
 * so re-importing never creates duplicates. Blank cells keep stored values.
 */

type Props = {
  onClose: () => void;
  onImported: () => void;
};

type Filter = "all" | ImportPreviewRow["action"];

const ACTION_STYLE: Record<ImportPreviewRow["action"], { label: string; cls: string }> = {
  create: { label: "New", cls: "bg-green-100 text-green-700" },
  update: { label: "Update", cls: "bg-blue-100 text-blue-700" },
  unchanged: { label: "No change", cls: "bg-gray-100 text-gray-600" },
  skipped: { label: "Skipped", cls: "bg-yellow-100 text-yellow-700" },
  error: { label: "Error", cls: "bg-red-100 text-red-700" },
};

const FIELD_LABEL: Record<string, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  company: "Company",
  logo: "Logo",
  status: "Status",
};

const showValue = (field: string, v: unknown) => {
  if (field === "status") return v === 1 ? "Active" : v === 0 ? "Inactive" : "—";
  return v === "" || v === null || v === undefined ? "—" : String(v);
};

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>)?.response?.data?.message || fallback;

/**
 * downloadTemplate - Sample CSV with the expected columns.
 */
const downloadTemplate = () => {
  const csv = [
    "name,email,phone,company,logo,status",
    "Rahul Mehta,rahul@example.com,9876543210,Mehta Builders,,Active",
    "Amit Patel,,9898989898,,,Active",
    "Priya Shah,priya@example.com,919812345678,Shah Realty,https://example.com/logo.png,Inactive",
  ].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "users-import-template.csv";
  link.click();
  URL.revokeObjectURL(url);
};

export default function ImportUsersModal({ onClose, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(false);

  // Step 1 -> 2: upload the file and get the preview (nothing saved yet)
  const handlePreview = async () => {
    if (!file) return toast.error("Please choose a CSV or Excel file");
    setLoading(true);
    try {
      const data = await previewImportUsers(file);
      setPreview(data);
      setFilter(data.summary.error ? "error" : "all");
    } catch (err) {
      toast.error(errorMessage(err, "Could not read the file"));
    } finally {
      setLoading(false);
    }
  };

  // Step 2 -> 3: import for real
  const handleConfirm = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const data = await confirmImportUsers(file);
      setResult(data);
      toast.success(
        `Import finished: ${data.summary.created} created, ${data.summary.updated} updated`,
      );
      onImported();
    } catch (err) {
      toast.error(errorMessage(err, "Import failed"));
    } finally {
      setLoading(false);
    }
  };

  // Back to step 1 to choose another file
  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setFilter("all");
  };

  const toImport = preview ? preview.summary.create + preview.summary.update : 0;
  const rows =
    preview?.rows.filter((r) => filter === "all" || r.action === filter) ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col text-gray-900">
        {/* Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <h2 className="text-lg font-semibold">Import Users</h2>
          <button
            onClick={onClose}
            disabled={loading}
            className="text-gray-500 hover:text-gray-900 text-xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {/* STEP 1 - choose file */}
          {!preview && !result && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                Upload a <b>.csv</b>, <b>.xlsx</b> or <b>.xls</b> file with columns{" "}
                <code>name, email, phone, company, logo, status</code>. New users need a{" "}
                <b>name</b> and <b>phone</b>; email, company, logo (image URL) and status
                are optional. Users already in the system are matched by <b>email</b> (or{" "}
                <b>phone</b> if there is no email or it is new) and updated instead of
                duplicated. Empty cells keep the current value.
              </p>

              <button
                onClick={downloadTemplate}
                className="text-sm text-blue-600 hover:underline"
              >
                Download sample template
              </button>

              <label className="block border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:bg-gray-50">
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
                {file ? (
                  <span className="font-medium">{file.name}</span>
                ) : (
                  <span className="text-gray-500">Click to choose a file (max 5 MB)</span>
                )}
              </label>
            </div>
          )}

          {/* STEP 2 - preview */}
          {preview && !result && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                Preview of <b>{file?.name}</b> — nothing has been saved yet.
              </p>

              {/* Summary / filters */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["all", `All (${preview.summary.total})`],
                    ["create", `New (${preview.summary.create})`],
                    ["update", `Update (${preview.summary.update})`],
                    ["unchanged", `No change (${preview.summary.unchanged})`],
                    ["skipped", `Skipped (${preview.summary.skipped})`],
                    ["error", `Errors (${preview.summary.error})`],
                  ] as [Filter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setFilter(key)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                      filter === key
                        ? "bg-gray-900 text-white border-gray-900"
                        : "bg-white text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Rows */}
              <div className="border rounded-lg overflow-x-auto max-h-[45vh]">
                <table className="w-full text-sm">
                  <thead className="bg-gray-950 text-white sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left">Row</th>
                      <th className="px-3 py-2 text-left">Action</th>
                      <th className="px-3 py-2 text-left">Name</th>
                      <th className="px-3 py-2 text-left">Email</th>
                      <th className="px-3 py-2 text-left">Phone</th>
                      <th className="px-3 py-2 text-left">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((r) => (
                      <tr key={r.row} className="align-top">
                        <td className="px-3 py-2">{r.row}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${ACTION_STYLE[r.action].cls}`}
                          >
                            {ACTION_STYLE[r.action].label}
                          </span>
                        </td>
                        <td className="px-3 py-2">{r.data.name || r.existing?.name || "—"}</td>
                        <td className="px-3 py-2">{r.data.email || r.existing?.email || "—"}</td>
                        <td className="px-3 py-2">{r.data.phone || r.existing?.phone || "—"}</td>
                        <td className="px-3 py-2 text-xs">
                          {r.action === "error" && (
                            <ul className="text-red-600 list-disc pl-4">
                              {r.errors.map((e) => (
                                <li key={e}>{e}</li>
                              ))}
                            </ul>
                          )}
                          {r.action === "skipped" && (
                            <span className="text-yellow-700">{r.message}</span>
                          )}
                          {r.action === "update" && r.changes && (
                            <div className="space-y-0.5">
                              <div className="text-gray-500">
                                Matched existing user by {r.matchedBy}
                              </div>
                              {Object.entries(r.changes).map(([field, c]) => (
                                <div key={field}>
                                  <b>{FIELD_LABEL[field] ?? field}:</b>{" "}
                                  <span className="line-through text-gray-400">
                                    {showValue(field, c.from)}
                                  </span>{" "}
                                  → {showValue(field, c.to)}
                                </div>
                              ))}
                            </div>
                          )}
                          {r.action === "unchanged" && (
                            <span className="text-gray-500">
                              Already up to date (matched by {r.matchedBy})
                            </span>
                          )}
                          {r.action === "create" && (
                            <span className="text-green-700">Will be added as a new user</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-gray-400">
                          No rows in this filter
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {preview.summary.error > 0 && (
                <p className="text-sm text-red-600">
                  Rows with errors will not be imported. Fix them in the file and preview
                  again, or continue to import the valid rows only.
                </p>
              )}
            </div>
          )}

          {/* STEP 3 - result */}
          {result && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
                <div className="rounded-lg bg-green-50 p-3">
                  <div className="text-2xl font-semibold text-green-700">{result.summary.created}</div>
                  <div className="text-xs text-gray-600">Created</div>
                </div>
                <div className="rounded-lg bg-blue-50 p-3">
                  <div className="text-2xl font-semibold text-blue-700">{result.summary.updated}</div>
                  <div className="text-xs text-gray-600">Updated</div>
                </div>
                <div className="rounded-lg bg-gray-50 p-3">
                  <div className="text-2xl font-semibold text-gray-700">
                    {result.summary.unchanged + result.summary.skipped}
                  </div>
                  <div className="text-xs text-gray-600">Unchanged / skipped</div>
                </div>
                <div className="rounded-lg bg-red-50 p-3">
                  <div className="text-2xl font-semibold text-red-700">{result.summary.failed}</div>
                  <div className="text-xs text-gray-600">Failed</div>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div className="border rounded-lg max-h-[35vh] overflow-y-auto text-sm">
                  {result.errors.map((e) => (
                    <div key={e.row} className="px-3 py-2 border-b last:border-b-0">
                      <b>Row {e.row}:</b> <span className="text-red-600">{e.error}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t">
          {!preview && !result && (
            <>
              <button onClick={onClose} className="px-4 py-2 rounded-lg border hover:bg-gray-50">
                Cancel
              </button>
              <button
                onClick={handlePreview}
                disabled={!file || loading}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50"
              >
                {loading ? "Reading file..." : "Preview"}
              </button>
            </>
          )}

          {preview && !result && (
            <>
              <button
                onClick={reset}
                disabled={loading}
                className="px-4 py-2 rounded-lg border hover:bg-gray-50"
              >
                Choose another file
              </button>
              <button
                onClick={handleConfirm}
                disabled={toImport === 0 || loading}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50"
              >
                {loading
                  ? "Importing..."
                  : `Confirm import (${preview.summary.create} new, ${preview.summary.update} update)`}
              </button>
            </>
          )}

          {result && (
            <>
              <button onClick={reset} className="px-4 py-2 rounded-lg border hover:bg-gray-50">
                Import another file
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground"
              >
                Done
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
