import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { Chart } from "frappe-charts";
import "frappe-charts/dist/frappe-charts.min.css";

import { useAuth } from "../../contexts/auth";
import { useFlash } from "../../contexts/flash";
import {
  postFormBlob,
  postFormData,
  type ApiResponse,
} from "../../lib/api";
import { KaggleSearch, type KaggleDataset } from "../kaggle/KaggleSearch";
import {
  audioFilename,
  fetchRecordingAudio,
  fetchRecordings,
  formatSeconds,
  formatUploadedAt,
  recordingTitle,
  type Recording,
} from "../voice/recordingData";

type SchemaColumn = { name: string; type: string };

type SchemaResponse = ApiResponse & {
  columns?: SchemaColumn[];
  row_count?: number;
};

type TransformResponse = ApiResponse & {
  sql?: string;
  summary?: string;
  result?: string;
};

type QueryResponse = ApiResponse & {
  columns?: string[];
  rows?: unknown[][];
  row_count?: number;
  truncated?: boolean;
};

// What the UI keeps after a transcription: enough to render the JSON box and
// to hand the raw text to the transform step later.
type LoadedTranscription = {
  recording_id: string;
  recording_title: string | null;
  generated_at: string;
  transcript: string;
};

type TransformMode = "sql_summary" | "sql" | "summary";
type ChartKind = "bar" | "line" | "area" | "pie";

const primaryButtonClass =
  "rounded-lg border-0 bg-black px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass =
  "rounded-lg border border-black px-3 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50";
const selectClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-black outline-none transition-colors focus:border-gray-400 disabled:cursor-not-allowed disabled:opacity-50";
const codeBoxClass =
  "max-h-44 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-gray-50 p-3 font-mono text-xs leading-relaxed text-gray-700";
const headingClass = "text-sm font-semibold text-black";

// Allowed dataset types, kept in sync with DATASET_FORMATS in
// main/src/routes/pipelines/pipelines_route.py (and AGENTS.md).
const DATASET_EXTENSIONS = [".csv", ".xlsx", ".xls", ".json"];

// Flatten a raw cell value into display text for the results table.
function formatCell(value: unknown): string {
  if (value == null) {
    return "—";
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

// Turn query rows into Frappe's {labels, datasets} shape: the first column
// labels the axis, every numeric column becomes a dataset. Returns null when
// there is nothing plottable.
function buildChartData(
  columns: string[],
  rows: unknown[][],
): { labels: string[]; datasets: { name: string; values: (number | null)[] }[] } | null {
  if (columns.length < 2 || rows.length === 0) {
    return null;
  }

  const numericColumns: number[] = [];
  for (let index = 1; index < columns.length; index += 1) {
    const usable = rows.some(
      (row) => row[index] != null && row[index] !== "",
    );
    const allNumeric = rows.every(
      (row) =>
        row[index] == null ||
        row[index] === "" ||
        Number.isFinite(Number(row[index])),
    );
    if (usable && allNumeric) {
      numericColumns.push(index);
    }
  }
  if (numericColumns.length === 0) {
    return null;
  }

  return {
    labels: rows.map((row) => String(row[0] ?? "")),
    datasets: numericColumns.map((index) => ({
      name: columns[index],
      values: rows.map((row) => {
        const value = row[index];
        return value == null || value === "" ? null : Number(value);
      }),
    })),
  };
}

export function PipelinesPanel() {
  const { user } = useAuth();
  const { pushFlash } = useFlash();

  // Step 1: pick a recording and load its transcription as JSON.
  const [recordings, setRecordings] = useState<Recording[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcription, setTranscription] =
    useState<LoadedTranscription | null>(null);

  // Step 2: attach a dataset and read its shape.
  const [dataset, setDataset] = useState<File | null>(null);
  const [schema, setSchema] = useState<SchemaResponse | null>(null);
  const [readingDataset, setReadingDataset] = useState(false);
  const [kaggleOpen, setKaggleOpen] = useState(false);
  const [kaggleImporting, setKaggleImporting] = useState<string | null>(null);

  // Step 3: transform, then run.
  const [mode, setMode] = useState<TransformMode>("sql_summary");
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<{
    sql: string;
    summary: string;
    result: string;
  } | null>(null);
  const [running, setRunning] = useState(false);
  const [queryResult, setQueryResult] = useState<QueryResponse | null>(null);
  const [chartKind, setChartKind] = useState<ChartKind>("bar");

  // Monotonic request ids so an older fetch can never overwrite newer data.
  const recordingsRequestRef = useRef(0);
  const chartRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load the account's recordings once the user is known.
  useEffect(() => {
    if (!user) {
      return;
    }

    let cancelled = false;
    const request = ++recordingsRequestRef.current;

    void fetchRecordings().then((rows) => {
      if (cancelled || request !== recordingsRequestRef.current) {
        return;
      }
      if (rows === null) {
        pushFlash("Unable to load your recordings.", "error");
        setRecordings((current) => current ?? []);
        return;
      }
      setRecordings(rows);
      setSelectedId((current) =>
        current && rows.some((row) => row.voice_id === current)
          ? current
          : (rows[0]?.voice_id ?? null),
      );
    });

    return () => {
      cancelled = true;
    };
  }, [user, pushFlash]);

  const selected = user
    ? (recordings ?? []).find((row) => row.voice_id === selectedId)
    : undefined;

  const transcriptionJson = transcription
    ? JSON.stringify(transcription, null, 2)
    : "";

  const chartData = useMemo(
    () =>
      queryResult?.columns && queryResult.rows
        ? buildChartData(queryResult.columns, queryResult.rows)
        : null,
    [queryResult],
  );

  // Frappe charts own their DOM, so rebuild the chart whenever the result or
  // the chosen chart type changes, and destroy it on unmount.
  useEffect(() => {
    const container = chartRef.current;
    if (!container) {
      return;
    }
    container.replaceChildren();
    if (!chartData) {
      return;
    }

    const chart = new Chart(container, {
      data: chartData,
      // A pie needs non-negative values, and only the first series fits.
      type:
        chartKind === "pie" &&
        chartData.datasets.some((set) =>
          set.values.some((value) => (value ?? 0) < 0),
        )
          ? "bar"
          : chartKind,
      title: "Query result",
      height: 280,
      axisOptions: { xIsSeries: true },
      barOptions: { horizontal: false, stacked: false },
      lineOptions: { dotSize: 6, regionFill: 1 },
    });
    return () => chart.destroy();
  }, [chartData, chartKind]);

  // Step 1: transcription of the selected recording, wrapped as JSON.
  async function loadTranscription() {
    if (!selected || !user) {
      return;
    }

    setTranscribing(true);
    try {
      // Signed links expire, so a fresh one is signed if the load fails.
      const audio = await fetchRecordingAudio(
        selected,
        (recordingId, url) => {
          setRecordings((rows) =>
            (rows ?? []).map((row) =>
              row.voice_id === recordingId
                ? { ...row, audio_url: url }
                : row,
            ),
          );
        },
      );
      if (!audio) {
        pushFlash(
          "Unable to load that recording's audio. Please try again.",
          "error",
        );
        return;
      }

      const formData = new FormData();
      formData.append("audio", audio, audioFilename(selected));
      const result = await postFormData("/api/voice/transcribe", formData);
      if (!result.ok) {
        const errors = result.errors ?? ["Transcription failed."];
        errors.forEach((error) => pushFlash(error, "error"));
        return;
      }

      setTranscription({
        recording_id: selected.voice_id,
        recording_title: selected.voice_title,
        generated_at: new Date().toISOString(),
        transcript: result.transcript ?? "",
      });
      // A new transcription makes any previous SQL stale.
      setGenerated(null);
      setQueryResult(null);
      pushFlash("Transcription loaded.", "success");
    } catch {
      pushFlash("Transcription failed. Please try again.", "error");
    } finally {
      setTranscribing(false);
    }
  }

  // Step 2: read a dataset (from disk or Kaggle) and show its columns.
  async function applyDataset(file: File): Promise<SchemaResponse | null> {
    setDataset(file);
    setSchema(null);
    setGenerated(null);
    setQueryResult(null);
    setReadingDataset(true);
    try {
      const formData = new FormData();
      formData.append("dataset", file);
      const result = (await postFormData(
        "/api/pipelines/schema",
        formData,
      )) as SchemaResponse;

      if (result.ok) {
        setSchema(result);
        return result;
      }

      const errors = result.errors ?? ["Unable to read that dataset."];
      errors.forEach((error) => pushFlash(error, "error"));
      setDataset(null);
      return null;
    } catch {
      pushFlash("Unable to read that dataset. Please try again.", "error");
      setDataset(null);
      return null;
    } finally {
      setReadingDataset(false);
    }
  }

  async function handleDatasetPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset so picking the same file again still fires onChange.
    event.target.value = "";
    if (!file) {
      return;
    }

    const dot = file.name.lastIndexOf(".");
    const extension = dot === -1 ? "" : file.name.slice(dot).toLowerCase();
    if (!DATASET_EXTENSIONS.includes(extension)) {
      pushFlash("Upload a CSV, Excel (.xlsx/.xls) or JSON file.", "error");
      return;
    }

    const result = await applyDataset(file);
    if (result) {
      pushFlash(`Dataset ready: ${result.row_count} rows.`, "success");
    }
  }

  // Download one file from a Kaggle dataset and feed it into the same schema
  // step as a local upload.
  async function importKaggleDataset(item: KaggleDataset) {
    if (!user || kaggleImporting) {
      return;
    }

    setKaggleImporting(item.ref);
    try {
      const result = await postFormBlob("/api/pipelines/kaggle/import", {
        ref: item.ref,
      });

      if (!result.ok) {
        result.errors.forEach((error) => pushFlash(error, "error"));
        return;
      }

      const dot = result.filename.lastIndexOf(".");
      const extension =
        dot === -1 ? "" : result.filename.slice(dot).toLowerCase();
      if (!DATASET_EXTENSIONS.includes(extension)) {
        pushFlash(
          "Kaggle returned a file Pipelines cannot read. Try another dataset.",
          "error",
        );
        return;
      }

      const file = new File([result.blob], result.filename, {
        type: result.blob.type || "application/octet-stream",
      });
      const parsed = await applyDataset(file);
      if (parsed) {
        setKaggleOpen(false);
        pushFlash(
          `Imported ${result.filename} from Kaggle: ${parsed.row_count} rows.`,
          "success",
        );
      }
    } catch {
      pushFlash("The Kaggle import failed. Please try again.", "error");
    } finally {
      setKaggleImporting(null);
    }
  }

  // Step 3a: turn the transcription into SQL (and/or explanations).
  async function transform() {
    if (!dataset || !transcription || !user) {
      return;
    }

    setGenerating(true);
    setQueryResult(null);
    try {
      const formData = new FormData();
      formData.append("dataset", dataset);
      formData.append("transcript", transcription.transcript);
      formData.append("mode", mode);
      const result = (await postFormData(
        "/api/pipelines/transform",
        formData,
      )) as TransformResponse;

      if (result.ok) {
        setGenerated({
          sql: (result.sql ?? "").trim(),
          summary: result.summary ?? "",
          result: result.result ?? "",
        });
        pushFlash("Transform complete.", "success");
      } else {
        const errors = result.errors ?? ["The transform failed."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("The transform failed. Please try again.", "error");
    } finally {
      setGenerating(false);
    }
  }

  // Step 3b: run the generated SQL against the dataset in Python.
  async function runQuery() {
    if (!dataset || !generated?.sql) {
      return;
    }

    setRunning(true);
    try {
      const formData = new FormData();
      formData.append("dataset", dataset);
      formData.append("sql", generated.sql);
      const result = (await postFormData(
        "/api/pipelines/query",
        formData,
      )) as QueryResponse;

      if (result.ok) {
        setQueryResult(result);
        pushFlash("Query complete.", "success");
      } else {
        const errors = result.errors ?? ["The query failed."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("The query failed. Please try again.", "error");
    } finally {
      setRunning(false);
    }
  }

  async function copySql() {
    if (!generated?.sql) {
      return;
    }
    try {
      await navigator.clipboard.writeText(generated.sql);
      pushFlash("SQL copied.", "success");
    } catch {
      pushFlash("Could not copy the SQL.", "error");
    }
  }

  // Export the result rows as CSV so they can plug back into a dataset.
  function downloadResults() {
    if (!queryResult?.columns || !queryResult.rows) {
      return;
    }
    const escape = (value: unknown): string => {
      const text = value == null ? "" : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const csv = [
      queryResult.columns.map(escape).join(","),
      ...queryResult.rows.map((row) => row.map(escape).join(",")),
    ].join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "pipeline-result.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  if (!user) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-sm text-gray-500">Sign in to use Pipelines.</p>
        <p className="text-xs text-gray-400">
          Load a recording's transcription, attach a dataset, then turn it
          into SQL and chart the result.
        </p>
      </div>
    );
  }

  const transformHint = !transcription
    ? "Load a transcription first."
    : !dataset
      ? "Attach a dataset first."
      : "Ready to transform.";

  return (
    <div className="flex h-full min-h-[420px] flex-col overflow-y-auto text-left">
      {/* Controls stay pinned while the boxes below scroll underneath. */}
      <header className="sticky top-0 z-20 space-y-3 border-b border-black/10 bg-white px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-black">Pipelines</h2>
          {schema && dataset && (
            <span className="text-xs text-gray-500">
              {dataset.name} · {schema.row_count} rows
            </span>
          )}
        </div>

        <p className="text-xs text-gray-500">
          Load a transcription, attach a dataset, transform it into SQL, then
          run it and chart the result.
        </p>

        {/* Step 1: recording -> transcription. */}
        <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
            Recording
            <select
              className={selectClass}
              value={selectedId ?? ""}
              disabled={!recordings?.length}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {recordings?.length ? (
                recordings.map((recording) => (
                  <option key={recording.voice_id} value={recording.voice_id}>
                    {recordingTitle(recording)}
                  </option>
                ))
              ) : (
                <option value="">
                  {recordings === null
                    ? "Loading recordings…"
                    : "No recordings yet"}
                </option>
              )}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void loadTranscription()}
            disabled={transcribing || !selected}
            className={primaryButtonClass}
          >
            {transcribing ? "Transcribing…" : "Load transcription"}
          </button>
        </div>

        {selected && (
          <p className="text-[11px] text-gray-400">
            {selected.voice_recording_length_seconds != null
              ? formatSeconds(selected.voice_recording_length_seconds)
              : "length unknown"}
            {selected.uploaded_at
              ? ` · ${formatUploadedAt(selected.uploaded_at)}`
              : ""}
          </p>
        )}

        {/* Step 2: dataset upload, Kaggle search, and the dataset's shape. */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-medium text-gray-600">
            <label htmlFor="pipelines-dataset">
              Dataset (CSV / Excel / JSON)
            </label>
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white p-2">
              <button
                type="button"
                onClick={() => setKaggleOpen((open) => !open)}
                disabled={readingDataset || Boolean(kaggleImporting)}
                className="shrink-0 rounded-md border border-black px-2.5 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {kaggleOpen ? "Hide Kaggle" : "Kaggle datasets"}
              </button>
              <input
                ref={fileInputRef}
                id="pipelines-dataset"
                type="file"
                accept={DATASET_EXTENSIONS.join(",")}
                onChange={(event) => void handleDatasetPick(event)}
                disabled={readingDataset || Boolean(kaggleImporting)}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={readingDataset || Boolean(kaggleImporting)}
                className="shrink-0 rounded-md border-0 bg-black px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Choose file
              </button>
              <span className="min-w-0 flex-1 truncate text-xs font-normal text-gray-500">
                {dataset ? dataset.name : "No file chosen"}
              </span>
            </div>
          </div>
        </div>

        {kaggleOpen && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <KaggleSearch
              onSelect={importKaggleDataset}
              activeRef={kaggleImporting}
              disabled={readingDataset || Boolean(kaggleImporting)}
              hint="Public datasets are downloaded on the server. The largest supported file (up to 15 MB) is attached to Pipelines."
            />
          </div>
        )}

        {readingDataset && (
          <p className="text-xs text-gray-500">Reading dataset…</p>
        )}

        {schema && (
          <div className="flex flex-wrap gap-1.5">
            {(schema.columns ?? []).map((column) => (
              <span
                key={column.name}
                className="rounded-full border border-gray-200 px-2 py-0.5 text-[11px] text-gray-600"
              >
                {column.name} · {column.type}
              </span>
            ))}
          </div>
        )}
      </header>

      {/* JSON transcription in a small box. */}
      <section className="shrink-0 px-4 py-4 sm:px-6">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <h3 className={headingClass}>Transcription (JSON)</h3>
          {transcription && (
            <span className="text-[11px] text-gray-400">
              {new Date(transcription.generated_at).toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </span>
          )}
        </div>
        {transcription ? (
          <pre className={codeBoxClass}>{transcriptionJson}</pre>
        ) : (
          <p className="rounded-lg border border-dashed border-gray-200 p-3 text-xs text-gray-400">
            Pick a recording above and load its transcription to see the JSON
            here.
          </p>
        )}
      </section>

      {/* Generated SQL plus the plain-English explanation. */}
      {generated && (
        <section className="shrink-0 space-y-3 border-t border-black/10 px-4 py-4 sm:px-6">
          {generated.sql ? (
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <h3 className={headingClass}>Generated SQL</h3>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void copySql()}
                    className={secondaryButtonClass}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => void runQuery()}
                    disabled={
                      running ||
                      readingDataset ||
                      Boolean(kaggleImporting) ||
                      !dataset
                    }
                    className={primaryButtonClass}
                  >
                    {running ? "Running…" : "Run query"}
                  </button>
                </div>
              </div>
              <pre className={codeBoxClass}>{generated.sql}</pre>
            </div>
          ) : (
            <p className="text-xs text-gray-500">
              No SQL was produced in this mode.
            </p>
          )}

          {generated.summary && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                What the statement does
              </h4>
              <p className="mt-1 text-sm leading-normal text-gray-700">
                {generated.summary}
              </p>
            </div>
          )}

          {generated.result && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                What the result will be
              </h4>
              <p className="mt-1 text-sm leading-normal text-gray-700">
                {generated.result}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Query result table and Frappe chart. */}
      {queryResult && (
        <section className="shrink-0 space-y-3 border-t border-black/10 px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={headingClass}>
              Result · {queryResult.row_count ?? 0}{" "}
              {(queryResult.row_count ?? 0) === 1 ? "row" : "rows"}
              {queryResult.truncated ? " (truncated)" : ""}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={downloadResults}
                className={secondaryButtonClass}
              >
                Download CSV
              </button>
              <select
                aria-label="Chart type"
                className="w-auto rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-black outline-none focus:border-gray-400"
                value={chartKind}
                onChange={(event) =>
                  setChartKind(event.target.value as ChartKind)
                }
              >
                <option value="bar">Bar chart</option>
                <option value="line">Line chart</option>
                <option value="area">Area chart</option>
                <option value="pie">Pie chart</option>
              </select>
            </div>
          </div>

          {(queryResult.rows?.length ?? 0) > 0 &&
          (queryResult.columns?.length ?? 0) > 0 ? (
            <div className="max-h-56 overflow-auto rounded-lg border border-gray-200">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-gray-50">
                  <tr>
                    {(queryResult.columns ?? []).map((column) => (
                      <th
                        key={column}
                        className="whitespace-nowrap border-b border-gray-200 px-3 py-2 text-left font-semibold text-black"
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(queryResult.rows ?? []).map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-b border-gray-100">
                      {row.map((cell, cellIndex) => (
                        <td
                          key={cellIndex}
                          className="whitespace-nowrap px-3 py-1.5 text-gray-700"
                        >
                          {formatCell(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-gray-500">
              The query returned no rows.
            </p>
          )}

          {chartData ? (
            <div ref={chartRef} className="min-h-[280px] rounded-lg border border-gray-200 p-2" />
          ) : (
            <p className="text-xs text-gray-400">
              No numeric column to chart in this result.
            </p>
          )}
        </section>
      )}

      {/* Option menu, pinned to the bottom of the panel. */}
      <div className="sticky bottom-0 z-20 mt-auto border-t border-black/10 bg-white px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
            Transform into
            <select
              className={`${selectClass} w-auto min-w-44`}
              value={mode}
              onChange={(event) => setMode(event.target.value as TransformMode)}
            >
              <option value="sql_summary">SQL + summary</option>
              <option value="sql">SQL only</option>
              <option value="summary">Summary only</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => void transform()}
            disabled={
              generating ||
              readingDataset ||
              Boolean(kaggleImporting) ||
              !transcription ||
              !dataset
            }
            className={primaryButtonClass}
          >
            {generating ? "Transforming…" : "Transform"}
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-gray-400">{transformHint}</p>
      </div>
    </div>
  );
}
