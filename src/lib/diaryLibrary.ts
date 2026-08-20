import "server-only";

import {
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

export type MyDiary = {
  entryId: string;
  question: string;
  body: string;
  writtenAt: string;
  matched: boolean;
  receivedComment: string | null;
  commentReceivedAt: string | null;
};

export type FavoriteDiary = {
  exchangeId: string;
  question: string;
  body: string;
  exchangedAt: string;
};

type MyDiaryRow = {
  entry_id: string;
  question_body: string;
  diary_body: string;
  written_at: string;
  is_matched: boolean;
  received_comment: string | null;
  comment_received_at: string | null;
};

type FavoriteDiaryRow = {
  exchange_id: string;
  question_body: string;
  diary_body: string;
  exchanged_at: string;
};

export type DiaryLibraryResult = {
  myDiaries: MyDiary[];
  favoriteDiaries: FavoriteDiary[];
  demoMode: boolean;
  error: string | null;
};

export async function getDiaryLibrary(): Promise<DiaryLibraryResult> {
  if (!isSupabaseConfigured()) {
    const now = new Date().toISOString();

    return {
      demoMode: true,
      error: null,
      myDiaries: [
        {
          entryId: "demo-own-entry",
          question: "今日、心に残ったことを一つだけ教えてください。",
          body: "研究室で行き詰まっていたところを、先輩が一緒に整理してくれました。",
          writtenAt: now,
          matched: true,
          receivedComment:
            "一人で抱え込まず相談できたことも、助けてくれた先輩も素敵ですね。",
          commentReceivedAt: now,
        },
      ],
      favoriteDiaries: [
        {
          exchangeId: "demo-favorite-exchange",
          question: "今日、心に残ったことを一つだけ教えてください。",
          body: "帰り道で見た夕焼けがきれいでした。少し立ち止まる時間を大切にしたいです。",
          exchangedAt: now,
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
        myDiaries: [],
        favoriteDiaries: [],
        demoMode: false,
        error: "日記を振り返るにはログインが必要です。",
      };
    }

    const [myDiariesResult, favoriteDiariesResult] = await Promise.all([
      supabase.rpc("get_my_diaries"),
      supabase.rpc("get_favorite_diaries"),
    ]);

    if (myDiariesResult.error || favoriteDiariesResult.error) {
      return {
        myDiaries: [],
        favoriteDiaries: [],
        demoMode: false,
        error:
          "日記を取得できませんでした。Supabaseに004_received_diaries.sqlが適用されているか確認してください。",
      };
    }

    const myRows = (myDiariesResult.data ?? []) as MyDiaryRow[];
    const favoriteRows = (favoriteDiariesResult.data ?? []) as FavoriteDiaryRow[];

    return {
      demoMode: false,
      error: null,
      myDiaries: myRows.map((row) => ({
        entryId: row.entry_id,
        question: row.question_body,
        body: row.diary_body,
        writtenAt: row.written_at,
        matched: row.is_matched,
        receivedComment: row.received_comment,
        commentReceivedAt: row.comment_received_at,
      })),
      favoriteDiaries: favoriteRows.map((row) => ({
        exchangeId: row.exchange_id,
        question: row.question_body,
        body: row.diary_body,
        exchangedAt: row.exchanged_at,
      })),
    };
  } catch {
    return {
      myDiaries: [],
      favoriteDiaries: [],
      demoMode: false,
      error: "日記の取得中に問題が起きました。再読み込みしてください。",
    };
  }
}
