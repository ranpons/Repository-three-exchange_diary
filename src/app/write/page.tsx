import { DiaryForm } from "@/components/DiaryForm";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Question selection is another team's responsibility. Replace this fixture
// with the currently open question once their table and query are available.
const developmentQuestion = {
  id: "11111111-1111-4111-8111-111111111111",
  text: "今日、心に残ったことを一つだけ教えてください。",
};

export default function WriteDiaryPage() {
  const demoMode = !isSupabaseConfigured();

  return (
    <main className="write-page">
      <div className="write-shell">
        <header className="write-header">
          <div>
            <span className="eyebrow">ANONYMOUS EXCHANGE DIARY</span>
            <h1>ことばの交換日記</h1>
            <p>あなたの日記は、匿名の誰か一人へ渡ります。</p>
          </div>
          <span className="mode-badge">
            {demoMode ? "ローカル確認モード" : "投稿受付中"}
          </span>
        </header>

        {demoMode && (
          <div className="demo-banner" role="status">
            Supabase未接続のため、現在は画面確認用の一時デモです。入力制限と交換待ち・交換成立の画面は確認できますが、再起動すると投稿内容は消えます。
          </div>
        )}

        <DiaryForm demoMode={demoMode} question={developmentQuestion} />
      </div>
    </main>
  );
}
