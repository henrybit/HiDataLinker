# Feature-1.4.0

## English

> Version: `1.4.0`  
> Relative to: minor update on `1.3.0`  
> Window: 2026-11-23 ~ 2026-12-07  
> Scope: new capabilities and behavior changes only. Full baseline: [Feature-1.0.0.md](./Feature-1.0.0.md). Previous: [Feature-1.3.0.md](./Feature-1.3.0.md).

### Theme

Show plaintext in the workbench without writing it back, and stop treating MariaDB as MySQL. After a query or a table/view open, selected columns can be **Base64 / hex / URL decoded** or **AES decrypted** in place. On MariaDB, sequences, aggregates, system-versioned tables, and MariaDB-only SQL stay visible and are gated by the server that actually answered, not by the engine chosen in the connection dialog.

### Timeline

| Date | Feature | Notes |
|------|---------|-------|
| 2026-12-07 | MariaDB workbench | Identity, objects, dump, history rows, plan, health, dialect, auth, Galera / GTID (JDS-234 ~ JDS-243) |
| 2026-12-07 | MariaDB connection type | Saving a MariaDB profile no longer rewrites it as MySQL (JDS-225) |
| 2026-11-23 | Decode and decrypt result fields | Per-tab display transform for query results and table data (JDS-224) |

### New capabilities

#### Decode and decrypt result fields (JDS-224)

- On a **query tab** or a **table / view data** view, open **Decode fields** and add one or more column rules. A rule stays editable until it is checked; checking it applies the transform and locks the options as read-only. Uncheck to edit again.
- Operations: **Base64 decode**, **hex decode** (optional `0x`), **URL decode**, and **AES decrypt** (ECB / CBC / GCM). Ciphertext is Base64 or hex. The key is text, hex, or Base64 and must be 16, 24, or 32 bytes after encoding. CBC uses a 16-byte IV (empty means 16 zero bytes, or the IV can be a prefix of the ciphertext). GCM uses a 12-byte IV or a 12-byte prefix, with the 16-byte tag appended to the ciphertext.
- Rules on the same column run **top to bottom**. A cell that cannot be decoded stays as stored and is counted. Null and empty cells are skipped.
- The grid shows a decoded mark on transformed columns. The decode panel height can be **dragged**; the result area keeps a minimum height.
- **Display only.** Edit and delete still use the stored cell, so plaintext is not written back. AES keys live in the tab session and are dropped when the tab, connection, or database is closed. Cell values are not sent to Assist.
- Query-result CSV export uses the decoded view.

#### MariaDB connection and server identity (JDS-225, JDS-235)

- MariaDB is its own connection type. Saving the profile keeps `mariadb`; it is not rewritten to MySQL.
- After connect, the session reads `VERSION()`, `@@version_comment`, Galera `wsrep_on`, and `@@sql_mode`. The object tree and status bar show the probed product and release.
- Later MariaDB actions follow those capability flags. A MySQL dialog pointed at MariaDB still gets MariaDB behavior. A MariaDB dialog pointed at MySQL does not. TiDB is reported as another product and gets no MariaDB flags.

#### MariaDB objects, dump, and migration (JDS-236, JDS-237)

- The object tree lists **sequences** and **aggregate functions** on MariaDB 10.3+, and marks **system-versioned** tables and application-time periods. Aria, ColumnStore, Spider, CONNECT, and S3 appear as storage-engine labels only.
- Database dump includes sequence DDL before tables and aggregate DDL after routines.
- Migrating to a non-MariaDB target warns on `SEQUENCE`, `AGGREGATE`, `SYSTEM VERSIONING`, `PERIOD`, and `VECTOR`. Only sequence and aggregate statements are skipped so the rest of the script can continue. Table DDL is warned and still attempted. MariaDB to MariaDB does not skip.

#### MariaDB workbench (JDS-238 ~ JDS-243)

- A system-versioned table can load historical rows with `FOR SYSTEM_TIME AS OF` or `BETWEEN`. Empty time fields keep the normal preview. `RETURNING` on `INSERT` / `UPDATE` / `DELETE` is called out in the execution log when the server sends rows back.
- Explain on MariaDB uses `EXPLAIN FORMAT=JSON`, or `ANALYZE FORMAT=JSON` inside a transaction that is rolled back. The plan uses the existing visual plan view.
- Schema health runs only when the probed product is MariaDB: `utf8` / `utf8mb3`, MyISAM / Aria, missing primary keys, large unpartitioned system-versioned tables, and `ORACLE` sql_mode. Fix SQL opens in a query tab and is not executed.
- The editor highlights MariaDB syntax only when that server can use it: `SEQUENCE`, `PERIOD`, `EXCEPT` / `INTERSECT`, `RETURNING`, and `VECTOR`. `ORACLE` sql_mode uses PL/SQL highlighting. A vector-capable server can open a distance-query template; it does not run until the user executes it.
- Result cells format `UUID`, `INET4`, `INET6`, and `VECTOR` from the column metadata. `BINARY` and `BLOB` stay hexadecimal.
- A failed handshake names `ed25519`, `unix_socket`, `pam`, or `gssapi` when that plugin name is already in the driver error. On MariaDB 10.4+, the current account plugin is read from `mysql.global_priv` and shown in the status bar. There is no user-admin screen.
- A connected MariaDB session can open a read-only Galera and GTID snapshot. wsrep rows are queried only on a Galera node. GTID values use MariaDB `domain-server-seq` (`gtid_current_pos`, `gtid_binlog_pos`, `gtid_slave_pos`). The version-specific `SHOW SLAVE` / `SHOW ALL SLAVES` / `SHOW REPLICA` statement is left as a comment so a syntax error is not treated as a cluster outage.

#### PostgreSQL follow-ups

- The execution log keeps `NOTICE`, `INFO`, and `WARNING` at the level the server reported.
- Explain failures keep the server error and say what the rollback covered.
- Refreshing a materialized view uses concurrent refresh when a unique index exists.
- Unused-index health reports an index only after that table has been read.
- Switching database drops the agent catalog cached for the previous database.
- Property-graph sample DDL uses the renamed property names.

### Positioning & boundaries

- Transforms are local and per tab. They are not saved to disk and are not a database-side decrypt.
- Keys are not derived (no hashing). A key that is not exactly 16, 24, or 32 bytes is rejected.
- MariaDB shares the MySQL protocol engine. Capability flags come from the connected server.
- ColumnStore, Spider, and MaxScale are labels only. Galera and GTID status is read-only.
- Import-script editing, stable result columns, and About are recorded in [Feature-1.5.0.md](./Feature-1.5.0.md).

---

## 中文

> 版本：`1.4.0`  
> 相对：`1.3.0` 的小版本功能更新  
> 周期：2026-11-23 ~ 2026-12-07  
> 说明：只记录本版新增与行为变化，完整基线见 [Feature-1.0.0.md](./Feature-1.0.0.md)，上一版见 [Feature-1.3.0.md](./Feature-1.3.0.md)。

### 本版主题

在工作台里直接看明文，但不写回数据库；同时不再把 MariaDB 当成 MySQL。查询执行后，或打开表 / 视图数据后，可以对指定列做 **Base64 / hex / URL 解码** 或 **AES 解密**。连上 MariaDB 后，序列、聚合函数、系统版本表和专有语句按真实服务器能力显示，而不是按连接对话框里选的引擎。

### 更新时间线

| 日期 | 特性 | 说明 |
|------|------|------|
| 2026-12-07 | MariaDB 专项工作台 | 身份、对象、Dump、历史行、执行计划、体检、方言、认证、Galera / GTID（JDS-234 ~ JDS-243） |
| 2026-12-07 | MariaDB 连接类型 | 保存连接时不再改写成 MySQL（JDS-225） |
| 2026-11-23 | 结果字段解码与解密 | 查询结果和表数据按标签配置展示转换（JDS-224） |

### 新增能力

#### 结果字段解码与解密（JDS-224）

- 在 **查询标签** 或 **表 / 视图数据** 中打开「字段解码」，为列添加一条或多条规则。规则在勾选前保持可编辑；勾选后才作用到结果，选项变为只读。取消勾选可再编辑。
- 操作包括 **Base64 解码**、**hex 解码**（可带 `0x`）、**URL 解码**，以及 **AES 解密**（ECB / CBC / GCM）。密文为 Base64 或 hex。密钥可为文本、hex 或 Base64，编码后必须是 16、24 或 32 字节。CBC 的 IV 为 16 字节（留空则用 16 个 0，也可把 IV 放在密文前面）。GCM 的 IV 为 12 字节或密文前 12 字节，16 字节 tag 附在密文末尾。
- 同一列上的多条规则 **从上到下** 依次执行。无法解码的单元格保持原值并计数；空值和空字符串跳过。
- 转换过的列在表头标出。解码面板高度可 **拖拽**，结果区保留最小高度。
- **只改展示。** 编辑和删除仍使用库里的原始单元格，明文不会写回。AES 密钥只留在当前标签会话，关闭标签、连接或数据库后清除。单元格内容不会发给 Assist。
- 查询结果导出 CSV 时使用解码后的展示结果。

#### MariaDB 连接与服务器身份（JDS-225、JDS-235）

- MariaDB 是独立连接类型。保存配置时保留 `mariadb`，不会改写成 MySQL。
- 连上后读取 `VERSION()`、`@@version_comment`、Galera 的 `wsrep_on` 和 `@@sql_mode`。对象树和状态栏显示探测到的产品和版本。
- 后续 MariaDB 能力按这些标志分支。对话框选的是 MySQL、实际连的是 MariaDB 时，仍按 MariaDB 处理；反过来则不启用 MariaDB 能力。TiDB 记为其他产品，不打开 MariaDB 标志。

#### MariaDB 对象、Dump 与迁移（JDS-236、JDS-237）

- MariaDB 10.3 及以上在对象树中列出 **序列** 和 **聚合函数**，并标出 **系统版本表** 和应用期。Aria、ColumnStore、Spider、CONNECT、S3 只作为存储引擎标签。
- 库导出在表之前写入序列 DDL，在例程之后写入聚合函数 DDL。
- 迁到非 MariaDB 时，对 `SEQUENCE`、`AGGREGATE`、`SYSTEM VERSIONING`、`PERIOD`、`VECTOR` 给出警告。只有序列和聚合函数整句跳过，其余脚本继续。表 DDL 警告后仍会尝试执行。MariaDB 迁到 MariaDB 不跳过。

#### MariaDB 工作台（JDS-238 ~ JDS-243）

- 系统版本表可以用 `FOR SYSTEM_TIME AS OF` 或 `BETWEEN` 查看历史行。时间留空时仍是普通预览。`INSERT` / `UPDATE` / `DELETE` 的 `RETURNING` 若带回结果行，执行日志会标明。
- MariaDB 执行计划使用 `EXPLAIN FORMAT=JSON`；分析时用 `ANALYZE FORMAT=JSON`，包在事务里并回滚。计划沿用现有的可视化视图。
- Schema 体检只在探测结果是 MariaDB 时出现：`utf8` / `utf8mb3`、MyISAM / Aria、缺少主键、超过 1 GiB 且未分区的系统版本表，以及 `ORACLE` sql_mode。修复 SQL 打开到查询标签，不会直接执行。
- 编辑器只高亮这台服务器能用的语法：`SEQUENCE`、`PERIOD`、`EXCEPT` / `INTERSECT`、`RETURNING`、`VECTOR`。`ORACLE` sql_mode 改用 PL/SQL 高亮。支持向量的服务器可以打开距离查询模板，用户执行前不会自动运行。
- 结果网格按列元数据展示 `UUID`、`INET4`、`INET6` 和 `VECTOR`。`BINARY` 和 `BLOB` 仍显示十六进制。
- 握手失败时，如果驱动错误里已经有 `ed25519`、`unix_socket`、`pam` 或 `gssapi`，会标明客户端不支持该插件。MariaDB 10.4 及以上从 `mysql.global_priv` 读取当前账号插件，显示在状态栏。没有用户管理界面。
- 已连接的 MariaDB 可以打开只读的 Galera 与 GTID 快照。只有 Galera 节点才查询 wsrep。GTID 使用 MariaDB 的 `domain-server-seq`（`gtid_current_pos`、`gtid_binlog_pos`、`gtid_slave_pos`）。对应版本的 `SHOW SLAVE` / `SHOW ALL SLAVES` / `SHOW REPLICA` 留在注释里，避免语法错误被当成集群故障。

#### PostgreSQL 后续调整

- 执行日志按服务器给出的级别保留 `NOTICE`、`INFO` 和 `WARNING`。
- 执行计划失败时保留服务器错误，并说明回滚覆盖的范围。
- 物化视图在有唯一索引时可以并发刷新。
- 未使用索引只在该表被读过之后才报告。
- 切换数据库后丢掉智能体里上一库的目录缓存。
- 属性图示例 DDL 使用重命名后的属性名。

### 定位与边界

- 转换在本机、按标签生效，不落盘，也不是数据库侧解密。
- 密钥不做哈希派生。编码后不是 16、24 或 32 字节的密钥会被拒绝。
- MariaDB 与 MySQL 共用协议引擎，能力以连上的服务器为准。
- ColumnStore、Spider、MaxScale 只作标签。Galera 与 GTID 状态只读。
- 导入脚本编辑、结果列宽稳定和关于框记在 [Feature-1.5.0.md](./Feature-1.5.0.md)。
