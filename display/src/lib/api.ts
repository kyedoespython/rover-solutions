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
  // Festre Bot results.
  reply?: string;
  file_path?: string;
  file_name?: string;
  file_type?: string;
  size_mb?: number;
};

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

async function sendForm(
  path: string,
  values: Record<string, string>,
  token: string,
): Promise<{ status: number; data: ApiResponse | null }> {
  // Flask-WTF expects classic form encoding, so send URL-encoded key/value pairs.
  const body = new URLSearchParams();

  Object.entries(values).forEach(([key, value]) => {
    body.append(key, value);
  });

  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "X-CSRFToken": token,
    },
    body,
  });

  // Non-JSON error pages are normalised to null by the catch.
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

export async function postForm(
  path: string,
  values: Record<string, string>,
): Promise<ApiResponse> {
  let token = await getCsrfToken();
  let result = await sendForm(path, values, token);

  // The session may have expired while the tab was open. Fetch a fresh token
  // and retry once so the user does not lose their submission.
  if (isCsrfFailure(result.status, result.data)) {
    csrfToken = null;
    token = await getCsrfToken();
    result = await sendForm(path, values, token);
  }

  if (!result.data) {
    return {
      ok: false,
      errors: ["The server returned an unexpected response. Please try again."],
    };
  }

  return result.data;
}

async function sendFormData(
  path: string,
  formData: FormData,
  token: string,
): Promise<{ status: number; data: ApiResponse | null }> {
  // Multipart upload: the browser sets the Content-Type (with boundary), so it
  // must not be set manually here.
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "X-CSRFToken": token,
    },
    body: formData,
  });

  const data = (await response.json().catch(() => null)) as ApiResponse | null;
  return { status: response.status, data };
}

export async function postFormData(
  path: string,
  formData: FormData,
): Promise<ApiResponse> {
  let token = await getCsrfToken();
  let result = await sendFormData(path, formData, token);

  if (isCsrfFailure(result.status, result.data)) {
    csrfToken = null;
    token = await getCsrfToken();
    result = await sendFormData(path, formData, token);
  }

  if (!result.data) {
    return {
      ok: false,
      errors: ["The server returned an unexpected response. Please try again."],
    };
  }

  return result.data;
}

// A binary download returned by a POST endpoint (used for Kaggle imports).
export type BlobResponse =
  | { ok: true; blob: Blob; filename: string }
  | { ok: false; errors: string[] };

function filenameFromDisposition(header: string | null): string | null {
  if (!header) {
    return null;
  }
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1]);
    } catch {
      // Fall through to the plain filename form.
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}

async function sendFormBlob(
  path: string,
  values: Record<string, string>,
  token: string,
): Promise<{
  status: number;
  data: ApiResponse | null;
  blob?: Blob;
  filename?: string;
}> {
  const body = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    body.append(key, value);
  });

  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      Accept: "application/json, application/octet-stream",
      "Content-Type": "application/x-www-form-urlencoded",
      "X-CSRFToken": token,
    },
    body,
  });

  const contentType = response.headers.get("content-type") ?? "";
  const disposition = response.headers.get("content-disposition");
  const isAttachment = /attachment/i.test(disposition ?? "");
  if (response.ok && (isAttachment || !contentType.includes("application/json"))) {
    return {
      status: response.status,
      data: { ok: true },
      blob: await response.blob(),
      filename:
        filenameFromDisposition(disposition) ?? "dataset.csv",
    };
  }

  const data = (await response.json().catch(() => null)) as ApiResponse | null;
  return { status: response.status, data };
}

// POST form values and download the binary response, retrying once if the
// CSRF token expired. Errors come back as a normal ApiResponse shape.
export async function postFormBlob(
  path: string,
  values: Record<string, string>,
): Promise<BlobResponse> {
  let token = await getCsrfToken();
  let result = await sendFormBlob(path, values, token);

  if (isCsrfFailure(result.status, result.data)) {
    csrfToken = null;
    token = await getCsrfToken();
    result = await sendFormBlob(path, values, token);
  }

  if (result.blob) {
    return {
      ok: true,
      blob: result.blob,
      filename: result.filename ?? "dataset.csv",
    };
  }

  const errors =
    result.data?.errors ??
    ["The server returned an unexpected response. Please try again."];
  return { ok: false, errors };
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

async function sendDelete(
  path: string,
  token: string,
): Promise<{ status: number; data: ApiResponse | null }> {
  const response = await fetch(path, {
    method: "DELETE",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "X-CSRFToken": token,
    },
  });

  const data = (await response.json().catch(() => null)) as ApiResponse | null;
  return { status: response.status, data };
}

export async function deleteJson(path: string): Promise<ApiResponse | null> {
  let token = await getCsrfToken();
  let result = await sendDelete(path, token);

  if (isCsrfFailure(result.status, result.data)) {
    csrfToken = null;
    token = await getCsrfToken();
    result = await sendDelete(path, token);
  }

  return result.data;
}

async function sendPatch(
  path: string,
  values: Record<string, string>,
  token: string,
): Promise<{ status: number; data: ApiResponse | null }> {
  const body = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    body.append(key, value);
  });

  const response = await fetch(path, {
    method: "PATCH",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "X-CSRFToken": token,
    },
    body,
  });

  const data = (await response.json().catch(() => null)) as ApiResponse | null;
  return { status: response.status, data };
}

// PATCH a JSON endpoint with the CSRF token, retrying once if it expired.
export async function patchForm(
  path: string,
  values: Record<string, string>,
): Promise<ApiResponse> {
  let token = await getCsrfToken();
  let result = await sendPatch(path, values, token);

  if (isCsrfFailure(result.status, result.data)) {
    csrfToken = null;
    token = await getCsrfToken();
    result = await sendPatch(path, values, token);
  }

  if (!result.data) {
    return {
      ok: false,
      errors: ["The server returned an unexpected response. Please try again."],
    };
  }

  return result.data;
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
