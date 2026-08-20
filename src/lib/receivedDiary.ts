import "server-only";

import { getDemoReceivedDiaryComment } from "@/lib/demoReceivedDiary";
import { getSignedDiaryImageUrl } from "@/lib/diaryImage";
import {
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

export type ReceivedDiary = {
  exchangeId: string;
  question: string;
  body: string;
  imageUrl: string | null;
  exchangedAt: string;
  sentComment: string | null;
  favorite: boolean;
};

type ReceivedDiaryRow = {
  exchange_id: string;
  question_body: string;
  diary_body: string;
  diary_image_path: string | null;
  exchanged_at: string;
  sent_comment: string | null;
  is_favorite: boolean;
};

export type ReceivedDiaryResult = {
  diaries: ReceivedDiary[];
  demoMode: boolean;
  error: string | null;
};

export async function getReceivedDiaries(): Promise<ReceivedDiaryResult> {
  if (!isSupabaseConfigured()) {
    const sentComment = await getDemoReceivedDiaryComment();

    return {
      demoMode: true,
      error: null,
      diaries: [
        {
          exchangeId: "demo-exchange",
          question: "今日、心に残ったことを一つだけ教えてください。",
          body: "帰り道で見た夕焼けがきれいでした。忙しい日でも、少し立ち止まる時間を大切にしたいと思いました。",
          imageUrl: "/demo-diary-image.svg",
          exchangedAt: new Date().toISOString(),
          sentComment,
          favorite: false,
        },
      ],
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        diaries: [],
        demoMode: false,
        error: "届いた日記を見るにはログインが必要です。",
      };
    }

    const { data, error } = await supabase.rpc("get_received_diaries");

    if (error) {
      return {
        diaries: [],
        demoMode: false,
        error:
          "届いた日記を取得できませんでした。Supabaseに004_exchange_delivery.sqlと005_received_diaries.sqlが適用されているか確認してください。",
      };
    }

    const rows = (data ?? []) as ReceivedDiaryRow[];

    const diaries = await Promise.all(
      rows.map(async (row) => ({
        exchangeId: row.exchange_id,
        question: row.question_body,
        body: row.diary_body,
        imageUrl: await getSignedDiaryImageUrl(
          supabase,
          row.diary_image_path,
        ),
        exchangedAt: row.exchanged_at,
        sentComment: row.sent_comment,
        favorite: row.is_favorite,
      })),
    );

    return {
      demoMode: false,
      error: null,
      diaries,
    };
  } catch {
    return {
      diaries: [],
      demoMode: false,
      error: "届いた日記の取得中に問題が起きました。再読み込みしてください。",
    };
  }
}
