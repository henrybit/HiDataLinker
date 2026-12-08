# HiDataLinker agent tools

All tools except `list_connections` require `connectionId` from `list_connections`. Call `connect` first when `connected` is false.

`list_connections` returns `id`, `name`, `engine`, `host`, `port`, `connected`. It does not return a username or password.

| Tool               | Required arguments                       | Notes                                                                |
| ------------------ | ---------------------------------------- | -------------------------------------------------------------------- |
| `list_connections` | none                                     | No secrets                                                           |
| `connect`          | `connectionId`                           | Uses the password saved in the desktop app                           |
| `list_databases`   | `connectionId`                           | Databases or schemas                                                 |
| `list_tables`      | `connectionId`, `schema`                 |                                                                      |
| `list_views`       | `connectionId`, `schema`                 |                                                                      |
| `list_indexes`     | `connectionId`, `schema`                 |                                                                      |
| `list_triggers`    | `connectionId`, `schema`                 |                                                                      |
| `list_routines`    | `connectionId`, `schema`                 | Functions and procedures                                             |
| `get_columns`      | `connectionId`, `schema`, `table`        | Tables and views                                                     |
| `get_ddl`          | `connectionId`, `schema`, `kind`, `name` | `kind`: `table`, `view`, `index`, `trigger`, `function`, `procedure` |
| `preview_table`    | `connectionId`, `schema`, `table`        | Optional `limit` (max 1000), `offset`                                |
| `query`            | `connectionId`, `sql`                    | Optional `schema`. One read-only statement. Max 5000 rows            |

Do not pass a password, username, host, or port to any tool. Do not read the desktop app's endpoint file.
