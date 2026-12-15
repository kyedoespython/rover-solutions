// Small fetch wrapper around the Flask JSON API under /api.
export type FlashCategory = "success" | "error";

export type SessionUser = {
  username: string;
  email: string;
};

export type SessionResponse = {
  authenticated: boolean;
  // True when the account has confirmed its email with a one-time code.
  verified?: boolean;
  // ISO timestamp of when the account verified its email, if recorded.
  authenticated_at?: string | null;
  user: SessionUser | null;
};

// Shape of every JSON response returned by the POST endpoints.
export type ApiResponse = {
  ok: boolean;
  message?: string;
  category?: FlashCategory;
  errors?: string[];
  redirect?: string;
  // Voice transcription result.
  transcript?: string;
  // Voice recording save result.
  recording_id?: string | null;
  // When an auth code was sent: its exact expiry (ISO 8601) and lifetime.
  auth_code_expires_at?: string;
  auth_code_expires_in?: number;
  // Build AI action result.
  output?: string;
  duration_ms?: number;
  // Notes save result.
  note?: {
    note_id: string;
    note_title: string;
    note_description: string | null;
    note_content: string | null;
    note_author: string | null;
    note_created_at: string | null;
    note_edited_at: string | null;
  };
  // Build file save result.
  build?: {
    build_id: string;
    build_name: string;
    build_description: string | null;
    build_markdown: string;
    build_created_at: string | null;
    build_updated_at: string | null;
  };
};

type Sent = { status: number; data: ApiResponse | null };

const UNEXPECTED_RESPONSE = "The server returned an unexpected response. Please try again.";
const FORM_TYPE = "application/x-www-form-urlencoded";

// Cached CSRF token; null means "not fetched yet" (or the session expired).
let csrfToken: string | null = null;

async function getCsrfToken(): Promise<string> {
  // Reuse the token for the lifetime of the page to avoid an extra request per form.
  if (csrfToken) {
    return csrfToken;
  }

  const response = await fetch("/api/csrf", {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error("Could not start a secure session. Please refresh and try again.");
  }

  const data = (await response.json()) as { csrf_token: string };
  csrfToken = data.csrf_token;
  return csrfToken;
}

// Flask-WTF expects classic form encoding, so send URL-encoded key/value pairs.
function formBody(values: Record<string, string>): URLSearchParams {
  const body = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => body.append(key, value));
  return body;
}

async function send(
  method: string,
  path: string,
  token: string,
  body?: BodyInit,
  contentType?: string,
): Promise<Sent> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-CSRFToken": token,
  };
  if (contentType) {
    headers["Content-Type"] = contentType;
  }

  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers,
    body,
  });

  // Non-JSON error pages are normalised to null.
  const data = (await response.json().catch(() => null)) as ApiResponse | null;
  return { status: response.status, data };
}

function isCsrfFailure(status: number, data: ApiResponse | null): boolean {
  // The backend reports an expired/invalid token as a 400 with a matching message.
  return (
    status === 400 &&
    Boolean(data?.errors?.some((error) => /csrf|session expired/i.test(error)))
  );
}

// Run a request, retrying once with a fresh token if the session expired.
async function withCsrfRetry<T extends Sent>(run: (token: string) => Promise<T>): Promise<T> {
  let result = await run(await getCsrfToken());

  if (isCsrfFailure(result.status, result.data)) {
    csrfToken = null;
    result = await run(await getCsrfToken());
  }

  return result;
}

function unexpected(): ApiResponse {
  return { ok: false, errors: [UNEXPECTED_RESPONSE] };
}

export async function postForm(
  path: string,
  values: Record<string, string>,
): Promise<ApiResponse> {
  const result = await withCsrfRetry((token) =>
    send("POST", path, token, formBody(values), FORM_TYPE),
  );
  return result.data ?? unexpected();
}

export async function postFormData(
  path: string,
  formData: FormData,
): Promise<ApiResponse> {
  const result = await withCsrfRetry((token) => send("POST", path, token, formData));
  return result.data ?? unexpected();
}

// GET a JSON endpoint, returning null when it fails or is not JSON.
export async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(path, {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function deleteJson(path: string): Promise<ApiResponse | null> {
  const result = await withCsrfRetry((token) => send("DELETE", path, token));
  return result.data;
}

// PATCH a JSON endpoint with the CSRF token, retrying once if it expired.
export async function patchForm(
  path: string,
  values: Record<string, string>,
): Promise<ApiResponse> {
  const result = await withCsrfRetry((token) =>
    send("PATCH", path, token, formBody(values), FORM_TYPE),
  );
  return result.data ?? unexpected();
}

export async function fetchSession(): Promise<SessionResponse> {
  // Called on load and after login/logout to keep the UI's user in sync.
  const response = await fetch("/api/session", {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error("Could not load your session.");
  }

  return (await response.json()) as SessionResponse;
}
