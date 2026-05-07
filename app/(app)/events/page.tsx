import { loadHouseholdContext } from "@/lib/queries/household-context";
import type { Account, OneTimeEvent } from "@/lib/supabase/types";
import { EventsClient } from "./events-client";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const { supabase, householdId, scenarioId } = await loadHouseholdContext();

  const [{ data: rows }, { data: accountRows }] = await Promise.all([
    supabase
      .from("one_time_events")
      .select("*")
      .eq("scenario_id", scenarioId)
      .order("month", { ascending: true }),
    supabase
      .from("accounts")
      .select("*")
      .order("display_order", { ascending: true }),
  ]);

  const events: OneTimeEvent[] = (rows ?? []).map((r: OneTimeEvent) => ({
    ...r,
    amount: Number(r.amount),
  }));

  return (
    <EventsClient
      householdId={householdId}
      scenarioId={scenarioId}
      initialEvents={events}
      accounts={(accountRows ?? []) as Account[]}
    />
  );
}
