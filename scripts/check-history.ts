import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
async function main() {
  const all = await p.changeHistory.findMany();
  console.log("total:", all.length);
  for (const e of all) {
    console.log(`  - ${e.tableName} #${e.recordId} ${e.action}: ${e.summary}`);
  }
}
main().finally(() => p.$disconnect());
