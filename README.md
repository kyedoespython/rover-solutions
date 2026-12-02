<h1>rover-solutions</h1>

<h2>SUPABASE</h2>

<p>Database schema for the Supabase backend.</p>

<h3><code>accounts</code></h3>
<table>
  <thead>
    <tr>
      <th>Column</th>
      <th>Type</th>
      <th>Constraints</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>user_id</code></td>
      <td>integer</td>
      <td>PRIMARY KEY</td>
      <td>Unique user identifier</td>
    </tr>
    <tr>
      <td><code>email</code></td>
      <td>varchar(256)</td>
      <td>UNIQUE, NOT NULL</td>
      <td>User email address</td>
    </tr>
    <tr>
      <td><code>username</code></td>
      <td>varchar(128)</td>
      <td>UNIQUE, NOT NULL</td>
      <td>Display username</td>
    </tr>
    <tr>
      <td><code>password_hash</code></td>
      <td>varchar(256)</td>
      <td>NOT NULL</td>
      <td>Hashed password</td>
    </tr>
  </tbody>
</table>

<h3><code>quotes</code></h3>
<table>
  <thead>
    <tr>
      <th>Column</th>
      <th>Type</th>
      <th>Constraints</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>quote_id</code></td>
      <td>integer</td>
      <td>PRIMARY KEY</td>
      <td>Unique quote identifier</td>
    </tr>
    <tr>
      <td><code>quote_name</code></td>
      <td>varchar(256)</td>
      <td>UNIQUE, NOT NULL</td>
      <td>Quote name</td>
    </tr>
    <tr>
      <td><code>quote_content</code></td>
      <td>text</td>
      <td>NOT NULL</td>
      <td>Quote body / content</td>
    </tr>
    <tr>
      <td><code>quote_created_at</code></td>
      <td>timestamp</td>
      <td>NOT NULL, DEFAULT now()</td>
      <td>Creation timestamp</td>
    </tr>
    <tr>
      <td><code>quote_updated_at</code></td>
      <td>timestamp</td>
      <td>NOT NULL, DEFAULT now()</td>
      <td>Last update timestamp</td>
    </tr>
  </tbody>
</table>
