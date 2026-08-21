import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import {
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

// サインアップ確認・パスワード再設定のメールリンクが着地する共通の受け皿。
//
// - メールテンプレートを token_hash 形式にカスタマイズ済みの場合、
//   `token_hash` と `type` がクエリパラメータで付与される。
// - デフォルトテンプレート(カスタムSMTP未設定のプロジェクト)のままの場合、
//   Supabase側のホスト済み確認ページを経由し、`code` パラメータ付きで
//   ここへリダイレクトされる(PKCEフロー)。カスタムSMTPが無くても
//   動くよう、どちらの形式でも処理できるようにしている。
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = url.searchParams.get("next") ?? "/write";

  if (!isSupabaseConfigured()) {
    redirect("/login?error=confirm_failed");
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      redirect("/login?error=confirm_failed");
    }

    redirect(next);
  }

  if (!tokenHash || !type) {
    redirect("/login?error=confirm_failed");
  }

  const { error } = await supabase.auth.verifyOtp({
    type,
    token_hash: tokenHash,
  });

  if (error) {
    redirect("/login?error=confirm_failed");
  }

  redirect(next);
}
