import Link from "next/link";

import { signOut } from "@/app/login/actions";
import { getDiaryLibrary } from "@/lib/diaryLibrary";

export const dynamic = "force-dynamic";

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "日時不明";
  }

  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default async function DiariesPage() {
  const result = await getDiaryLibrary();
  const commentCount = result.myDiaries.filter(
    (diary) => diary.receivedComment,
  ).length;
  const myDiaries = [...result.myDiaries].sort(
    (a, b) => new Date(b.writtenAt).getTime() - new Date(a.writtenAt).getTime(),
  );

  return (
    <main className="write-page">
      <div className="write-shell library-shell">
        <header className="write-header">
          <div>
            <span className="eyebrow">HOME / MY DIARY LIBRARY</span>
            <h1>日記のアルバム</h1>
            <p>これまでに自分が書いた日記を、新しい日付から振り返れます。</p>
          </div>
          <div className="write-header-actions">
            <Link className="header-link" href="/bookmarks">
              ブックマーク
            </Link>
            <Link className="header-link" href="/received">
              届いた日記
            </Link>
            {!result.demoMode && (
              <form action={signOut}>
                <button className="logout-button" type="submit">
                  ログアウト
                </button>
              </form>
            )}
          </div>
        </header>

        {result.demoMode && (
          <div className="demo-banner" role="status">
            ローカル確認モードのため、日記とコメントはサンプルです。
          </div>
        )}

        {result.error && (
          <div className="error-box received-page-error" role="alert">
            {result.error}
          </div>
        )}

        {!result.error && (
          <section className="library-section" aria-labelledby="my-diaries-heading">
              <div className="library-section-heading">
                <div>
                  <span className="status-label">MY DIARIES</span>
                  <h2 id="my-diaries-heading">自分が書いた日記</h2>
                </div>
                <span className="comment-count">
                  コメントあり {commentCount}件
                </span>
              </div>

              {myDiaries.length === 0 ? (
                <div className="diary-panel library-empty">
                  <p>まだ日記を書いていません。</p>
                </div>
              ) : (
                <div className="received-diary-list">
                  {myDiaries.map((diary) => (
                    <article className="diary-panel library-card" key={diary.entryId}>
                      <div className="library-card-meta">
                        <span className="status-label">
                          {diary.matched ? "交換成立" : "交換待ち"}
                        </span>
                        <time dateTime={diary.writtenAt}>
                          {formatDate(diary.writtenAt)}
                        </time>
                      </div>
                      <div className="received-question">
                        <span>その日の質問</span>
                        <p>{diary.question}</p>
                      </div>
                      <p className="received-diary-body">{diary.body}</p>

                      {diary.receivedComment ? (
                        <section className="received-comment">
                          <div className="received-comment-heading">
                            <span>COMMENT RECEIVED</span>
                            {diary.commentReceivedAt && (
                              <time dateTime={diary.commentReceivedAt}>
                                {formatDate(diary.commentReceivedAt)}
                              </time>
                            )}
                          </div>
                          <p>{diary.receivedComment}</p>
                        </section>
                      ) : (
                        <p className="no-comment-message">
                          {diary.matched
                            ? "この日記へのコメントはまだ届いていません。"
                            : "交換が成立すると、相手からコメントが届くことがあります。"}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
          </section>
        )}
      </div>
      <Link
        aria-label="新しい日記を書く"
        className="floating-write-button"
        href="/write"
        title="新しい日記を書く"
      >
        <span aria-hidden="true">＋</span>
      </Link>
    </main>
  );
}
