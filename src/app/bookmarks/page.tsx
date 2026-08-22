import Link from "next/link";

import { signOut } from "@/app/login/actions";
import { DiaryImage } from "@/components/DiaryImage";
import { FavoriteButton } from "@/components/FavoriteButton";
import { getDiaryLibrary } from "@/lib/diaryLibrary";
import { getReceivedDiaries } from "@/lib/receivedDiary";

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

function dateKey(value: string | Date | null | undefined) {
  if (!value) {
    return null;
  }

  const date = typeof value === "string" ? new Date(value) : value;

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export default async function BookmarksPage() {
  const [receivedResult, libraryResult] = await Promise.all([
    getReceivedDiaries(),
    getDiaryLibrary(),
  ]);
  const today = dateKey(new Date());
  const todayDiaries = receivedResult.diaries.filter(
    (diary) => dateKey(diary.exchangedAt) === today,
  );
  const demoMode = receivedResult.demoMode && libraryResult.demoMode;

  return (
    <main className="write-page">
      <div className="write-shell library-shell">
        <header className="write-header">
          <div>
            <span className="eyebrow">BOOKMARKS</span>
            <h1>ブックマーク</h1>
            <p>今日届いた日記と、保存しておいた日記を確認できます。</p>
          </div>
          <div className="write-header-actions">
            <Link className="header-link" href="/">
              ホーム
            </Link>
            <Link className="header-link" href="/received">
              届いた日記
            </Link>
            {!demoMode && (
              <form action={signOut}>
                <button className="logout-button" type="submit">
                  ログアウト
                </button>
              </form>
            )}
          </div>
        </header>

        {demoMode && (
          <div className="demo-banner" role="status">
            ローカル確認モードのため、届いた日記と保存した日記はサンプルです。
          </div>
        )}

        {(receivedResult.error || libraryResult.error) && (
          <div className="error-box received-page-error" role="alert">
            {receivedResult.error ?? libraryResult.error}
          </div>
        )}

        {!receivedResult.error && (
          <section className="library-section" aria-labelledby="today-heading">
            <div className="library-section-heading">
              <div>
                <span className="status-label">TODAY</span>
                <h2 id="today-heading">今日届いた日記</h2>
              </div>
              <span className="comment-count">{todayDiaries.length}件</span>
            </div>

            {todayDiaries.length === 0 ? (
              <div className="diary-panel library-empty">
                <p>今日届いた日記はまだありません。</p>
              </div>
            ) : (
              <div className="received-diary-list">
                {todayDiaries.map((diary) => (
                  <article className="diary-panel library-card" key={diary.exchangeId}>
                    <div className="received-diary-top">
                      <div className="received-diary-meta">
                        <span className="status-label">ANONYMOUS DIARY</span>
                        <time dateTime={diary.exchangedAt}>
                          {formatDate(diary.exchangedAt)}
                        </time>
                      </div>
                      <FavoriteButton
                        exchangeId={diary.exchangeId}
                        initialFavorite={diary.favorite}
                      />
                    </div>
                    <div className="received-question">
                      <span>その日の質問</span>
                      <p>{diary.question}</p>
                    </div>
                    {diary.imageUrl && <DiaryImage src={diary.imageUrl} />}
                    <p className="received-diary-body">{diary.body}</p>
                    <Link
                      className="received-link"
                      href={{
                        pathname: "/received",
                        query: { exchange: diary.exchangeId },
                      }}
                    >
                      日記を開く
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {!libraryResult.error && (
          <section className="library-section" aria-labelledby="favorites-heading">
            <div className="library-section-heading">
              <div>
                <span className="status-label">SAVED</span>
                <h2 id="favorites-heading">保存した日記</h2>
              </div>
              <span className="comment-count">
                {libraryResult.favoriteDiaries.length}件
              </span>
            </div>

            {libraryResult.favoriteDiaries.length === 0 ? (
              <div className="diary-panel library-empty">
                <p>保存した日記はまだありません。</p>
              </div>
            ) : (
              <div className="received-diary-list">
                {libraryResult.favoriteDiaries.map((diary) => (
                  <article className="diary-panel library-card" key={diary.exchangeId}>
                    <div className="received-diary-top">
                      <div className="received-diary-meta">
                        <span className="status-label">SAVED DIARY</span>
                        <time dateTime={diary.exchangedAt}>
                          {formatDate(diary.exchangedAt)}
                        </time>
                      </div>
                      <FavoriteButton exchangeId={diary.exchangeId} initialFavorite />
                    </div>
                    <div className="received-question">
                      <span>その日の質問</span>
                      <p>{diary.question}</p>
                    </div>
                    {diary.imageUrl && <DiaryImage src={diary.imageUrl} />}
                    <p className="received-diary-body">{diary.body}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
