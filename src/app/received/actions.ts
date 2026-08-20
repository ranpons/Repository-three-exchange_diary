"use server";

import { revalidatePath } from "next/cache";

import {
  getDemoReceivedDiaryComment,
  saveDemoReceivedDiaryComment,
} from "@/lib/demoReceivedDiary";
import { MAX_RECEIVED_DIARY_COMMENT_LENGTH } from "@/lib/receivedDiaryComment";
import {
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

export type CommentState = {
  status: "idle" | "success" | "error";
  message: string;
  comment: string;
};

export type FavoriteState = {
  status: "idle" | "success" | "error";
  message: string;
  favorite: boolean;
};

function textValue(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value : "";
}

export async function sendReceivedDiaryComment(
  _previousState: CommentState,
  formData: FormData,
): Promise<CommentState> {
  const exchangeId = textValue(formData.get("exchangeId"));
  const comment = textValue(formData.get("comment")).trim();

  if (!exchangeId || !comment) {
    return {
      status: "error",
      message: "コメントを入力してください。",
      comment,
    };
  }

  if (comment.length > MAX_RECEIVED_DIARY_COMMENT_LENGTH) {
    return {
      status: "error",
      message: `コメントは${MAX_RECEIVED_DIARY_COMMENT_LENGTH}文字以内で入力してください。`,
      comment,
    };
  }

  if (!isSupabaseConfigured()) {
    if (await getDemoReceivedDiaryComment()) {
      return {
        status: "error",
        message: "この日記にはすでにコメントを送信しています。",
        comment,
      };
    }

    await saveDemoReceivedDiaryComment(comment);
    revalidatePath("/received");
    revalidatePath("/diaries");
    revalidatePath("/bookmarks");

    return {
      status: "success",
      message: "コメントを送信しました（ローカル確認モード）。",
      comment,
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
        status: "error",
        message: "コメントを送るにはログインが必要です。",
        comment,
      };
    }

    const { error } = await supabase.rpc("send_received_diary_comment", {
      p_exchange_id: exchangeId,
      p_comment: comment,
    });

    if (error) {
      return {
        status: "error",
        message: error.message.includes("COMMENT_ALREADY_SENT")
          ? "この日記にはすでにコメントを送信しています。"
          : "コメントを送信できませんでした。もう一度試してください。",
        comment,
      };
    }

    revalidatePath("/received");
    revalidatePath("/diaries");
    revalidatePath("/bookmarks");

    return {
      status: "success",
      message: "コメントを届けました。送信後は変更できません。",
      comment,
    };
  } catch {
    return {
      status: "error",
      message: "コメントの送信中に問題が起きました。",
      comment,
    };
  }
}

export async function setReceivedDiaryFavorite(
  _previousState: FavoriteState,
  formData: FormData,
): Promise<FavoriteState> {
  const exchangeId = textValue(formData.get("exchangeId"));
  const favorite = textValue(formData.get("favorite")) === "true";

  if (!exchangeId) {
    return {
      status: "error",
      message: "対象の日記を確認できませんでした。",
      favorite: !favorite,
    };
  }

  if (!isSupabaseConfigured()) {
    return {
      status: "success",
      message: favorite
        ? "お気に入りに保存しました（ローカル確認モード）。"
        : "お気に入りから外しました（ローカル確認モード）。",
      favorite,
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
        status: "error",
        message: "お気に入りを変更するにはログインが必要です。",
        favorite: !favorite,
      };
    }

    const { error } = await supabase.rpc("set_received_diary_favorite", {
      p_exchange_id: exchangeId,
      p_favorite: favorite,
    });

    if (error) {
      return {
        status: "error",
        message: "お気に入りを変更できませんでした。",
        favorite: !favorite,
      };
    }

    revalidatePath("/received");
    revalidatePath("/diaries");
    revalidatePath("/bookmarks");

    return {
      status: "success",
      message: favorite ? "お気に入りに保存しました。" : "お気に入りから外しました。",
      favorite,
    };
  } catch {
    return {
      status: "error",
      message: "お気に入りの変更中に問題が起きました。",
      favorite: !favorite,
    };
  }
}
