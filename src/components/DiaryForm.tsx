"use client";

import Link from "next/link";
import Image from "next/image";
import { useActionState, useMemo, useRef, useState } from "react";

import { submitDiaryEntry } from "@/app/write/actions";
import {
  shuffleDailyQuestion,
  type QuestionShuffleState,
} from "@/app/write/questionActions";
import { DiaryAssistant } from "@/components/DiaryAssistant";
import { ImagePicker } from "@/components/ImagePicker";
import {
  DIARY_CATEGORIES,
  initialSubmissionState,
  MAX_DIARY_CHARACTERS,
  validateEntry,
} from "@/lib/entryValidation";
import type { DailyQuestion } from "@/lib/questions/dailyQuestion";

type DiaryFormProps = {
  aiAssistantEnabled: boolean;
  demoMode: boolean;
  question: DailyQuestion;
};

function createDemoUserId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function DiaryForm({
  aiAssistantEnabled,
  demoMode,
  question,
}: DiaryFormProps) {
  const [state, formAction, isPending] = useActionState(
    submitDiaryEntry,
    initialSubmissionState,
  );
  const initialQuestionShuffleState: QuestionShuffleState = {
    status: "idle",
    message: "",
    question,
  };
  const [questionState, shuffleAction, isShufflePending] = useActionState(
    shuffleDailyQuestion,
    initialQuestionShuffleState,
  );
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [clientErrors, setClientErrors] = useState<string[]>([]);
  const demoUserIdRef = useRef<HTMLInputElement>(null);

  const validation = useMemo(
    () =>
      validateEntry({
        body,
        category,
        image:
          image === null
            ? null
            : { name: image.name, size: image.size, type: image.type },
        privacyAcknowledged,
      }),
    [body, category, image, privacyAcknowledged],
  );

  const submitted = state.status === "waiting" || state.status === "matched";
  const activeQuestion = questionState.question;
  const visibleErrors = clientErrors.length > 0 ? clientErrors : state.errors;
  const canSubmit = validation.isValid && !isPending;

  function validateBeforeSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!validation.isValid) {
      event.preventDefault();
      setClientErrors(validation.errors);
      return;
    }

    if (demoMode && demoUserIdRef.current) {
      const storageKey = "exchange-diary-demo-user-id";
      const storedId = window.localStorage.getItem(storageKey);
      const userId = storedId ?? createDemoUserId();

      if (!storedId) {
        window.localStorage.setItem(storageKey, userId);
      }

      demoUserIdRef.current.value = userId;
    }

    setClientErrors([]);
  }

  function resetClientErrors() {
    if (clientErrors.length > 0) {
      setClientErrors([]);
    }
  }

  if (submitted) {
    const matched = state.status === "matched";

    return (
      <section className="diary-panel submission-result" aria-live="polite">
        <span className="status-label">
          {matched ? "DIARY SENT" : "WAITING FOR A MATCH"}
        </span>
        <h2>日記を預かりました</h2>
        <p>{state.message}</p>
        <div className="notice-box">
          {matched
            ? "あなたの日記は匿名の相手へ渡りました。内容の編集・削除はできません。"
            : "次に同じ質問へ投稿した人と自動で交換されます。時間による締め切りはありません。"}
        </div>
        {matched && (
          <div className="received-arrival-box">
            <span className="status-label">NEW DIARY</span>
            <h3>日記が届いています</h3>
            {state.receivedDiary ? (
              <div className="received-diary">
                <p>{state.receivedDiary.body}</p>
                {state.receivedDiary.imageUrl ? (
                  <Image
                    alt="匿名の相手が添えた写真"
                    className="received-diary-image"
                    height={900}
                    src={state.receivedDiary.imageUrl}
                    unoptimized
                    width={1200}
                  />
                ) : state.receivedDiary.hasImage ? (
                  <p className="received-diary-image-note">写真が添えられています。</p>
                ) : null}
              </div>
            ) : (
              <p>匿名の誰かから届いた日記を開封できます。</p>
            )}
            <Link
              className="received-link"
              href={
                state.exchangeId
                  ? {
                      pathname: "/received",
                      query: { exchange: state.exchangeId },
                    }
                  : "/received"
              }
            >
              開封する
            </Link>
          </div>
        )}
        <div className="submitted-copy">
          <span className="status-label">あなたが送った日記</span>
          <p>{body}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="diary-panel">
      <div className="question-block">
        <div className="question-heading-row">
          <span className="question-label">TODAY&apos;S QUESTION</span>
          <form action={shuffleAction}>
            <input
              name="shuffleIndex"
              type="hidden"
              value={activeQuestion.shuffleIndex}
            />
            <button
              className="question-shuffle-button"
              type="submit"
              disabled={
                isShufflePending || activeQuestion.remainingShuffles <= 0
              }
            >
              {isShufflePending
                ? "お題を変更中..."
                : activeQuestion.remainingShuffles > 0
                  ? `お題を変える（残り${activeQuestion.remainingShuffles}回）`
                  : "変更回数を使い切りました"}
            </button>
          </form>
        </div>
        <p className="question-text">{activeQuestion.text}</p>
        <div className="question-meta-row">
          <p className="question-source">
            {activeQuestion.source === "ai"
              ? "AIが作成した今日のお題"
              : activeQuestion.source === "fallback"
                ? "固定候補から選んだ今日のお題"
                : "開発用のお題"}
          </p>
          <span>{activeQuestion.shuffleIndex + 1} / 3候補</span>
        </div>
        {questionState.message && (
          <p
            className={`question-shuffle-message is-${questionState.status}`}
            role="status"
          >
            {questionState.message}
          </p>
        )}
        {activeQuestion.notice && activeQuestion.id !== question.id && (
          <p className="question-shuffle-message is-error" role="status">
            {activeQuestion.notice}
          </p>
        )}
      </div>

      <form
        className="diary-form"
        action={formAction}
        onSubmit={validateBeforeSubmit}
      >
        <input name="questionId" type="hidden" value={activeQuestion.id} />
        {demoMode && (
          <input ref={demoUserIdRef} name="demoUserId" type="hidden" />
        )}

        <div className="form-section">
          <DiaryAssistant
            key={activeQuestion.id}
            enabled={aiAssistantEnabled}
            question={activeQuestion.text}
            onUseDraft={(draft) => {
              setBody((current) =>
                [current.trim(), draft.trim()]
                  .filter(Boolean)
                  .join("\n\n")
                  .slice(0, MAX_DIARY_CHARACTERS),
              );
              resetClientErrors();
            }}
          />
        </div>

        <div className="form-section">
          <label className="field-label" htmlFor="diary-category">
            日記のカテゴリ
          </label>
          <select
            className="diary-category-select"
            id="diary-category"
            name="category"
            value={category}
            disabled={isPending}
            required
            onChange={(event) => {
              setCategory(event.target.value);
              resetClientErrors();
            }}
          >
            <option value="">選択してください</option>
            {DIARY_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {{
                  daily: "日常",
                  work_school: "仕事・学業",
                  relationships: "人間関係",
                  hobbies: "趣味",
                  wellbeing: "心と体",
                  other: "その他",
                }[value]}
              </option>
            ))}
          </select>
        </div>

        <div className="form-section">
          <label className="field-label" htmlFor="diary-body">
            今日のことば
          </label>
          <textarea
            className="diary-textarea"
            id="diary-body"
            name="body"
            value={body}
            maxLength={MAX_DIARY_CHARACTERS + 100}
            placeholder="今日あったこと、思ったこと、誰かに渡してみたいことを書いてください。"
            aria-invalid={visibleErrors.length > 0}
            aria-describedby="diary-length privacy-notice"
            required
            disabled={isPending}
            onChange={(event) => {
              setBody(event.target.value);
              resetClientErrors();
            }}
          />
          <div className="field-meta" id="diary-length">
            <span>送信後は内容を変更できません。</span>
            <span
              className={`char-count${
                body.trim().length > MAX_DIARY_CHARACTERS ? " is-over-limit" : ""
              }`}
            >
              {body.trim().length} / {MAX_DIARY_CHARACTERS}文字
            </span>
          </div>
        </div>

        <div className="form-section">
          <ImagePicker
            disabled={isPending}
            file={image}
            onChange={(nextImage) => {
              setImage(nextImage);
              resetClientErrors();
            }}
          />
        </div>

        <div className="form-section" id="privacy-notice">
          <div className="privacy-notice">
            <strong>匿名性を守るための確認</strong>
            本名、住所、電話番号、メールアドレス、学校・職場、SNSアカウント、位置情報、他者を特定できる情報は書かないでください。画像に顔、名札、住所、学校名、車のナンバーなどが写っていないかも確認してください。
          </div>
          <label className="privacy-confirmation">
            <input
              className="privacy-check"
              name="privacyAcknowledged"
              type="checkbox"
              checked={privacyAcknowledged}
              disabled={isPending}
              onChange={(event) => {
                setPrivacyAcknowledged(event.target.checked);
                resetClientErrors();
              }}
            />
            <span>
              個人情報や他者を特定できる内容を含めていないこと、送信後は編集・削除できないことを確認しました。
            </span>
          </label>
        </div>

        {(visibleErrors.length > 0 || state.status === "error") && (
          <div className="error-box" role="alert">
            <strong>{state.message || "入力内容を確認してください。"}</strong>
            {visibleErrors.length > 0 && (
              <ul>
                {visibleErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="submit-row">
          <button className="submit-button" type="submit" disabled={!canSubmit}>
            {isPending ? "日記を送信中..." : "この内容で送信する"}
          </button>
        </div>
      </form>
    </section>
  );
}
