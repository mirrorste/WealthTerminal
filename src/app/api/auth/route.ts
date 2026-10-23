import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  hashPassword,
  verifyPassword,
  createToken,
  setSessionCookie,
  clearSessionCookie,
  isUserSetup,
  getSession,
} from "@/lib/auth";

export async function GET() {
  const setup = await isUserSetup();
  const session = await getSession();
  return NextResponse.json({
    setup,
    authenticated: !!session,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { action, password, newPassword } = body;

  if (action === "setup") {
    const setup = await isUserSetup();
    if (setup) {
      return NextResponse.json(
        { error: "已存在用户，无法再次设置" },
        { status: 400 }
      );
    }
    if (!password || password.length < 6 || password.length > 20) {
      return NextResponse.json(
        { error: "密码长度需为 6-20 位" },
        { status: 400 }
      );
    }
    const hashed = await hashPassword(password);
    await prisma.user.create({ data: { password: hashed } });
    const token = await createToken();
    await setSessionCookie(token);
    return NextResponse.json({ success: true });
  }

  if (action === "login") {
    const user = await prisma.user.findFirst();
    if (!user) {
      return NextResponse.json(
        { error: "未设置密码，请先初始化" },
        { status: 400 }
      );
    }
    const valid = await verifyPassword(password, user.password);
    if (!valid) {
      return NextResponse.json({ error: "密码错误" }, { status: 401 });
    }
    const token = await createToken();
    await setSessionCookie(token);
    return NextResponse.json({ success: true });
  }

  if (action === "logout") {
    await clearSessionCookie();
    return NextResponse.json({ success: true });
  }

  if (action === "change_password") {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }
    const user = await prisma.user.findFirst();
    if (!user) {
      return NextResponse.json({ error: "用户不存在" }, { status: 404 });
    }
    const valid = await verifyPassword(password, user.password);
    if (!valid) {
      return NextResponse.json({ error: "原密码错误" }, { status: 401 });
    }
    if (!newPassword || newPassword.length < 6 || newPassword.length > 20) {
      return NextResponse.json(
        { error: "新密码长度需为 6-20 位" },
        { status: 400 }
      );
    }
    const hashed = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashed },
    });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
