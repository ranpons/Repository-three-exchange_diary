import Link from "next/link";

import { signOut } from "@/app/login/actions";
import { DiaryCommentForm } from "@/components/DiaryCommentForm";
import { DiaryImage } from "@/components/DiaryImage";
import { FavoriteButton } from "@/components/FavoriteButton";
import { getReceivedDiaries } from "@/lib/receivedDiary";

export const dynamic = "force-dynamic";

function formatExchangedAt(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "受取日時不明";
  }

  return new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

type ReceivedDiaryPageProps = {
  searchParams: Promise<{
    exchange?: string | string[];
  }>;
};

export default async function ReceivedDiaryPage({
  searchParams,
}: ReceivedDiaryPageProps) {
  const params = await searchParams;
  const requestedExchangeId =
    typeof params.exchange === "string" ? params.exchange : undefined;
  const result = await getReceivedDiaries();
  const diaries =
    requestedExchangeId && !result.demoMode
      ? result.diaries.filter(
          (diary) => diary.exchangeId === requestedExchangeId,
        )
      : result.diaries;
  const requestedDiaryMissing =
    Boolean(requestedExchangeId) && !result.demoMode && diaries.length === 0;

  return (
    <main className="write-page">
      <div className="write-shell">
        <header className="write-header">
          <div>
            <span className="eyebrow">RECEIVED DIARIES</span>
            <h1>届いた日記</h1>
            <p>あなたへ届いた、匿名の誰かのことばです。</p>
          </div>
          <div className="write-header-actions">
            <Link className="header-link" href="/write">
              日記を書く
            </Link>
            <Link className="header-link" href="/bookmarks">
              ブックマーク
            </Link>
            <Link className="header-link" href="/">
              ホーム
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
            ローカル確認モードのため、日記とコメント送信はサンプルです。
          </div>
        )}

        {result.error && (
          <div className="error-box received-page-error" role="alert">
            {result.error}
          </div>
        )}

        {!result.error && requestedDiaryMissing && (
          <section className="diary-panel empty-received-state">
            <span className="status-label">DIARY NOT FOUND</span>
            <h2>指定された日記を開けませんでした</h2>
            <p>受け取った日記の一覧から、もう一度選んでください。</p>
            <Link className="received-link" href="/received">
              届いた日記の一覧へ
            </Link>
          </section>
        )}

        {!result.error && !requestedDiaryMissing && diaries.length === 0 && (
          <section className="diary-panel empty-received-state">
            <span className="status-label">NO DIARY YET</span>
            <h2>届いた日記はまだありません</h2>
            <p>
              日記を投稿して交換が成立すると、ここで相手の日記を読めます。
            </p>
            <Link className="received-link" href="/write">
              日記を書く
            </Link>
          </section>
        )}

        <div className="received-diary-list">
          {diaries.map((diary) => (
            <article className="diary-panel received-diary-card" key={diary.exchangeId}>
              <div className="received-diary-top">
                <div className="received-diary-meta">
                  <span className="status-label">ANONYMOUS DIARY</span>
                  <time dateTime={diary.exchangedAt}>
                    {formatExchangedAt(diary.exchangedAt)}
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
              <DiaryCommentForm
                exchangeId={diary.exchangeId}
                sentComment={diary.sentComment}
              />
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
