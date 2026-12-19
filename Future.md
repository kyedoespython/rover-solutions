# Future Work & Notes

This file records what the voice/Whisper work added and what is deliberately
left for later.

---

## Voice / Whisper integration (added)

### Backend

New `voice` blueprint:

- `main/src/routes/voice/voice_route.py`
  - `POST /api/voice/upload` - internal recorder save endpoint: compresses the
    recorded `.wav` / `.mp3` payload with FFmpeg, stores it in the private
    `Festre Audio Files` bucket, and writes the object path to
    `Festre Voice.voice_file_path`. Signed in, 10 saves per day. There is no
    file-upload UI.
  - `GET /api/voice/storage` - returns how much of the account's free allowance
    is used, in MB (50 MB by default, `VOICE_STORAGE_QUOTA_MB`).
  - `POST /api/voice/transcribe` - streams the audio multipart payload to Groq's
    Whisper API and returns the transcript. Signed in, 10 per minute.
  - `GET /api/voice/recordings` - lists the account's `Festre Voice` rows,
    newest first by `uploaded_at`, each with a signed playback URL.
  - `GET /api/voice/recordings/<voice_id>/url` - returns a fresh signed URL for
    one recording when a previously issued link has expired.
  - `DELETE /api/voice/recordings/<voice_id>` - deletes the row and the stored
    audio object.
- `main/src/routes/__init__.py` and `main/__init__.py` — register `voice_bp`.
- Requires the `GROQ_API_KEY` environment variable.
- Added `groq==1.7.0` to `requirements.txt` and `requirements-container.txt`.
- The runtime Docker image installs FFmpeg (and ffprobe).

### Frontend

- `display/src/components/voice/VoicePanel.tsx` — the "Festre Voice" UI:
  a microphone toggle (grows and turns blue while recording), a top action bar
  with stop, play/pause, download `.wav`, save, transcribe, and delete/discard,
  a live "used / free MB" storage bar, and a **Saved recordings** list that
  plays from signed URLs and can rename/delete stored recordings. Recordings
  auto-save on stop; the audio file upload UI was removed.
- `display/src/components/voice/MicrophoneAccessDialog.tsx` — in-app microphone
  permission dialog shown before the browser prompt (focus-trapped, Escape to
  dismiss).
- `display/src/components/voice/audioUtils.ts` — decode recordings and encode a
  16-bit PCM WAV file.
- `display/src/lib/api.ts` — shared form/form-data POST, PATCH, DELETE and JSON
  helpers with CSRF retry.
- `display/src/pages/home/HomePage.tsx` — landing hero with the main heading and
  a **Begin your journey** button linking to `/tools`.
- `display/src/pages/tools/ToolsPage.tsx` — full-viewport white workspace whose
  sidebar switches between Festre Voice, Transcribe, Build, and Notes; the page
  itself never scrolls and only the active tool panel scrolls internally.
- `display/src/pages/contact/ContactPage.tsx` — standalone contact page.
- `display/src/pages/help/HelpPage.tsx` — sectioned Help guide for the tools,
  World dashboard, and account pages.

---

## Voice storage (live)

Uploads are stored in the **private** `Festre Audio Files` bucket (5 MB per
file, `audio/wav` and `audio/mp3`) under `<user_id>/<uuid>.mp3` (or the original
extension when FFmpeg is unavailable), and the path is recorded in
`Festre Voice.voice_file_path` with an `uploaded_at` timestamp.

- **Playback:** because the bucket is private, the API issues short-lived signed
  URLs (`VOICE_SIGNED_URL_TTL_SECONDS`, default 3600). The browser never gets a
  permanent public link, and `GET /api/voice/recordings/<id>/url` refreshes an
  expired one.
- **Compression:** FFmpeg re-encodes to mono 16 kHz MP3 at 48 kbps. The
  Dockerfile installs FFmpeg; locally install it (`winget install Gyan.FFmpeg`)
  or saved recordings fall back to storing the original file.
- **Quota:** 50 MB per account, set with `VOICE_STORAGE_QUOTA_MB`. Usage is the
  sum of the account's objects in the bucket, so it stays correct even if rows
  are edited by hand.
- **No `recordings` / `transcriptions` tables are used.** Earlier drafts of
  this file proposed them; the feature uses `Festre Voice` directly.
- The `Festre Voice` table grants are applied, so saved recordings persist.

```mermaid
flowchart LR
    Upload["POST /api/voice/upload"] --> FFmpeg["FFmpeg compression (mono 16 kHz MP3)"]
    FFmpeg --> Bucket["Private Festre Audio Files bucket"]
    Bucket --> Signed["Short-lived signed URL"]
    Bucket --> Whisper["Groq Whisper transcription"]
    Signed --> Play["Playback in browser"]
```

---

## Schema alignment (schema.md vs the live database)

`schema.md` matches the live Supabase database. The backend uses those column
names directly:

1. **`accounts`** uses `account_email`, `account_username`,
   `account_password`, `account_created_at` and `user_id` (uuid).
2. **IP tracking** lives in the `ip` table (`ip_id`, `ip_address`) plus the
   `account_ip_addresses` junction (`ip_id`, `user_id`, `last_seen_at`).
   Addresses are stored as keyed HMAC-SHA256 hashes so the same address can be
   looked up again without keeping the raw value.
3. **`authentication`** uses `auth_id` (PK), `user_id`, `authenticated`,
   `authenticated_at`, `authentication_code`, `auth_code_created_at`,
   `auth_code_expires_at` and `auth_code_expired`. One row per account is kept
   by updating the existing row rather than upserting on `user_id`.
4. **`contact`** uses `contact_subject`, `contact_message`, `contact_email`
   (nullable) and `contact_created_at`. Signed-in messages always use the
   account email; signed-out visitors may leave the email blank (anonymous) or
   use an address that belongs to an account, because `contact_email` still
   references `accounts.account_email`.
5. **`logins`** (`login_id`, `user_id`, `logged_in_at`, `login_attempts`) and
   **`signups`** (`signup_id`, `user_id`, `signed_up_at`, `signup_attempts`,
   `successful_signup`) are written best-effort on successful login and signup.
6. **`notes`** (`note_id`, `user_id`, `note_author`, `note_title`,
   `note_description`, `note_content`, `note_data`) holds each account's notes,
   with created/edited timestamps in **`note_data`** (`note_id`,
   `note_created_at`, `note_edited_at`). The `/api/notes` routes and the
   workspace Notes section use these tables directly.
7. **`build_files`** (`build_id`, `user_id`, `build_name`, `build_description`,
   `build_markdown`, `build_created_at`, `build_updated_at`) backs the Build
   workspace, and **`world_actions`** tracks AI action runs for the World
   dashboard (`world_service` falls back to an in-process memory list when the
   table is unavailable in local development).
8. **`Festre Voice`** is the only table the voice feature uses; there are no
   placeholder `recordings` / `transcriptions` tables.

---

## Future work

- **`.mp3` export** — browsers cannot natively encode MP3. Needs a JS encoder
  (e.g. `lamejs`) or server-side conversion. Only `.wav` is wired up now.
- **Saved-list pagination** — `GET /api/voice/recordings` returns every row for
  the account. Add paging (and a "load more" control) if accounts accumulate
  hundreds of recordings.
- **Snip UX** — add a visual waveform/selection for cutting a section of a
  recording.
- **Orphan cleanup** — a failed row insert already removes the stored object;
  a periodic sweep for objects with no matching row would cover crashes
  between the two writes.
- **Quota enforcement race** — two simultaneous saves can both pass the
  usage check. A per-user lock or a server-side size column would make the
  quota strict under concurrency.
- **World persistence** — create the `world_actions` table in Supabase with
  service-role grants so action history is shared across workers and restarts
  instead of relying on the local in-memory fallback.
