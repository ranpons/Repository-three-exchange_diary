"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";

import {
  type EntryImageMetadata,
  type SubmissionState,
  validateEntry,
} from "@/lib/entryValidation";
import {
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

type MatchResult = {
  status: "waiting" | "matched" | "already_submitted";
  exchange_id: string | null;
};

function textValue(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value : "";
}

function imageValue(value: FormDataEntryValue | null) {
  if (typeof File === "undefined" || !(value instanceof File) || value.size === 0) {
    return null;
  }

  return value;
}

function imageMetadata(image: File | null): EntryImageMetadata | null {
  if (!image) {
    return null;
  }

  return {
    name: image.name,
    size: image.size,
    type: image.type,
  };
}

function stateForResult(result: MatchResult): SubmissionState {
  if (result.status === "waiting") {
    return {
      status: "waiting",
      message: "日記を保存しました。次の投稿者との交換を待っています。",
      errors: [],
    };
  }

  if (result.status === "matched") {
    return {
      status: "matched",
      message: "日記を保存し、匿名の相手との交換が成立しました。",
      errors: [],
      exchangeId: result.exchange_id ?? undefined,
    };
  }

  return {
    status: "error",
    message: "この質問にはすでに投稿済みです。投稿内容は変更できません。",
    errors: [],
  };
}

function submitDemoEntry(): SubmissionState {
  return stateForResult({
    status: "matched",
    exchange_id: "demo-exchange",
  });
}

function extensionFor(image: File) {
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };

  return extensions[image.type] ?? "img";
}

export async function submitDiaryEntry(
  _previousState: SubmissionState,
  formData: FormData,
): Promise<SubmissionState> {
  const questionId = textValue(formData.get("questionId"));
  const body = textValue(formData.get("body"));
  const privacyAcknowledged = formData.get("privacyAcknowledged") === "on";
  const image = imageValue(formData.get("image"));

  if (!questionId) {
    return {
      status: "error",
      message: "質問を特定できませんでした。ページを読み込み直してください。",
      errors: [],
    };
  }

  const validation = validateEntry({
    body,
    image: imageMetadata(image),
    privacyAcknowledged,
  });

  if (!validation.isValid) {
    return {
      status: "error",
      message: "入力内容を確認してください。",
      errors: validation.errors,
    };
  }

  if (!isSupabaseConfigured()) {
    const demoUserId = textValue(formData.get("demoUserId"));

    if (!demoUserId) {
      return {
        status: "error",
        message: "デモ利用者を準備できませんでした。ページを読み込み直してください。",
        errors: [],
      };
    }

    return submitDemoEntry();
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
        message: "投稿にはログインが必要です。参加画面から入り直してください。",
        errors: [],
      };
    }

    let imagePath: string | null = null;

    if (image) {
      imagePath = `${user.id}/${questionId}/${randomUUID()}.${extensionFor(image)}`;
      const { error: uploadError } = await supabase.storage
        .from("diary-images")
        .upload(imagePath, image, {
          contentType: image.type,
          upsert: false,
        });

      if (uploadError) {
        return {
          status: "error",
          message: "画像を保存できませんでした。画像を外して再試行してください。",
          errors: [],
        };
      }
    }

    const { data, error } = await supabase
      .rpc("submit_entry_and_match", {
        p_question_id: questionId,
        p_body: validation.normalizedBody,
        p_image_path: imagePath,
      })
      .single();

    if (error || !data) {
      if (imagePath) {
        await supabase.storage.from("diary-images").remove([imagePath]);
      }

      if (error?.code === "23505") {
        return stateForResult({ status: "already_submitted", exchange_id: null });
      }

      return {
        status: "error",
        message: "日記を保存できませんでした。通信状況を確認して、もう一度試してください。",
        errors: [],
      };
    }

    revalidatePath("/write");
    revalidatePath("/");
    return stateForResult(data as MatchResult);
  } catch {
    return {
      status: "error",
      message: "投稿処理中に問題が起きました。ページを読み込み直して再試行してください。",
      errors: [],
    };
  }
}
