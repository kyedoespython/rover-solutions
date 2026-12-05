<h1>Festre<h1>

<h3>What is festre?</h3>
<p>Festre is a tool used for plugging in datasets, creating a goal, then acheiving your goal with speed, accuracy and with simplicity on the users end<p>
<p>It provides a visual interface of your results so you can see how it got to that result and why and what you can do with the data found<p>

Supabase database table structure:

Table name: accounts
user_id,
email,
username,
password

Table name: verification
auth_id,
authenticated,
authenticated_at,
authentication_code,
auth_code_created_at,
auth_code_expires_at

Table name: contact
contact_id,
subject,
message,
created_at

Relationships:
user_id -> auth_id
user_id -> contact_id

Integrations:
Plotly: data visualisation

## Development

The backend is a Flask JSON API under `/api`. The frontend is a React +
TypeScript app in `display/`, styled with Tailwind CSS, and talks to those
endpoints.

```bash
# Both servers at once (Flask API + Vite dev server, Ctrl+C stops both)
make start
```

Or run them separately:

```bash
# Backend (terminal 1)
pip install -r requirements.txt
flask --app main run --host=127.0.0.1 --port=5000 --debug

# Frontend (terminal 2)
cd display
npm install
npm run dev
```

Vite proxies `/api` to Flask on port 5000. For production, run
`npm run build` inside `display/`; Flask serves the generated `display/dist`
bundle, including the React Router history fallback.

## Security

Keep secrets in the single, gitignored `.env` file. Set a strong
`SECRET_KEY`. Production (`APP_ENV=production`) refuses to start without
`SECRET_KEY`, `REDIS_URL`, `SUPABASE_URL` and a Supabase key. Use
`SUPABASE_SECRET_KEY` (server-only) for backend table access; if you fall back
to `SUPABASE_PUBLISHABLE_KEY`, enable RLS and scope policies for the `anon`
role. Enable RLS on every table in the exposed `public` schema; the server-only
secret key bypasses RLS, so the backend does not need broad `anon` policies.
Set `TRUSTED_HOSTS` to the public domain(s) so Host-header attacks are
rejected. `docker compose up` also requires `SECRET_KEY` to be set and never
falls back to a default key.