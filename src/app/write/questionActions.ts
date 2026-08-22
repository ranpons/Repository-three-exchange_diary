"use server";

import { revalidatePath } from "next/cache";

import {
  type DailyQuestion,
  getDailyQuestionForShuffleIndex,
  MAX_DAILY_QUESTION_SHUFFLES,
} from "@/lib/questions/dailyQuestion";
import {
  createSupabaseServerClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

export type QuestionShuffleState = {
  status: "idle" | "success" | "error";
  message: string;
  question: DailyQuestion;
};

function numericValue(value: FormDataEntryValue | null) {
  if (typeof value !== "string") {
    return 0;
  }

  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : 0;
}

export async function shuffleDailyQuestion(
  previousState: QuestionShuffleState,
  formData: FormData,
): Promise<QuestionShuffleState> {
  if (previousState.question.remainingShuffles <= 0) {
    return {
      ...previousState,
      status: "error",
      message: "今日のお題はすでに2回変更しています。",
    };
  }

  if (!isSupabaseConfigured()) {
    const currentShuffleIndex = numericValue(formData.get("shuffleIndex"));
    const nextShuffleIndex = Math.min(
      currentShuffleIndex + 1,
      MAX_DAILY_QUESTION_SHUFFLES,
    );
    const question = await getDailyQuestionForShuffleIndex(nextShuffleIndex);

    return {
      status: "success",
      message: "お題を変更しました（ローカル確認モード）。",
      question,
    };
  }

  if (!isSupabaseAdminConfigured()) {
    return {
      ...previousState,
      status: "error",
      message:
        "お題を共通保存するためのSUPABASE_SECRET_KEYが設定されていません。",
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
        ...previousState,
        status: "error",
        message: "お題を変更するにはログインが必要です。",
      };
    }

    const { data, error } = await supabase
      .rpc("advance_daily_question_choice")
      .single();

    if (error || !data) {
      return {
        ...previousState,
        status: "error",
        message: error?.message.includes("SHUFFLE_LIMIT_REACHED")
          ? "今日のお題はすでに2回変更しています。"
          : error?.message.includes("DIARY_ALREADY_SUBMITTED")
            ? "今日の日記は投稿済みのため、お題を変更できません。"
            : "お題を変更できませんでした。Supabaseで006_question_shuffle.sqlを実行したか確認してください。",
      };
    }

    const nextShuffleIndex = numericValue(
      String((data as { shuffle_index?: number }).shuffle_index ?? 0),
    );
    const question = await getDailyQuestionForShuffleIndex(nextShuffleIndex);

    revalidatePath("/write");

    return {
      status: "success",
      message: "お題を変更しました。",
      question,
    };
  } catch (error) {
    console.error("Daily question shuffle failed", error);
    return {
      ...previousState,
      status: "error",
      message: "お題の変更中に問題が起きました。もう一度試してください。",
    };
  }
}
