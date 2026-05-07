"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  TrendingUp,
  ShoppingCart,
  CalendarRange,
  Table,
  GitBranch,
} from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/income", label: "Income", icon: TrendingUp },
  { href: "/expenses", label: "Expenses", icon: ShoppingCart },
  { href: "/events", label: "One-Time Events", icon: CalendarRange },
  { href: "/monthly", label: "Monthly View", icon: Table },
  { href: "/scenarios", label: "Scenarios", icon: GitBranch },
];

export function Sidebar() {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-1 p-3">
      <div className="px-3 pb-3 text-sm font-semibold">Family Budget</div>
      {items.map(({ href, label, icon: Icon }) => {
        const active = path === href || path.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
              active ? "bg-accent text-accent-foreground" : "hover:bg-accent/50"
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
