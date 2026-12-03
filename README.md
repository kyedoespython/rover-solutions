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
authentication_code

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