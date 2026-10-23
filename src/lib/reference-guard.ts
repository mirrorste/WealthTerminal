/**
 * 统一引用保护策略（M2 质检 P2-3 修复）
 *
 * 背景：账户删除原先对「有流水」直接返回 400 且无归档入口，而投资标的
 * 删除则直接软删除，两条路径行为不一致，用户无法完成归档操作。
 *
 * 统一口径（全站所有被引用实体一致适用）：
 *   1. 存在引用记录 → 执行归档（软删除 deletedAt），返回 { archived: true }，
 *      并在 message 中说明"已归档，数据保留可查"；
 *   2. 无引用记录 → 执行物理删除，返回 { deleted: true }；
 *   3. 显式传 mode=archive → 无条件归档，不做物理删除。
 *
 * 该策略由 verify-m2 / verify-m3 自验脚本断言（编号 P2-3）。
 */

export type ReferenceGuardAction =
  | { mode: "delete"; referenced: true; referenceCount: number }
  | { mode: "delete"; referenced: false; referenceCount: 0 }
  | { mode: "archive" };

export type ReferenceGuardResult =
  | { kind: "archive"; archived: true; deleted: false; referenceCount: number }
  | { kind: "delete"; archived: false; deleted: true; referenceCount: 0 };

/**
 * 依据引用数量决定「归档」还是「物理删除」。
 * @param referenceCount 引用该记录的关联记录条数（调用方自行统计）
 * @param mode URL 上的 mode 参数：archive=强制归档，其余按默认策略
 */
export function decideReferenceAction(
  referenceCount: number,
  mode?: string | null
): ReferenceGuardResult {
  const forced = mode === "archive";
  const referenced = referenceCount > 0;

  if (forced || referenced) {
    return { kind: "archive", archived: true, deleted: false, referenceCount };
  }
  return { kind: "delete", archived: false, deleted: true, referenceCount: 0 };
}

/** 统一的响应体形状，便于前端区分「归档」与「删除」两个入口 */
export function guardResponseBody(result: ReferenceGuardResult, entityName: string) {
  if (result.kind === "archive") {
    return {
      success: true,
      archived: true,
      deleted: false,
      referenceCount: result.referenceCount,
      message: `${entityName}已被 ${result.referenceCount} 条记录引用，已归档（数据保留可查，未物理删除）。如需查看历史数据请使用归档视图。`,
    };
  }
  return {
    success: true,
    archived: false,
    deleted: true,
    referenceCount: 0,
    message: `${entityName}无关联记录，已物理删除。`,
  };
}