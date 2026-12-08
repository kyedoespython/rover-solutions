# Future Work & Placeholders

This file tracks what was added in the voice/Whisper work and the pieces that
are still placeholders (tables not created yet, migrations not applied, and
features left for later).

---

## Voice / Whisper integration (added)

### Backend

New `voice` blueprint:

- `main/src/routes/voice/voice_route.py`
  - `POST /api/voice/transcribe` — streams an uploaded audio file to Groq's
    Whisper API and returns the transcript. Works now.
  - `POST /api/voice/recordings` — saves recording metadata (**placeholder**).
  - `GET /api/voice/recordings` — lists the user's recordings (**placeholder**).
  - `DELETE /api/voice/recordings/<recording_id>` — deletes a recording
    (**placeholder**).
- `main/src/routes/__init__.py` and `main/__init__.py` — register `voice_bp`.
- Requires the `GROQ_API_KEY` environment variable.
- Added `groq==1.7.0` to `requirements.txt` and `requirements-container.txt`.

### Frontend

- `display/src/components/voice/VoicePanel.tsx` — the "Festre Voice" UI:
  record, stop, play, download `.wav`, save, delete, **Snip** (cut a section),
  and transcribe.
- `display/src/components/voice/audioUtils.ts` — decode recordings, cut a
  section, and encode a 16-bit PCM WAV file.
- `display/src/lib/api.ts` — added `postFormData` for multipart uploads.
- `display/src/pages/home/HomePage.tsx` — redesigned the showcase box with a
  black side navigation (logo + "Festre Voice") and an inner content box.

---

## Placeholder tables (NOT created yet)

The recording endpoints reference these tables. Create them before the save /
list / delete endpoints will work.

### `recordings`

| Column        | Type        | Notes                          |
|---------------|-------------|--------------------------------|
| recording_id  | uuid        | PK, `gen_random_uuid()`        |
| user_id       | uuid        | FK → `accounts.user_id`        |
| file_name     | text        |                                |
| duration      | text        | seconds (int is fine too)      |
| audio_path    | text        | Supabase Storage path (future) |
| created_at    | timestamptz |                                |

### `transcriptions`

| Column           | Type        | Notes                            |
|------------------|-------------|----------------------------------|
| transcription_id | uuid        | PK, `gen_random_uuid()`          |
| recording_id     | uuid        | FK → `recordings.recording_id`   |
| user_id          | uuid        | FK → `accounts.user_id`          |
| transcript       | text        |                                  |
| language         | text        |                                  |
| created_at       | timestamptz |                                  |

---

## Schema alignment (schema.md vs the live database)

`schema.md` matches the live Supabase database. The backend now uses those
column names directly:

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
5. **`logins`** and **`signups`** tables exist in `schema.md` but the backend
   does not write to them yet.
6. The voice endpoints still reference the placeholder `recordings` /
   `transcriptions` tables (see above); the live DB only has `Festre Voice`.

---

## Future work

- **`.mp3` export** — browsers cannot natively encode MP3. Needs a JS encoder
  (e.g. `lamejs`) or server-side conversion. Only `.wav` is wired up now.
- **Audio storage** — persist the audio bytes to Supabase Storage (a bucket)
  and link them via `recordings.audio_path`.
- **Server-side delete** — `DELETE /api/voice/recordings/<id>` is stubbed; wire
  it to the real `recordings` table once created.
- **List recordings in the UI** — `GET /api/voice/recordings` exists but has no
  frontend list yet.
- **Snip UX** — replace the playhead markers with a visual waveform/selection.
- **Auth on voice endpoints** — transcription is open; decide whether
  recordings require login (the save/list/delete endpoints already do).
