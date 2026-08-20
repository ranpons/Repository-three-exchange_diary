"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import {
  type CommentState,
  sendReceivedDiaryComment,
} from "@/app/received/actions";
import { MAX_RECEIVED_DIARY_COMMENT_LENGTH } from "@/lib/receivedDiaryComment";

type DiaryCommentFormProps = {
  exchangeId: string;
  sentComment: string | null;
};

const initialCommentState: CommentState = {
  status: "idle",
  message: "",
  comment: "",
};

export function DiaryCommentForm({
  exchangeId,
  sentComment,
}: DiaryCommentFormProps) {
  const [comment, setComment] = useState("");
  const [state, formAction, isPending] = useActionState(
    sendReceivedDiaryComment,
    initialCommentState,
  );
  const savedComment = sentComment ??
    (state.status === "success" ? state.comment : null);

  if (savedComment) {
    return (
      <section className="feedback-form sent-comment" aria-label="送信済みコメント">
        <span className="feedback-label">送信したコメント</span>
        <p>{savedComment}</p>
        <small>送信済みのコメントは編集・削除できません。</small>
        <Link className="close-diary-button" href="/" replace>
          閉じる
        </Link>
      </section>
    );
  }

  return (
    <form className="feedback-form" action={formAction}>
      <input name="exchangeId" type="hidden" value={exchangeId} />

      <label className="feedback-label" htmlFor={`comment-${exchangeId}`}>
        この日記へのコメント（任意）
      </label>
      <p className="feedback-help">
        送信後は編集・削除できません。内容を確認してから送信してください。
      </p>
      <textarea
        className="feedback-textarea"
        id={`comment-${exchangeId}`}
        maxLength={MAX_RECEIVED_DIARY_COMMENT_LENGTH}
        name="comment"
        onChange={(event) => setComment(event.target.value)}
        placeholder="日記を読んだ感想を入力してください"
        value={comment}
      />
      <div className="feedback-meta">
        <span>送らずに閉じることもできます</span>
        <span>
          {comment.length} / {MAX_RECEIVED_DIARY_COMMENT_LENGTH}
        </span>
      </div>

      <div className="feedback-submit-row">
        <p
          aria-live="polite"
          className={
            state.status === "error" ? "feedback-error" : "feedback-message"
          }
        >
          {isPending ? "送信中..." : state.message}
        </p>
        <div className="feedback-action-buttons">
          <Link className="close-diary-button" href="/" replace>
            閉じる
          </Link>
          <button
            className="feedback-submit-button"
            disabled={isPending || !comment.trim()}
            type="submit"
          >
            コメントを送る
          </button>
        </div>
      </div>
    </form>
  );
}
