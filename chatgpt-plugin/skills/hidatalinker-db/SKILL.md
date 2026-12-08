---
name: hidatalinker-db
description: >-
  Query MySQL and PostgreSQL through the HiDataLinker desktop app on this
  computer. Use when the user asks to inspect a saved connection, list tables,
  describe columns, preview rows, or run a read-only SQL question, including
  查库, 表结构, SQL, or HiDataLinker. The desktop app must be open with MCP
  service enabled. Do not use for writes, dumps, migrations, or creating
  connections. Never ask for a database password.
---

# HiDataLinker database skill

HiDataLinker owns the saved connections and the live sessions. This skill drives that desktop app through the bundled MCP server. It does not open its own database driver and it does not take a connection string.

## Before any call

1. The HiDataLinker window must be open. If a tool says it is not running, ask the user to open the app. Do not try to connect with a host, user, or password yourself.
2. MCP service must be on. In HiDataLinker open Settings and turn on MCP service. The same switch is on the activity bar. If a tool returns `MCP service is turned off in HiDataLinker settings`, ask the user to turn that switch on.
3. Use a saved `connectionId` from `list_connections`. Never ask the user for a database password. Never read `~/.hidatalinker/`.
4. If `connect` says the connection has no saved password, ask the user to connect that profile once in the desktop app. Do not request the password in chat.

## Work order

1. `list_connections`. Pick the saved connection by name, engine, host, and port. The list has no username and no password.
2. If `connected` is false, call `connect` with that id. The same session then shows as connected in the desktop window.
3. `list_databases`, then `list_tables` / `list_views` / `get_columns` / `get_ddl` before writing a query. Do not guess column names.
4. `preview_table` for a small page, or `query` for one read-only statement.
5. Answer from the tool result. Mention when the result is truncated.

## query rules

`query` accepts one statement that starts with `SELECT`, `WITH`, `EXPLAIN`, `SHOW`, `DESCRIBE`, `DESC`, `TABLE`, or `VALUES`.

- A `WITH` query must end in `SELECT`, `TABLE`, or `VALUES`.
- Do not send a second statement, even after a comment.
- Do not disguise a write as a query. `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `MERGE`, `REPLACE INTO`, `SELECT … INTO`, `FOR UPDATE`, and file functions such as `pg_read_file` or `LOAD_FILE` are rejected.
- Pass `schema` when the statement should run in a specific database or schema.
- The engine caps result rows at 5000. `preview_table` caps `limit` at 1000.

This skill cannot create or delete connections, dump, migrate, or change data. If the user asks for a write, say that ChatGPT access is read-only and they can run the change in the HiDataLinker SQL editor.

## Tool catalog

See [references/tools.md](references/tools.md) for arguments. Names:

- `list_connections`
- `connect`
- `list_databases`
- `list_tables`
- `list_views`
- `list_indexes`
- `list_triggers`
- `list_routines`
- `get_columns`
- `get_ddl`
- `preview_table`
- `query`
