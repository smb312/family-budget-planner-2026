"use client";
import * as React from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { cn } from "@/lib/utils";

export function AppShell({ email, children }: { email: string; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="grid min-h-screen md:grid-cols-[240px_1fr]">
      <aside
        className={cn(
          "border-r bg-card md:block",
          open ? "fixed inset-y-0 left-0 z-40 w-60 bg-card md:static" : "hidden"
        )}
      >
        <Sidebar />
      </aside>
      {open && (
        <button
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="flex min-h-screen flex-col">
        <Topbar email={email} onToggleSidebar={() => setOpen((v) => !v)} />
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
