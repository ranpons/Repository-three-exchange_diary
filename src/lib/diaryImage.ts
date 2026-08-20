import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;

const SIGNED_IMAGE_URL_LIFETIME_SECONDS = 60 * 60;

export async function getSignedDiaryImageUrl(
  supabase: SupabaseServerClient,
  imagePath: string | null,
) {
  if (!imagePath) {
    return null;
  }

  const { data, error } = await supabase.storage
    .from("diary-images")
    .createSignedUrl(imagePath, SIGNED_IMAGE_URL_LIFETIME_SECONDS);

  return error ? null : data.signedUrl;
}
