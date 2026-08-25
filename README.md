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
3. SupabaseのSQL Editorで`001`から`006`までのSQLを番号順に実行する（すでに`005`まで実行済みなら`006_question_shuffle.sql`だけを実行する）

URLとKEYは厳重に扱うこと。絶対に漏洩しないように、注意してください。
セキュリティの観点から、GitHub上にURLとKEYは記載しません(直接聞いてください)。
**`SUPABASE_URL`の末尾に`/rest/v1/`等のパスを付けないこと。** `@supabase/ssr`のクライアントは渡されたURLに対して`/auth/v1/`や`/rest/v1/`を自動で付け足すため、パス付きで設定すると認証・DB呼び出しが両方とも失敗する。
接続後は投稿時にSupabase Authの利用者IDを取得し、本文をSupabaseの`entries`へ、画像を非公開の`diary-images`へ保存します。
交換は`submit_entry_and_match`というデータベース関数が一括で行うため、同時投稿でも同じ日記を二重に交換しません。新しい日記は6件になるまでプールし、カテゴリ一致かつ意味ベクトルの類似度が0.55以上の日記を優先して交換します。該当がなければ、カテゴリをまたいで意味ベクトルが最も近い日記を交換します。

SQLは`supabase/001_diary_submission.sql`、`002_ai_questions.sql`、`003_api_permissions.sql`、`004_exchange_delivery.sql`、`005_semantic_matching.sql`の順に実行してください。すでに001〜004を適用済みの環境には、追加で`005_semantic_matching.sql`を実行します。005はpgvector、カテゴリ、意味ベクトルによる6件プール型の交換を追加します。


## アカウント作成・ログイン

メール+パスワードでアカウント作成・ログイン・ログアウト・パスワード再設定ができます。表示名はSupabase Authの`user_metadata`に保存し、本名は持ちません。

- `/write`は未ログインだとアクセスできず、`/login`へ自動リダイレクトされます(`src/proxy.ts`、Next.js 16の Proxy 機能)
- パスワードは8文字以上、かつ英字と数字をそれぞれ1文字以上含む必要があります(`src/lib/authValidation.ts`)
- Supabase無料枠のデフォルトSMTPはメール送信のレート制限が厳しいため、短時間に何度もサインアップ/パスワード再設定を試すと`email rate limit exceeded`エラーになることがあります(実装の不具合ではありません)

### メール確認(Confirm email)を有効にする場合の設定

サインアップ確認・パスワード再設定は、どちらもSupabaseから送られるメールのリンクが`/auth/confirm`(`src/app/auth/confirm/route.ts`)に着地する前提で実装しています。`/auth/confirm`は**カスタムSMTP未設定のデフォルトテンプレート(`code`パラメータ方式)と、テンプレートをカスタマイズした場合(`token_hash`方式)の両方に対応**しているので、以下のうちどちらかを選べます。

**方法A: カスタムSMTPを設定しない(お手軽)**

Supabase無料プランはデフォルトのメール送信のままだと**Email Templatesの中身を編集できません**(「Set up custom SMTP to edit templates」と表示される)。編集できなくても、デフォルトテンプレート(`{{ .ConfirmationURL }}`)のリンクはSupabase側の確認ページを経由したあと`code`パラメータ付きで`/auth/confirm`に戻ってくるため、**テンプレートを一切いじらなくてもこのまま動きます**。以下の2点だけ設定してください。

1. **Authentication > Sign In / Providers > Email > 「Confirm email」をON**にする
2. **Authentication > URL Configuration > Redirect URLs** に、アプリのURL(例: `http://localhost:3000/**`、本番URLがあればそれも)を追加する

**方法B: カスタムSMTPを設定してテンプレートを編集する場合**

Authentication > Emails > SMTP Settingsで独自のSMTP(Resend, SendGrid等)を設定すると、Email Templatesの中身を編集できるようになります。編集する場合は、初期状態の`{{ .ConfirmationURL }}`を以下の`token_hash`形式に書き換えても構いません(必須ではありません、方法Aのままで動くため)。

   **Confirm signup**
   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next=/write">アカウントを確認する</a>
   ```

   **Reset Password**
   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password/update">パスワードを再設定する</a>
   ```

いずれの方法でも、設定が済むまでは`Confirm email`はOFFのままにしておくことを推奨します(Redirect URLs未設定のままONにすると、確認メールのリンクが弾かれることがあります)。


## AI質問と掘り下げチャット

Hugging Face Inference ProvidersのChat Completion APIを、Next.jsのサーバー側から呼び出します。トークンはブラウザへ渡しません。

- その日の質問がSupabaseにあれば、全員に同じ質問を表示する。
- なければAIが一つ生成し、`questions`へ保存する。
- AIが利用できない場合は、固定候補から質問を選んで保存する。
- 掘り下げチャットは最大6回答で、会話自体はSupabaseへ保存しない。
- 会話で書いた自分の回答だけを日記本文へ追加できる。

`SUPABASE_SECRET_KEY`と`HUGGINGFACE_API_KEY`はサーバー専用です。
実値をGitHub、画面、クライアント用コードへ記載しないでください。
掘り下げAPI(`/api/ai/follow-up`)はSupabase Authによる利用者確認を追加済みです(ローカル確認モードのみ未ログインでも利用可能)。


## お題の変更と最初に開く画面

日記を投稿する前に、その日のお題を一人2回まで変更できます。

- 1日につき「最初のお題」「1回変更後のお題」「2回変更後のお題」の3候補をSupabaseへ保存する。
- 各候補は最初に必要になった時点で一度だけAI生成し、以後は保存済みの文章を使う。
- そのため、どの利用者も1回目の変更では同じ第2候補、2回目の変更では同じ第3候補を見る。
- 変更回数は利用者ごとに保存するため、他の利用者がお題を変更しても自分の残り回数は減らない。
- 1日1回の投稿制限はお題を変更しても解除されない。

`006_question_shuffle.sql`が、お題候補番号、利用者ごとの変更回数、1日1回の投稿制限を追加します。実ファイルを置いただけではSupabaseへ反映されないため、SQL Editorでの実行が必要です。

ログイン後に`/`を開いた時、その日の日記が未投稿なら`/write`へ自動で移動します。投稿済みなら、これまでどおり自分の日記一覧を表示します。投稿済みの利用者が`/write`を直接開いた場合も、自分の日記一覧へ戻します。


## アカウント作成・ログイン機能の中心ファイル
src/app/signup/page.tsx              アカウント作成画面
src/app/signup/actions.ts            サインアップ処理(表示名はuser_metadataに保存)
src/app/login/page.tsx               ログイン画面
src/app/login/actions.ts             ログイン処理・ログアウト処理
src/app/reset-password/page.tsx      パスワード再設定(メール送信)画面
src/app/reset-password/actions.ts    再設定メール送信処理
src/app/reset-password/update/page.tsx     新パスワード設定画面
src/app/reset-password/update/actions.ts   新パスワード更新処理
src/app/auth/confirm/route.ts        サインアップ確認・パスワード再設定メールの共通の受け皿
src/components/SignupForm.tsx        アカウント作成フォーム
src/components/LoginForm.tsx         ログインフォーム
src/components/ResetPasswordForm.tsx 再設定メール送信フォーム
src/components/UpdatePasswordForm.tsx 新パスワード入力フォーム
src/lib/authValidation.ts            メール・パスワード・表示名の入力チェック
src/lib/siteOrigin.ts                メールのリンク生成に使う自サイトURLの解決
src/proxy.ts                         未ログイン時に/writeへのアクセスを/loginへリダイレクト

## 投稿機能の中心ファイル
src/app/write/page.tsx              投稿画面の入口
src/components/DiaryForm.tsx        本文・同意・投稿ボタン
src/components/DiaryAssistant.tsx   AIとの掘り下げ会話
src/components/ImagePicker.tsx      画像選択とプレビュー
src/app/write/actions.ts            保存・即時交換の呼び出し
src/app/write/questionActions.ts    お題の変更回数更新と共有候補の取得
src/app/api/ai/follow-up/route.ts   AIチャットのサーバーAPI(要ログイン)
src/lib/ai/diaryAssistant.ts        Hugging Face呼び出し
src/lib/questions/dailyQuestion.ts  日次質問の取得・保存
src/lib/entries/todayEntry.ts       今日の日記を投稿済みか確認
src/lib/entryValidation.ts          入力制限の共通判定
supabase/006_question_shuffle.sql   お題変更と1日1回投稿のデータベース設定
