// Festre Bot / Pipelines Kaggle search: text or pasted dataset link search with
// a compact result list and a one-click "Use" import trigger.
import { useState, type SubmitEvent } from "react";

import { useFlash } from "../../contexts/flash";
import { postForm, type ApiResponse } from "../../lib/api";

// Compact Kaggle dataset record shared by search results and the import flow.
export type KaggleDataset = {
  // Kaggle "owner/dataset" ref, e.g. "uciml/iris".
  ref: string;
  // Human-readable dataset title.
  title: string;
  // Short description of the dataset.
  subtitle: string;
  // Dataset owner name.
  owner: string;
  // Size in bytes (from Kaggle's totalBytes), or 0 when unknown.
  size_bytes: number;
  // Lifetime download count from Kaggle.
  download_count: number;
  // ISO-ish last-updated timestamp string.
  last_updated: string;
  // Kaggle dataset page URL.
  url: string;
  // License name, when Kaggle reports one.
  license?: string;
};

// Shape of the /api/pipelines/kaggle/search response, including the optional
// datasets array. Errors ride along as the common ApiResponse `errors` field.
type KaggleSearchResponse = ApiResponse & {
  datasets?: KaggleDataset[];
};

// Props for the search box: onSelect fires when the user picks a dataset to use.
type KaggleSearchProps = {
  // Called with the selected dataset; the parent triggers the import.
  onSelect: (dataset: KaggleDataset) => void | Promise<void>;
  // Ref currently being imported, so its button can show progress.
  activeRef?: string | null;
  disabled?: boolean;
  hint?: string;
};

// Format a byte count as a compact human string (B / KB / MB / GB).
function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) {
    return "size unknown";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

// Format a number for compact display (1.2K / 3.4M downloads).
function formatCount(value: number): string {
  if (!value) {
    return "0";
  }
  return new Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function formatUpdated(value: string): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

// Kaggle search box: user types a search term or pastes a
// "kaggle.com/datasets/owner/dataset" link; results list datasets for a choice.
export function KaggleSearch({
  onSelect,
  activeRef,
  disabled,
  hint,
}: KaggleSearchProps) {
  const { pushFlash } = useFlash();
  // Search term, or a pasted dataset link/ref; kept in local state.
  const [query, setQuery] = useState("");
  // Last successful search results; null while still loading / on failure.
  const [results, setResults] = useState<KaggleDataset[] | null>(null);
  const [searching, setSearching] = useState(false);

  // Run a search against /api/pipelines/kaggle/search and store the datasets.
  // The backend resolves pasted refs/links directly, so text and links share one path.
  async function search(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = query.trim();
    if (!text || searching || disabled) {
      return;
    }

    setSearching(true);
    try {
      const response = (await postForm("/api/pipelines/kaggle/search", {
        query: text,
      })) as KaggleSearchResponse;

      if (response.ok) {
        setResults(response.datasets ?? []);
      } else {
        const errors = response.errors ?? ["Kaggle search failed."];
        errors.forEach((error) => pushFlash(error, "error"));
      }
    } catch {
      pushFlash("Kaggle search failed. Please try again.", "error");
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-2">
      <form onSubmit={search} className="flex gap-2">
        <input
          type="search"
          aria-label="Search Kaggle datasets or paste a dataset link"
          placeholder="Search Kaggle, or paste kaggle.com/datasets/owner/dataset"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          disabled={disabled || searching}
          maxLength={300}
          className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-black placeholder:text-gray-400 outline-none transition-colors focus:border-gray-400 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={disabled || searching || !query.trim()}
          className="rounded-lg border-0 bg-black px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {/* Optional hint about import limits, e.g. for the Bot panel. */}
      {hint && <p className="text-[11px] text-gray-400">{hint}</p>}

      {/* Results list: shown only when at least one dataset came back. */}
      {results &&
        (results.length > 0 ? (
          <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {results.map((dataset) => {
              const importing = activeRef === dataset.ref;
              return (
                <li
                  key={dataset.ref}
                  className="rounded-lg border border-gray-200 p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-black">
                        {dataset.title}
                      </p>
                      <p className="truncate text-[11px] text-gray-500">
                        {dataset.owner} · {dataset.ref}
                      </p>
                      {dataset.subtitle && (
                        <p className="mt-0.5 text-[11px] leading-normal text-gray-500">
                          {dataset.subtitle}
                        </p>
                      )}
                      <p className="mt-1 text-[10px] text-gray-400">
                        {formatBytes(dataset.size_bytes)} ·{" "}
                        {formatCount(dataset.download_count)} downloads
                        {formatUpdated(dataset.last_updated)
                          ? ` · updated ${formatUpdated(dataset.last_updated)}`
                          : ""}
                        {dataset.license ? ` · ${dataset.license}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSelect(dataset)}
                      disabled={disabled || importing}
                      className="shrink-0 rounded-lg border border-black px-2.5 py-1.5 text-[11px] font-semibold text-black transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {importing ? "Importing…" : "Use"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-gray-500">
            No public datasets matched that search.
          </p>
        ))}
    </div>
  );
}
