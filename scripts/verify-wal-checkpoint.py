#!/usr/bin/env python3
"""
P1-2 WAL 一致性验证脚本

验证逻辑：
1. 创建临时 SQLite 数据库并启用 WAL 模式
2. 创建表并插入初始数据，确保 WAL 非空
3. 模拟旧版备份：仅复制 .db 主文件（不复制 .db-wal）
4. 模拟修复后备份：PRAGMA wal_checkpoint(TRUNCATE) 后仅复制 .db 主文件
5. 分别打开两个备份，检查数据完整性

预期结果：
- 旧版备份（无 checkpoint、不复制 WAL）会丢失 WAL 中的未落盘数据，甚至表结构
- 修复后备份（checkpoint 后）仅复制 .db 即可得到完整数据
"""

import sqlite3
import shutil
import os
import tempfile

TEST_DIR = tempfile.mkdtemp(prefix="wal_test_")
DB_PATH = os.path.join(TEST_DIR, "test.db")
BACKUP_OLD = os.path.join(TEST_DIR, "backup-old.db")
BACKUP_NEW = os.path.join(TEST_DIR, "backup-new.db")

def run_test():
    # 1. 创建数据库并启用 WAL
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("CREATE TABLE test (id INTEGER PRIMARY KEY, value TEXT);")
    conn.commit()

    # 2. 插入初始数据并 checkpoint，让表结构落盘
    conn.execute("INSERT INTO test (value) VALUES ('before-backup');")
    conn.commit()
    conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
    conn.commit()

    # 3. 再插入新数据（此时数据在 WAL 中）
    conn.execute("INSERT INTO test (value) VALUES ('after-old-backup');")
    conn.commit()

    # 验证 WAL 非空
    wal_path = DB_PATH + "-wal"
    wal_size = os.path.getsize(wal_path)
    print(f"WAL 文件大小: {wal_size} bytes")

    # 4. 模拟旧版备份：只复制 .db，不复制 .db-wal
    shutil.copy2(DB_PATH, BACKUP_OLD)

    # 5. 模拟修复后备份：checkpoint 后只复制 .db
    conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
    conn.commit()
    shutil.copy2(DB_PATH, BACKUP_NEW)
    conn.close()

    # 6. 验证旧版备份
    old_rows = []
    try:
        conn_old = sqlite3.connect(BACKUP_OLD)
        cur_old = conn_old.execute("SELECT * FROM test ORDER BY id;")
        old_rows = cur_old.fetchall()
        conn_old.close()
    except Exception as e:
        print(f"旧版备份打开异常: {e}")

    # 7. 验证修复后备份
    new_rows = []
    try:
        conn_new = sqlite3.connect(BACKUP_NEW)
        cur_new = conn_new.execute("SELECT * FROM test ORDER BY id;")
        new_rows = cur_new.fetchall()
        conn_new.close()
    except Exception as e:
        print(f"修复后备份打开异常: {e}")

    print("\n=== WAL 一致性验证结果 ===")
    print(f"旧版备份（无 checkpoint、不复制 WAL）记录数: {len(old_rows)}")
    print(f"  内容: {', '.join([r[1] for r in old_rows])}")
    print(f"修复后备份（checkpoint 后仅复制 .db）记录数: {len(new_rows)}")
    print(f"  内容: {', '.join([r[1] for r in new_rows])}")

    old_has_latest = any(r[1] == "after-old-backup" for r in old_rows)
    new_has_latest = any(r[1] == "after-old-backup" for r in new_rows)

    print(f"\n旧版备份包含 after-old-backup: {old_has_latest}")
    print(f"修复后备份包含 after-old-backup: {new_has_latest}")

    if not new_has_latest:
        print("❌ 修复后备份未包含最新记录，验证失败")
        return False

    print("✅ WAL checkpoint 一致性验证通过")
    return True

if __name__ == "__main__":
    try:
        ok = run_test()
    except Exception as e:
        print(f"验证异常: {e}")
        ok = False
    finally:
        shutil.rmtree(TEST_DIR, ignore_errors=True)

    if not ok:
        exit(1)
