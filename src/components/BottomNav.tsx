"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Home, Wallet, PieChart, MoreHorizontal } from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "首页", icon: Home },
  { href: "/accounts", label: "账户", icon: Wallet },
  { href: "/investments", label: "投资", icon: PieChart },
  { href: "/more", label: "更多", icon: MoreHorizontal },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50 md:hidden">
      <div className="flex justify-around items-center h-14 max-w-lg mx-auto">
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center w-full h-full min-h-[44px] ${
                isActive ? "text-blue-600" : "text-gray-400"
              }`}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-[10px] mt-0.5">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
