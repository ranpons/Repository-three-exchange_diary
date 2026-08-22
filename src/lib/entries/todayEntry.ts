import "server-only";

import { dateInJapan } from "@/lib/japanDate";
import {
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

export async function hasSubmittedDiaryToday() {
  if (!isSupabaseConfigured()) {
    return false;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return false;
    }

    const { count, error } = await supabase
      .from("entries")
      .select("id", { count: "exact", head: true })
      .eq("author_id", user.id)
      .eq("entry_date", dateInJapan());

    if (error) {
      console.error("Today's diary lookup failed", {
        code: error.code,
        message: error.message,
      });
      return false;
    }

    return (count ?? 0) > 0;
  } catch (error) {
    console.error("Today's diary lookup failed", error);
    return false;
  }
}
