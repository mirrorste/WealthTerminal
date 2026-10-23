# 个人财富管理终端 · 个人自用版（M4）

> 个人自用项目，单用户本地部署。聚焦现金、投资、实物资产、保险、负债的记录与看板管理。

---

## 项目简介

本工具是一款面向个人自用的财富管理终端，帮助你统一管理：

- **现金账户**与收支流水
- **投资标的**（基金、黄金、债券、银行理财等）与净值跟踪
- **实物资产**（房产、车辆、贵重物品等）
- **保单**（保障型与储蓄型）
- **负债**（贷款、信用卡欠款等）与月供计划

通过财富看板实时掌握总资产、总负债、净资产、可投资资产等核心指标，并支持目标配置偏离提醒、数据备份与 Excel 导出。

---

## 功能总览

| 模块 | 说明 |
|------|------|
| **数据看板** | 总资产、总负债、净资产、可投资资产、负债率；五类资产构成饼图与结构条形图 |
| **账户与转账** | 现金账户 CRUD、期初余额、收支流水、余额自动累计；账户间转账（双流水联动、事务原子性） |
| **投资与行情同步** | 投资标的 CRUD、净值历史维护、AKShare 自动行情同步（工作日 15:30）、手动估值优先、波动告警 |
| **实物资产** | 房产/车辆/贵重物品等实物资产的购入成本与当前估值管理 |
| **保单** | 保障型与储蓄型保单管理；**保障型保额不计入总资产** |
| **负债与月供** | 贷款/信用卡等负债的剩余本金、月供、利率、下次还款日管理；负债扣减净资产 |
| **净值历史与目标配置** | 投资净值曲线、目标配置比例维护、偏离度提醒（阈值 ±5%） |
| **提醒** | 保费/月供临期提醒、资产偏离再平衡提醒 |
| **变更历史** | 所有增删改操作自动留痕，支持按模块与日期范围筛选、分页查询 |
| **Excel 导出** | 一键导出 7 工作表（现金账户/收支流水/投资标的/净值历史/实物资产/保单/负债），含免责声明与导出时间戳 |
| **备份** | 每日 02:00 自动备份（保留 30 天）、支持手动即时备份与下载 |
| **手机端适配** | 响应式布局、底部 4-Tab 导航（首页/账户/投资/更多）、触控区 ≥ 44px |
| **系统设置** | 密码修改、系统信息查看、免责声明常驻展示 |

---

## 技术栈

- **Next.js 14** (App Router) + **TypeScript**
- **Prisma** ORM + **SQLite**（WAL 模式，单文件数据库）
- **Tailwind CSS** + **shadcn/ui** 组件风格
- **bcryptjs** + **jose** (JWT) 单用户认证
- **ExcelJS** 数据导出
- **node-cron** 定时任务（行情同步 + 自动备份）
- **Docker** standalone 模式部署

---

## 快速开始

### 一键部署（推荐）

项目根目录提供 `deploy.sh` 脚本，一条命令即可完成部署：

```bash
# Docker 方式一键部署（默认）
./deploy.sh

# 指定端口部署
PORT=8080 ./deploy.sh

# 本地 Node.js 方式部署
./deploy.sh local

# 停止服务
./deploy.sh stop

# 查看日志
./deploy.sh logs
```

**可选参数**：

| 命令 | 说明 |
|------|------|
| `./deploy.sh` | 默认 Docker 方式部署，自动检查环境、生成密钥、构建并启动 |
| `./deploy.sh local` | 本地 Node.js 方式部署（需 Node 18+） |
| `./deploy.sh stop` | 停止 Docker 容器 |
| `./deploy.sh logs` | 查看 Docker 容器日志 |
| `PORT=8080 ./deploy.sh` | 指定服务端口（默认 3000） |

脚本会自动完成以下操作：
- 检查 Docker / Docker Compose 可用性
- 检查 `.env` 是否已含 `JWT_SECRET`：已有则沿用，无则自动生成强随机密钥写入 `.env`（权限 600）
- 执行 `docker compose up -d --build`
- 等待服务就绪并输出访问地址

> 首次构建耗时较长（需下载基础镜像、安装依赖），请耐心等待。

---

### 手动方式（备选）

#### 方式一：本地运行（Node 18+）

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量（复制示例文件并填入实际值）
cp .env.example .env
# 编辑 .env，至少配置 JWT_SECRET 和 DATABASE_URL

# 3. 生成 Prisma Client
npx prisma generate

# 4. 构建并启动
npm run build
npm start
# 访问 http://localhost:3000
```

**环境变量说明（.env）**：

| 变量 | 说明 | 示例 |
|------|------|------|
| `JWT_SECRET` | JWT 签名密钥，**必须自行生成**（≥16 位） | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `DATABASE_URL` | SQLite 数据库路径 | 开发：`file:./prisma/dev.db` |
| `BACKUP_DIR` | 备份目录（可选，默认 `./backups`） | `./backups` |
| `KEEP_DAYS` | 备份保留天数（可选，默认 30） | `30` |
| `DISABLE_MARKET_CRON` | 禁用行情定时任务（可选） | `true` |

> **注意**：`DATABASE_URL` 的相对路径由 Prisma 相对 `prisma/schema.prisma` 解析，开发环境下 `file:./dev.db` 实际落在 `prisma/dev.db`。

### 方式二：Docker 部署

```bash
# 1. 先生成强随机 JWT_SECRET
export JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")

# 2. 启动容器
docker compose up -d

# 3. 访问 http://your-host:3000
```

**Docker 部署要点**：

- **JWT_SECRET 注入**：`docker-compose.yml` 已移除硬编码密钥，启动前必须通过环境变量注入，否则容器将报错退出
- **数据卷挂载**：`wealth-data` 命名卷持久化 SQLite 数据库（路径 `file:/app/data/wealth.db`）
- **备份卷挂载**：`wealth-backups` 命名卷持久化自动备份文件
- **备份目录建议**：如需将备份保存到宿主机，可将 `wealth-backups` 卷替换为宿主机路径挂载，例如：
  ```yaml
  volumes:
    - ./data:/app/data
    - ./backups:/app/backups
  ```

---

## 首次使用

1. 首次访问应用时，系统会自动跳转到 **初始设置页**（`/setup`）
2. 设置访问密码（6-20 位）
3. 设置完成后自动进入财富看板（`/dashboard`）
4. 后续访问需通过登录页（`/login`）输入密码登录

> 单用户模式：系统仅支持一个用户，首次设置后无法再次初始化。如需重置，请按「数据恢复」流程替换数据库文件。

---

## 行情同步说明

### 前置条件

- **Docker 部署**：Dockerfile 已内置 Python3 与 AKShare，无需额外操作
- **本地运行**：需手动安装 AKShare
  ```bash
  pip install akshare
  ```

### 同步规则

- **触发时机**：工作日（周一至周五）15:30 自动执行
- **覆盖范围**：仅自动同步 `type="fund"`（基金类）且未开启手动估值的标的
- **非基金类型**：黄金、债券、银行理财等非基金类型创建时自动标记为手动估值，不参与自动同步
- **手动估值优先**：对任意标的手动录入净值后，该标将自动跳过 API 行情同步
- **HTTP 兜底**：AKShare 不可用时，对失败的标尝试 HTTP 天天基金 fallback
- **波动告警**：单日涨跌幅超过 30% 时生成告警，提示「若为除权除息导致请人工确认」

---

## 数据备份与恢复

### 自动备份

- **频率**：每日 02:00 自动执行
- **保留**：自动清理 30 天前的过期备份
- **一致性**：备份前执行 `PRAGMA wal_checkpoint(TRUNCATE)`，确保 WAL 未落盘数据写入主库后再复制
- **位置**：默认 `./backups/`，可通过 `BACKUP_DIR` 环境变量自定义

### 手动备份

在「设置 → 备份」页面点击「立即备份」，即可生成即时备份文件。

### 备份下载

备份列表中每条记录旁有「下载」按钮，可将备份文件下载到本地保存。

### 数据恢复

如需从备份恢复数据，请按以下步骤操作：

1. **停止应用服务**
2. **备份当前数据库**（防止误操作导致进一步数据丢失）
3. **用备份文件替换当前数据库文件**
   - 本地运行：替换 `prisma/dev.db`
   - Docker 运行：替换挂载卷中的 `/app/data/wealth.db`
4. **重新启动应用**

> **恢复前务必先备份当前数据文件**，恢复操作不可逆。

---

## 部署验收清单

部署完成后，请逐项确认以下 5 项必做验证：

| 序号 | 验收项 | 验证命令/方式 |
|------|--------|--------------|
| 1 | `npm run build` 零错误 | 执行 `npm run build`，确认无编译报错 |
| 2 | `verify-m4` 全断言通过 | 启动服务后执行 `npx tsx scripts/verify-m4.ts` |
| 3 | `tsc` 零错误 | 执行 `npx tsc --noEmit`，确认无类型错误 |
| 4 | 备份下载实测 | 在备份页面点击「立即备份」→「下载」，确认文件可正常获取 |
| 5 | 东八区日期筛选实测 | 在变更历史页面选择日期范围，确认 0-8 点的记录归属正确日期 |

> 以上验证建议在部署机上实际执行，沙箱环境因资源受限可能无法完整运行 build 与 verify-m4。

---

## 常见问题

### 忘记密码怎么办？

本工具为单用户本地部署，**未提供在线密码找回机制**。如忘记密码，请按以下方式处理：

1. **优先方案**：若已启用自动备份或手动备份，按「数据恢复」流程用备份文件恢复到一个已知密码的历史版本
2. **兜底方案**：如备份也无法找回，需停止应用、删除数据库文件（`prisma/dev.db` 或 Docker 卷中的 `wealth.db`）后重新初始化。此操作将导致所有数据丢失，请谨慎操作

### 行情同步失败怎么排查？

1. 确认 AKShare 是否安装：`python3 -c "import akshare"`
2. 确认当日是否为交易日（自动跳过非交易日）
3. 查看服务端日志，确认 `market-cron` 输出
4. 手动触发同步：访问「投资」页面点击「手动同步行情」按钮
5. 如 AKShare 持续不可用，系统会自动降级为 HTTP 兜底，但数据可能不够实时

### deploy.sh 执行失败怎么排查？

1. **Docker 未启动**：确认 Docker Desktop 或 Docker 守护进程正在运行：`docker info`
2. **端口被占用**：检查端口是否已被占用：`lsof -i :3000`（或指定端口），更换端口后重试：`PORT=8080 ./deploy.sh`
3. **首次构建耗时较长**：基础镜像下载和依赖安装可能需要数分钟，请耐心等待或检查网络连接
4. **查看详细日志**：执行 `./deploy.sh logs` 或 `docker logs wealth-terminal` 获取容器输出
5. **Node / openssl 缺失（local 模式）**：`local` 模式需要 Node 18+；密钥生成若 node 不可用会尝试 openssl，两者均缺失时需先安装

### 如何修改服务端口？

- **一键部署**：`PORT=8080 ./deploy.sh`（默认 3000）
- **本地运行**：`PORT=8080 npm start`（默认 3000）
- **Docker 手动部署**：修改 `docker-compose.yml` 中的端口映射，例如 `"8080:3000"`

### 数据文件在哪？

| 部署方式 | 数据库文件位置 | 备份文件位置 |
|----------|--------------|--------------|
| 本地运行 | `prisma/dev.db`（项目目录下） | `./backups/`（项目目录下） |
| Docker | `/app/data/wealth.db`（容器内，通过 `wealth-data` 卷持久化） | `/app/backups/`（容器内，通过 `wealth-backups` 卷持久化） |

---

## 已知限制

以下限制与质检报告口径一致，当前版本未做修复：

1. **复权净值未做**：投资净值不做复权处理，波动告警可能因除权除息触发误报。已在告警文案中提示人工确认。
2. **AKShare 单源**：行情同步仅依赖 AKShare 单源 + HTTP 兜底，未做多源抽象与切换。
3. **真机适配未实测**：手机端适配基于 DevTools 模拟验证，未在真实 iOS/Android 设备上实测。
4. **首屏性能未实测**：LCP/FCP 等首屏性能指标受沙箱资源限制未实测，标注为「需真机/DevTools 验证」。

---

## 目录结构

```
my-app/
├── prisma/
│   ├── schema.prisma          # 数据库模型定义（含 12+ 张业务表）
│   └── seed.ts                # 初始数据种子
├── scripts/
│   ├── verify-m1.ts           # M1 核心规则自验
│   ├── verify-m2.ts           # M2 验收项自验
│   ├── verify-m3.ts           # M3 功能与修复自验
│   ├── verify-m4.ts           # M4 端到端集成自验
│   ├── verify-wal-checkpoint.*# WAL 一致性验证脚本
│   ├── akshare_fetch.py       # AKShare 行情拉取
│   ├── akshare_calendar.py    # 交易日历判定
│   └── market-cron.ts         # 定时任务独立运行入口
├── src/
│   ├── app/                   # Next.js App Router 页面与 API
│   │   ├── dashboard/         # 财富看板
│   │   ├── accounts/          # 账户管理
│   │   ├── transactions/      # 收支流水
│   │   ├── transfer/          # 账户转账
│   │   ├── investments/       # 投资标的
│   │   ├── physical-assets/   # 实物资产
│   │   ├── insurances/        # 保单
│   │   ├── liabilities/       # 负债
│   │   ├── reports/           # 收支报表
│   │   ├── target-config/     # 目标配置与再平衡
│   │   ├── history/           # 变更历史
│   │   ├── export/            # Excel 导出
│   │   ├── backup/            # 数据备份
│   │   ├── settings/          # 系统设置
│   │   ├── help/              # 使用帮助
│   │   ├── more/              # 「更多」聚合页
│   │   ├── setup/             # 首次初始化
│   │   ├── login/             # 登录
│   │   └── api/               # 后端 API 路由
│   ├── components/            # 公共组件（底部导航、页面头部等）
│   ├── lib/                   # 公共逻辑（认证、余额计算、行情同步、掩码等）
│   └── types/                 # TypeScript 类型声明
├── .env.example               # 环境变量示例
├── docker-compose.yml         # Docker Compose 配置
├── Dockerfile                 # Docker 镜像构建
├── package.json               # 依赖与脚本
└── README.md                  # 本文件
```

---

## 免责声明

本工具仅为个人资产台账记录，不构成任何投资建议。市场有风险，投资需谨慎。

---

> 详细交付说明与自验记录见 `DELIVERY.md`。
