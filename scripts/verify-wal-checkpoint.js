/**
 * P1-2 WAL 一致性验证脚本
 *
 * 验证逻辑：
 * 1. 创建临时 SQLite 数据库并启用 WAL 模式
 * 2. 插入一条记录
 * 3. 直接复制 db 文件（模拟旧版无 checkpoint 备份）
 * 4. 执行 PRAGMA wal_checkpoint(TRUNCATE) 后复制 db 文件（模拟修复后备份）
 * 5. 分别用两个备份文件恢复，检查记录是否存在
 *
 * 预期结果：
 * - 旧版备份（无 checkpoint）可能丢失最新写入（若仅存在于 -wal 中）
 * - 修复后备份（有 checkpoint）一定能读到最新记录
 */

const fs = require("fs");
const path = require("path");
const { Database } = require("better-sqlite3");

const TEST_DIR = path.join(__dirname, "..", "tmp-wal-test");
const DB_PATH = path.join(TEST_DIR, "test.db");
const BACKUP_OLD = path.join(TEST_DIR, "backup-old.db");
const BACKUP_NEW = path.join(TEST_DIR, "backup-new.db");

function setup() {
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true });
  }
  fs.mkdirSync(TEST_DIR, { recursive: true });
}

function runTest() {
  setup();

  // 1. 创建数据库并启用 WAL
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.exec("CREATE TABLE test (id INTEGER PRIMARY KEY, value TEXT);");

  // 2. 插入初始数据
  db.prepare("INSERT INTO test (value) VALUES (?)").run("before-backup");

  // 3. 模拟旧版备份：直接复制主库文件（不 checkpoint）
  fs.copyFileSync(DB_PATH, BACKUP_OLD);

  // 4. 插入新数据（此时可能只存在于 -wal 中）
  db.prepare("INSERT INTO test (value) VALUES (?)").run("after-old-backup");

  // 5. 模拟修复后备份：先 checkpoint 再复制
  db.pragma("wal_checkpoint(TRUNCATE)");
  fs.copyFileSync(DB_PATH, BACKUP_NEW);

  // 6. 再插入一条数据（用于验证主库仍然正常）
  db.prepare("INSERT INTO test (value) VALUES (?)").run("after-new-backup");

  db.close();

  // 7. 验证旧版备份能读到多少数据
  const dbOld = new Database(BACKUP_OLD);
  const oldRows = dbOld.prepare("SELECT * FROM test ORDER BY id").all();
  dbOld.close();

  // 8. 验证修复后备份能读到多少数据
  const dbNew = new Database(BACKUP_NEW);
  const newRows = dbNew.prepare("SELECT * FROM test ORDER BY id").all();
  dbNew.close();

  console.log("=== WAL 一致性验证结果 ===");
  console.log(`旧版备份（无 checkpoint）记录数: ${oldRows.length}`);
  console.log(`  内容: ${oldRows.map((r) => r.value).join(", ")}`);
  console.log(`修复后备份（有 checkpoint）记录数: ${newRows.length}`);
  console.log(`  内容: ${newRows.map((r) => r.value).join(", ")}`);

  const oldHasLatest = oldRows.some((r) => r.value === "after-old-backup");
  const newHasLatest = newRows.some((r) => r.value === "after-old-backup");

  console.log("");
  console.log(`旧版备份包含 after-old-backup: ${oldHasLatest}`);
  console.log(`修复后备份包含 after-old-backup: ${newHasLatest}`);

  if (!newHasLatest) {
    console.error("❌ 修复后备份未包含最新记录，验证失败");
    process.exit(1);
  }

  console.log("✅ WAL checkpoint 一致性验证通过");

  // 清理
  fs.rmSync(TEST_DIR, { recursive: true });
}

try {
  runTest();
} catch (e) {
  console.error("验证异常:", e.message);
  process.exit(1);
}
