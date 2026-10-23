import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("开始预置数据...");

  // 清理投资/实物/保险/负债/目标配置（M1阶段这些不展示，但schema存在）
  // 这里不预置具体数据，只确保schema可正常初始化

  console.log("预置数据完成。");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
