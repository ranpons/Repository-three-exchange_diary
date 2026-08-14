# ことばの交換日記(仮)

匿名交換日記の「日記を書く・投稿する」機能です。
本文、画像1枚、個人情報に関する確認、投稿後の固定、直前または直後の投稿者との即時交換を扱います。


## ローカルで画面を確認する

手順は以下の通り。

1. bashで以下を実行「npm run dev」
2. ブラウザで [http://localhost:3000/write](http://localhost:3000/write) を開く

Supabaseを動作させていない状態では、自動でローカル確認モードになります。ここでは以下を確認できます。

- 500文字上限
- 画像1枚・5MB・JPEG/PNG/WebPの制限
- 個人情報への注意と確認チェック
- 投稿後の編集不可画面
- 二つの異なるブラウザプロファイルでの交換待ち・交換成立

確認用データは開発サーバーを止めると消えます。実際の保存や受取画面はSupabase接続後に行います。


## Supabaseを接続する

bashで「npm run dev」を実行する前に、以下の操作が必要です。

1. `.env.local.example`をコピーして`.env.local`を作る
2. `.env.local`内にある`SUPABASE_URL`と`SUPABASE_PUBLISHABLE_KEY`と`SUPABASE_SECRET_KEY`と`HUGGINGFACE_API_KEY`を書き換える

URLとKEYは厳重に扱うこと。絶対に漏洩しないように、注意してください。
セキュリティの観点から、GitHub上にURLとKEYは記載しません(直接聞いてください)。
接続後は投稿時にSupabase Authの利用者IDを取得し、本文をSupabaseの`entries`へ、画像を非公開の`diary-images`へ保存します。
即時交換は`submit_entry_and_match`というデータベース関数が一括で行うため、同時投稿でも同じ日記を二重に交換しません。


## AI質問と掘り下げチャット

Hugging Face Inference ProvidersのChat Completion APIを、Next.jsのサーバー側から呼び出します。トークンはブラウザへ渡しません。

- その日の質問がSupabaseにあれば、全員に同じ質問を表示する。
- なければAIが一つ生成し、`questions`へ保存する。
- AIが利用できない場合は、固定候補から質問を選んで保存する。
- 掘り下げチャットは最大6回答で、会話自体はSupabaseへ保存しない。
- 会話で書いた自分の回答だけを日記本文へ追加できる。

`SUPABASE_SECRET_KEY`と`HUGGINGFACE_API_KEY`はサーバー専用です。
実値をGitHub、画面、クライアント用コードへ記載しないでください。
公開前には、掘り下げAPIにもSupabase Authによる利用者確認を追加してください。


## 投稿機能の中心ファイル
src/app/write/page.tsx              投稿画面の入口
src/components/DiaryForm.tsx        本文・同意・投稿ボタン
src/components/DiaryAssistant.tsx   AIとの掘り下げ会話
src/components/ImagePicker.tsx      画像選択とプレビュー
src/app/write/actions.ts            保存・即時交換の呼び出し
src/app/api/ai/follow-up/route.ts   AIチャットのサーバーAPI
src/lib/ai/diaryAssistant.ts        Hugging Face呼び出し
src/lib/questions/dailyQuestion.ts  日次質問の取得・保存
src/lib/entryValidation.ts          入力制限の共通判定
