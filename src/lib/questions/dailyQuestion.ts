import "server-only";

import { randomUUID } from "crypto";

import {
  fallbackQuestionFor,
  generateDiaryQuestion,
  isDiaryAiConfigured,
} from "@/lib/ai/diaryAssistant";
import { dateInJapan } from "@/lib/japanDate";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

export const MAX_DAILY_QUESTION_SHUFFLES = 2;

export type DailyQuestion = {
  id: string;
  text: string;
  source: "ai" | "fallback" | "manual";
  shuffleIndex: number;
  remainingShuffles: number;
  notice?: string;
};

const DEVELOPMENT_QUESTION_IDS = [
  "11111111-1111-4111-8111-111111111111",
  "11111111-1111-4111-8111-111111111112",
  "11111111-1111-4111-8111-111111111113",
];
const DEVELOPMENT_QUESTION = "今日、心に残ったことを一つだけ教えてください。";

const demoQuestions = new Map<string, Promise<DailyQuestion>>();

function normalizeShuffleIndex(value: number) {
  if (!Number.isInteger(value)) {
    return 0;
  }

  return Math.min(Math.max(value, 0), MAX_DAILY_QUESTION_SHUFFLES);
}

function sourceValue(value: unknown): DailyQuestion["source"] {
  return value === "ai" || value === "fallback" ? value : "manual";
}

function withShuffleMetadata(
  question: Omit<DailyQuestion, "shuffleIndex" | "remainingShuffles">,
  shuffleIndex: number,
): DailyQuestion {
  return {
    ...question,
    shuffleIndex,
    remainingShuffles: MAX_DAILY_QUESTION_SHUFFLES - shuffleIndex,
  };
}

async function createDemoQuestion(date: string, shuffleIndex: number) {
  const earlierQuestions = await Promise.all(
    Array.from({ length: shuffleIndex }, (_, index) =>
      getDemoQuestion(date, index),
    ),
  );
  const generated = await generateDiaryQuestion({
    date,
    recentQuestions: earlierQuestions.map((question) => question.text),
    variation: shuffleIndex,
  });

  return withShuffleMetadata(
    {
      id: DEVELOPMENT_QUESTION_IDS[shuffleIndex],
      text: generated.text,
      source: generated.source,
      notice: isDiaryAiConfigured()
        ? "質問はAIで生成しました。ローカル確認モードでは再読み込みすると最初のお題に戻ります。"
        : "HUGGINGFACE_API_KEY未設定のため、固定候補から質問を選んでいます。",
    },
    shuffleIndex,
  );
}

function getDemoQuestion(date: string, requestedShuffleIndex: number) {
  const shuffleIndex = normalizeShuffleIndex(requestedShuffleIndex);
  const key = `${date}:${shuffleIndex}`;
  const existing = demoQuestions.get(key);

  if (existing) {
    return existing;
  }

  const created = createDemoQuestion(date, shuffleIndex);
  demoQuestions.set(key, created);
  return created;
}

async function selectedShuffleIndexForCurrentUser(date: string) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return 0;
    }

    const { data, error } = await supabase
      .from("user_daily_question_choices")
      .select("shuffle_index")
      .eq("user_id", user.id)
      .eq("question_date", date)
      .maybeSingle();

    if (error) {
      console.error("Daily question choice read failed", {
        code: error.code,
        message: error.message,
      });
      return 0;
    }

    return normalizeShuffleIndex(Number(data?.shuffle_index ?? 0));
  } catch (error) {
    console.error("Daily question choice read failed", error);
    return 0;
  }
}

async function getSharedQuestion(date: string, requestedShuffleIndex: number) {
  const shuffleIndex = normalizeShuffleIndex(requestedShuffleIndex);

  if (!isSupabaseConfigured()) {
    return getDemoQuestion(date, shuffleIndex);
  }

  if (!isSupabaseAdminConfigured()) {
    return withShuffleMetadata(
      {
        id: DEVELOPMENT_QUESTION_IDS[shuffleIndex],
        text:
          shuffleIndex === 0
            ? DEVELOPMENT_QUESTION
            : fallbackQuestionFor(date, shuffleIndex),
        source: shuffleIndex === 0 ? "manual" : "fallback",
        notice:
          "日次AI質問とお題変更をSupabaseへ保存するには、サーバー専用のSUPABASE_SECRET_KEYが必要です。",
      },
      shuffleIndex,
    );
  }

  const supabase = createSupabaseAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from("questions")
    .select("id, body, source, shuffle_index")
    .eq("question_date", date)
    .eq("shuffle_index", shuffleIndex)
    .maybeSingle();

  if (existingError) {
    console.error("Supabase daily question read failed", {
      code: existingError.code,
      message: existingError.message,
      details: existingError.details,
      hint: existingError.hint,
    });

    const developmentNotice =
      process.env.NODE_ENV === "development"
        ? `Supabase接続エラー（${existingError.code || "UNKNOWN"}）: ${existingError.message}。006_question_shuffle.sqlを実行してください。`
        : "今日の質問を取得できませんでした。管理者へ連絡してください。";

    return withShuffleMetadata(
      {
        id: DEVELOPMENT_QUESTION_IDS[shuffleIndex],
        text:
          shuffleIndex === 0
            ? DEVELOPMENT_QUESTION
            : fallbackQuestionFor(date, shuffleIndex),
        source: shuffleIndex === 0 ? "manual" : "fallback",
        notice: developmentNotice,
      },
      shuffleIndex,
    );
  }

  if (existing) {
    return withShuffleMetadata(
      {
        id: existing.id as string,
        text: existing.body as string,
        source: sourceValue(existing.source),
      },
      shuffleIndex,
    );
  }

  const { data: recent } = await supabase
    .from("questions")
    .select("body")
    .not("question_date", "is", null)
    .order("question_date", { ascending: false })
    .order("shuffle_index", { ascending: false })
    .limit(12);
  const generated = await generateDiaryQuestion({
    date,
    recentQuestions: (recent ?? []).map((row) => row.body as string),
    variation: shuffleIndex,
  });
  const id = randomUUID();
  const { data: inserted, error: insertError } = await supabase
    .from("questions")
    .insert({
      id,
      body: generated.text,
      question_date: date,
      shuffle_index: shuffleIndex,
      source: generated.source,
      status: "open",
    })
    .select("id, body, source, shuffle_index")
    .single();

  if (!insertError && inserted) {
    return withShuffleMetadata(
      {
        id: inserted.id as string,
        text: inserted.body as string,
        source: sourceValue(inserted.source),
      },
      shuffleIndex,
    );
  }

  if (insertError) {
    console.error("Supabase daily question insert failed", {
      code: insertError.code,
      message: insertError.message,
      details: insertError.details,
      hint: insertError.hint,
    });
  }

  // Another request can create the shared variant while the AI is responding.
  const { data: concurrent } = await supabase
    .from("questions")
    .select("id, body, source, shuffle_index")
    .eq("question_date", date)
    .eq("shuffle_index", shuffleIndex)
    .single();

  if (concurrent) {
    return withShuffleMetadata(
      {
        id: concurrent.id as string,
        text: concurrent.body as string,
        source: sourceValue(concurrent.source),
      },
      shuffleIndex,
    );
  }

  return withShuffleMetadata(
    {
      id: DEVELOPMENT_QUESTION_IDS[shuffleIndex],
      text:
        shuffleIndex === 0
          ? DEVELOPMENT_QUESTION
          : fallbackQuestionFor(date, shuffleIndex),
      source: shuffleIndex === 0 ? "manual" : "fallback",
      notice: "今日の質問を保存できなかったため、開発用の質問を表示しています。",
    },
    shuffleIndex,
  );
}

export async function getDailyQuestionForShuffleIndex(shuffleIndex: number) {
  return getSharedQuestion(dateInJapan(), shuffleIndex);
}

export async function getDailyQuestion(): Promise<DailyQuestion> {
  const date = dateInJapan();

  if (!isSupabaseConfigured()) {
    return getDemoQuestion(date, 0);
  }

  const shuffleIndex = await selectedShuffleIndexForCurrentUser(date);
  return getSharedQuestion(date, shuffleIndex);
}
