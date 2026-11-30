# Feature-1.5.0

## English

> Version: `1.5.0` (in development, not released)  
> Relative to: minor update on `1.4.0`  
> Window: 2026-11-18 ~ 2026-11-25  
> Scope: new capabilities and behavior changes only. Full baseline: [Feature-1.0.0.md](./Feature-1.0.0.md). Previous: [Feature-1.4.0.md](./Feature-1.4.0.md).

### Theme

Recover a failed attachment import without leaving a half-built table, keep result columns still while scrolling, and show the running app version from the toolbar.

### Timeline

| Date | Feature | Notes |
|------|---------|-------|
| 2026-11-25 | About | Toolbar opens a dialog with the running app version |
| 2026-11-20 | Editable import script and AI fix | Edit DDL before confirm; repair from the import error and retry |
| 2026-11-18 | Stable result columns | Column widths come from the full result, so scrolling does not resize them |

### New capabilities

#### Editable import script and AI fix

- On an Agent Mode **create-table** import, the recommended DDL is an editable script. Confirm runs the edited statements. The load plan below the script stays a comment and is not executed.
- After a failed import, **AI fix** sends the current DDL, the database error, and sample column lengths to the configured model. The model may rewrite the DDL only: same table and column names, no INSERT, no commentary. The rewritten script is shown for confirm; it does not import by itself.
- If the error is a string longer than `varchar` / `character varying`, and the model is unavailable or does not return executable DDL, a local repair widens those string columns to **TEXT** and puts `DROP TABLE IF EXISTS` for that same table before `CREATE TABLE`.
- **Retry** runs the corrected DDL, so a table left behind by the failed attempt is dropped and recreated instead of keeping a too-narrow definition after the data was cleared.

#### Stable result columns

- Query and table result grids size each column from the **full result**, not from the rows currently mounted in the virtual window. Widths stay between a minimum and a maximum, and long cells can still expand.
- Scrolling no longer remeasures visible rows, so columns with mixed short and long values do not jump. Row height and scrollbar space stay reserved, including on Windows where the scrollbar changes the viewport.

#### About

- The toolbar **About** button opens a dialog with the product name and the **running app version**. In the desktop app that version comes from the installed package; otherwise it falls back to the bundled package version. Escape or Close dismisses it.

### Positioning & boundaries

- Import repair stays on the import card. Confirm is still required before any rewritten DDL runs. AI fix uses the model already configured in settings; it does not add a separate billing or credential path.
- Column widths are layout only. They do not change stored values or the decode rules from 1.4.0.
- About does not check for updates and does not contact a server.

---

## 中文

> 版本：`1.5.0`（开发中，未发布）  
> 相对：`1.4.0` 的小版本功能更新  
> 周期：2026-11-18 ~ 2026-11-25  
> 说明：只记录本版新增与行为变化，完整基线见 [Feature-1.0.0.md](./Feature-1.0.0.md)，上一版见 [Feature-1.4.0.md](./Feature-1.4.0.md)。

### 本版主题

附件导入失败后可以改脚本再试，不必留下一张建了一半的表；结果表滚动时列宽保持不动；工具栏可以直接看到当前运行的软件版本。

### 更新时间线

| 日期 | 特性 | 说明 |
|------|------|------|
| 2026-11-25 | 关于 | 工具栏打开关于框，显示当前运行版本 |
| 2026-11-20 | 导入脚本可改，并支持 AI 纠错 | 确认前可改 DDL；按导入报错改写后重试 |
| 2026-11-18 | 结果列宽稳定 | 按整份结果计算列宽，滚动时不再重算 |

### 新增能力

#### 导入脚本可改，并支持 AI 纠错

- 智能体模式里 **新建表** 导入时，推荐的 DDL 可以直接改。确认导入时按修改后的语句执行。脚本下方的加载计划只是注释，不会执行。
- 导入失败后，**AI 纠错** 把当前 DDL、数据库报错和采样列长度发给已配置的模型。模型只改写 DDL：表名和列名保持不变，不输出 INSERT，也不附加解释。改写结果先展示，确认后才会重新导入。
- 若报错是字符串超出 `varchar` / `character varying`，而模型不可用或没有返回可执行的建表语句，则在本地把相关字符串列改为 **TEXT**，并在 `CREATE TABLE` 前为同一张表加上 `DROP TABLE IF EXISTS`。
- **重新导入** 使用修正后的 DDL。失败时已经建出的表会被删掉再重建，避免数据清掉之后仍卡在过窄的列定义上。

#### 结果列宽稳定

- 查询结果和表数据的每一列按 **整份结果** 计算宽度，而不是按虚拟窗口里当前挂载的行。宽度有上下限，过长的单元格仍可展开。
- 滚动不再按可见行重测宽度，长短内容交替的列不会来回伸缩。行高和滚动条占位保持预留，包括 Windows 上滚动条改变可视区域的情况。

#### 关于

- 工具栏 **关于** 打开对话框，显示产品名和 **当前运行的软件版本**。桌面版读取已安装包的版本，否则回退到随包版本。按 Esc 或关闭即可退出。

### 定位与边界

- 导入纠错只在导入卡片上。改写后的 DDL 仍要确认才会执行。AI 纠错使用设置里已经配置的模型，不另开计费或凭据通道。
- 列宽只影响排版，不改库里的值，也不改变 1.4.0 的字段解码规则。
- 关于框不检查更新，也不访问服务器。
