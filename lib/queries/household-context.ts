import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Fetches the current user's household id and the default scenario id.
 * Bootstraps the household via the ensure_household() RPC if missing.
 */
export async function loadHouseholdContext() {
  const supabase = createSupabaseServerClient();
  const { data: householdId, error: hErr } = await supabase.rpc("ensure_household");
  if (hErr || !householdId) throw hErr ?? new Error("No household");

  const { data: scenario, error: sErr } = await supabase
    .from("scenarios")
    .select("id")
    .eq("household_id", householdId as string)
    .eq("is_default", true)
    .maybeSingle();

  if (sErr) throw sErr;

  let scenarioId = scenario?.id as string | undefined;
  if (!scenarioId) {
    // Fallback in the unlikely case the bootstrap trigger didn't run.
    const { data, error } = await supabase
      .from("scenarios")
      .insert({
        household_id: householdId as string,
        name: "Default",
        is_default: true,
      })
      .select("id")
      .single();
    if (error) throw error;
    scenarioId = data.id as string;
  }

  return { supabase, householdId: householdId as string, scenarioId };
}
