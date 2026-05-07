"use client";
import * as React from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { cn } from "@/lib/utils";

type ToastItem = { id: number; title?: string; description?: string; variant?: "default" | "destructive" };

let pushFn: ((t: Omit<ToastItem, "id">) => void) | null = null;
export function toast(t: Omit<ToastItem, "id">) {
  pushFn?.(t);
}

export function Toaster() {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  React.useEffect(() => {
    pushFn = (t) => {
      const id = Date.now() + Math.random();
      setItems((prev) => [...prev, { id, ...t }]);
      setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== id)), 4000);
    };
    return () => { pushFn = null; };
  }, []);

  return (
    <ToastPrimitive.Provider swipeDirection="right">
      {items.map((it) => (
        <ToastPrimitive.Root
          key={it.id}
          className={cn(
            "data-[state=open]:animate-in data-[state=closed]:animate-out fixed bottom-4 right-4 z-50 grid w-80 grid-cols-[1fr] gap-1 rounded-md border p-4 shadow-lg",
            it.variant === "destructive"
              ? "border-destructive bg-destructive text-destructive-foreground"
              : "border bg-background"
          )}
        >
          {it.title ? <ToastPrimitive.Title className="text-sm font-semibold">{it.title}</ToastPrimitive.Title> : null}
          {it.description ? (
            <ToastPrimitive.Description className="text-sm opacity-90">
              {it.description}
            </ToastPrimitive.Description>
          ) : null}
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport className="fixed bottom-0 right-0 z-50 flex max-h-screen w-full flex-col-reverse p-4 sm:bottom-0 sm:right-0 sm:top-auto sm:flex-col md:max-w-[420px]" />
    </ToastPrimitive.Provider>
  );
}
