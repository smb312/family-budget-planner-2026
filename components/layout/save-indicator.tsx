"use client";
import { Check, Loader2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SaveState } from "@/lib/hooks/use-auto-save";

export function SaveIndicator({ state, className }: { state: SaveState; className?: string }) {
  if (state === "idle") return <span className={cn("text-xs text-transparent select-none", className)}>·</span>;
  if (state === "saving")
    return (
      <span className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", className)}>
        <Loader2 className="h-3 w-3 animate-spin" /> Saving…
      </span>
    );
  if (state === "saved")
    return (
      <span className={cn("inline-flex items-center gap-1 text-xs text-emerald-600 animate-fade-out", className)}>
        <Check className="h-3 w-3" /> Saved
      </span>
    );
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs text-destructive", className)}>
      <AlertCircle className="h-3 w-3" /> Error
    </span>
  );
}
