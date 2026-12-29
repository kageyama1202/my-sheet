<!-- VERSION: 2026-12-29 v7 (撮影を案件モーダル→現場カメラアプリに一本化。ウェブ版カメラ廃止) -->

# 現場システム 復旧説明書 (SYSTEM.md)

**この1枚だけ読めば、Mac買い替え・故障・緊急時に「何がどこで動いていて、どう戻すか」が分かる状態を保つ。**
最終更新: 2026-12-29 (v7)

---

## 0. 更新ルール(最重要)

- 機能を **作った・直した・消した・置き場所を変えた** ときは、その作業の最後に、Claudeがこのファイルの該当行と上の VERSION 日付を更新し、**全文を出し直す**。
- 更新が止まるとこの説明書は嘘になる。「SYSTEM.md を更新して終わり」まで1つの作業とする。
- 正本は GitHub の `kageyama1202/my-sheet` 直下の `SYSTEM.md`。Macのコピーは写し。
- **このリポジトリは公開されている可能性がある(GitHub Pages のため)。** パスワード・鍵・トークン・各種ID(プロジェクトID、端末ID、カレンダーID等)は **ここに書かない**。「どのファイルにあるか」だけ書く。

---

## 1. 全体像: 3つの置き場所

| 区分 | 意味 | Mac買い替えの影響 |
|---|---|---|
| **A. クラウド** | GitHub Pages、Firebase、Cloud Functions(Cloud Run) | なし(URLで開くだけ) |
| **B. Macの中だけ** | `~/` 以下のスクリプト・定期実行・秘密鍵 | **再構築が必要** |
| **C. Chromeの中だけ** | 拡張機能、拡張内のデータ、ログイン状態 | **移し替えが必要** |

方針: **B と C をできるだけ減らし、A に寄せる。**

### いちばん危ない3点(引っ越し・故障で失う可能性が高い順)

1. **`~/firebase-cal-sync`(カレンダー同期・メール取り込みの本体)は、GitHubに無く、Macにしかない。** Macが壊れると本体のソースを失う。
2. **秘密鍵のファイルがMacにしかない。** 失っても再発行すれば戻る(手順は 3-3)が、再発行まで該当機能が止まる。
3. **「どこまで取得済みか」を記録した状態ファイル**(`~/fb-upload/box-seen.json`、`uploaded-log.json`、`update-log.json`、`~/現場元データ`)を失うと、全件やり直しになる。

---

## 2. 機能台帳

凡例: 区分 A=クラウド / B=Macのみ / C=Chromeのみ。「要確認」は未確認(推測を書かない)。

### 2-1. 案件管理の本体

| 機能 | 役割 | 区分 | ソース置き場 | 壊れたら | 引っ越し時 |
|---|---|---|---|---|---|
| my-sheet 画面群 (index / today / action / calendar / admin / sms / kari-yoyaku / schedule-check / viewer ほか) | 案件・日程・連絡・仮予約の画面 | A (GitHub Pages + Firebase Realtime Database) | GitHub `kageyama1202/my-sheet`。Macの `~/my-sheet` は写し(`_old_20261204` は旧ファイルの退避) | GitHubの履歴から前の版へ戻す。反映遅れ(最大30〜40分)は、画面のバージョン表示で見分ける | URLで開くだけ。`~/my-sheet` は git clone し直し |
| action.html の専用モード | `action.html?solo=1` で開くと「トップ」「全予定」リンクを消し、戻る操作でも他ページへ出ない。iPadのホーム画面アイコン用 | A | 同上 | `?solo=1` を外せば通常表示 | なし |
| shared-modal.js / .css | 案件モーダル(全ページ共通) | A | 同上 | 同上。壊すと全ページに影響 | 同上 |
| firebase-db.js / user-scope.js / login.html / user-admin.html | Firebase接続、ログイン(PIN)、利用者ごとのデータ分離 | A | 同上 | 全HTMLに `firebase-auth.js` が必須。認証まわりを変えるときは先に構成を確認(過去にiPadのログインが壊れた事故あり) | 同上 |
| **カレンダー同期 + メール取り込み** (Cloud Functions: onTaskChanged, syncAll, mailPollGmail ほか) | Firebaseの変更をGoogleカレンダー・管理表へ反映。Gmailから依頼メールを10分ごとに取り込み | A (実行) / **B (ソースがMacだけ)** | **Macの `~/firebase-cal-sync/functions/index.js` のみ(GitHubに無い)**。日付付きの `.bak_*` が同じフォルダにある | 3-2 の手順で再デプロイ。障害復旧は 3-4 | **フォルダごと移す。可能なら先にGitHub(非公開リポジトリ)へ。** `service-account.json` は再発行(3-3) |
| 戸澤さんの利用 | 同じ仕組みを別データで使う。admin.htmlはCSV貼り付け | A | 同上 | admin.htmlのCSV取込は戸澤さん用に必ず残す | なし |

### 2-2. Salesforce(SF)まわり

| 機能 | 役割 | 区分 | ソース置き場 | 壊れたら | 引っ越し時 |
|---|---|---|---|---|---|
| **SF Report Probe**(自作Chrome拡張) | SFレポートの自動取り込み(平日日中15分おき)、BOX自動取得(前日17:00・当日7:45) | **C** | Macのデスクトップ `sf-report-probe` フォルダ(パッケージ化されていない拡張) | Chromeの拡張機能画面で読み込み直す。拡張のタブ(SFレポート・admin.html)は閉じない | **フォルダごと移し、新しいChromeで「パッケージ化されていない拡張」として読み込み。SFにログイン** |
| 取得PDFの自動取り込み (`genba_ingest.py`) | 落ちたBOXファイルを `~/現場元データ/_inbox` へ移してPDF化し、Firebaseの案件ファイルへ。BOXの中身が変わった版は「_更新月日-時分」の名前で送る。状態は `~/fb-upload/ingest-status.js` で書き、問題があれば案件画面に赤い警告とMacの通知を出す | **B** | Macの `~/genba_tools/` | 案件画面の赤い警告と `ingest_log.txt` を見る | `~/genba_tools` を移し、定期実行(launchd)を再設定 |
| 手配→現場フォルダ→Goodnotes用PDF (`genba.py`, `build_site_pdf.py`) | 手配ページ・現場ページ・BOXからGoodnotes用PDFを作る(Chrome操作はClaude in Chrome) | **B + C** | `~/genba_tools/`、手順書 `HAIKU手順.md` | 手順書どおりに再実行。失敗した手配は `失敗.txt` に記録される | `~/genba_tools` を移す。**Chromeのダウンロード先を iCloud「goodnotesに入れる用」に設定**。Ghostscript が必要 |
| 地番照合 (`takara.py`) | 取り込み済みデータの地番を照合して書き込む | **B** | `~/genba_tools/`、手順書 `TAKARA手順.md` | 手順書どおり。ログイン画面が出たら止める | 同上 |
| PDFのFirebase送信 (`~/fb-upload/upload-pdfs.js`, `run.sh`) | iCloud「goodnotesに入れる用」のPDFをFirebase Storageへ送る | **B** | Macの `~/fb-upload`(Node.js)。設定は `config.json`(利用者キー、DB、バケット) | `uploaded-log.json` で送信済みを確認。重複送信は記録で防ぐ | **`~/fb-upload` を移し、`npm install`。`serviceAccount.json` は再発行(3-3)。状態ファイルも必ず移す** |
| SF更新チェック (`check-updates.js`) | 更新を検知し「更新あり」を出す。`box-seen.json` と比べる | **B** | `~/fb-upload` | `run.sh` の末尾で実行される。失敗してもPDF送信には影響しない | 同上 |
| **朝のやつ `/asa` ほか**(Claudeのスキル `asa`, `takara-sync`, `genba-dl`) | 朝の取得・照合を一括で実行する指示書 | **B** | **Macの `~/.claude/skills/`(GitHubに無い)** | スキルのフォルダを復元して再読み込み | **`~/.claude/skills/` の3フォルダを新しいMacへコピー** |
| SF入力スキル (下見日時入力ほか) | SFへ下見日・時間を入力するClaudeのスキル | Claude側 | アカウントに保存 | スキルの有効化を確認 | 不要。SFへのログインだけ必要 |
| ~~mail-collect~~ **(使っていない: 2026-12-13確認)** | 旧: Gmail・iMessage・連絡先の書き出しとFirebase送信。メール取り込みはCloud Functions(mailPollGmail)に移行済み | B | Macの `~/mail-collect` | 対象外 | **引っ越し不要。** 中に認証ファイル(`credentials.json`、`token.json`)があるので、移さず、Gmailのアプリ連携を取り消して削除するのが安全 |

### 2-3. 現場で使うツール

| 機能 | 役割 | 区分 | ソース置き場 | 壊れたら | 引っ越し時 |
|---|---|---|---|---|---|
| ~~genba-camera.html~~ (2026-12-29廃止) | 旧ウェブ版カメラ。どこからもリンクしていない(ファイルは残置) | A | リポジトリ | 対象外 | なし |
| **現場カメラ(iPadアプリ)** | 現場名・日時・住所を焼き込む撮影アプリ(SwiftUI)。案件モーダルの「📷 撮影」(genbacam://)で開くと、写真を案件の「写真」へ直接送る(初回に暗証番号)。無料署名は7日で失効 | **B** | Macの `~/Documents/GenbaCamera`(Xcodeプロジェクト)。差し替えるのは `ContentView.swift`・`CameraController.swift`・`CaseUpload.swift`(と `Info.plist`) | iPadをMacにつなぎ `bash ~/genba_tools/reinstall_camera.sh --force` | **フォルダを移し、Xcodeに同じApple IDでサインイン。`~/genba_tools/reinstall_camera.sh` の中の端末IDは、新しい環境でiPadをつないで確認(スクリプトの先頭の UDID)** |
| 現場カメラの自動入れ直し | iPad接続時、前回から1日以上たっていれば自動で署名を作り直して入れ直す | **B** | `~/genba_tools/reinstall_camera.sh`、ログ `camera_log.txt` | ログを見る。iPadのロック解除が必要なことが多い | **launchdの設定を再作成(要確認: 設定ファイルの場所)** |
| 現場写真の取り込み (`~/fb-upload/upload-photos.js`) | iCloud「現場写真」の邸フォルダの写真を案件の「写真」へ送る(30分おき)。アプリが直接送った分は二重にしない。iCloudから降りていない写真はダウンロードしてから送る | **B** | Macの `~/fb-upload`。前の版は `upload-photos.js.bak_v3` | `photos.log` を見る | `~/fb-upload` を移し、`install-photos-job.sh` を実行 |
| genba-mode / pdf-note / genba-annotate / genba-upload | ファイル閲覧・PDF書き込み・写真閲覧 | A | リポジトリ | 前の版へ戻す | なし |
| bath-diagram / kitchen-diagram | 浴室・キッチン図面の作図 | A | リポジトリ | 前の版へ戻す | なし |
| geocode_tool.html + `chiban.json.gz` | 地番から座標を出す(法務省データ → Google → 国土地理院) | A | リポジトリ(データ約7.5MB) | 前の版へ戻す | なし |
| chiban_navi(Androidアプリ) | 地番をオフラインで座標にしてナビ | B (Flutter) | Macの `~/chiban_navi` | 要確認 | フォルダを移す。Flutter SDK が必要 |
| MyClip4 (定型文クリップ、SF用Chrome拡張) | SFの入力欄に定型文・よく使う文字を出す | **C** | 拡張フォルダの場所は要確認 | 拡張を読み込み直す | **定型文・履歴は今のChromeの中だけ。書き出し機能が未作成。買い替え前に控えるか、機能を作る** |
| clipboard.html / sms.html / kari-yoyaku.html / nyuko-calc | 定型文、SMS定型文、仮予約、搬入判定 | A | リポジトリ(nyuko系のファイル名は要確認) | 前の版へ戻す | なし |

### 2-4. 役割がまだ確認できていないもの

`~/スクショ` / `~/genba_tools_backup_20261104_1157`(11月4日時点の `genba_tools` の退避と思われる) / `~/現場元データ`(BOXから落とした元データ置き場。中身は未確認だが、無いと全件やり直しになる)

---

## 3. 復旧の手順

### 3-1. Mac買い替え時チェックリスト

買い替える **前** に:
1. このファイルを最新にする。
2. 次のフォルダをまとめて新しいMacへ移す(Time Machine や外付けでよい): `~/firebase-cal-sync` `~/fb-upload` `~/genba_tools` `~/現場元データ` `~/chiban_navi` `~/Documents/GenbaCamera` `~/.claude/skills` と、デスクトップの `sf-report-probe`。
3. MyClip4 の定型文・履歴を控える。
4. 秘密ファイルは、コピーするか再発行するかを決める(3-3)。

**古いMacを手放す前に(移行が全部済んでから):**
- 「すべてのコンテンツと設定を消去」で初期化する(FileVault オン推奨)。`~/mail-collect` の認証ファイルもこれで消える。念のため、Googleアカウントの「サードパーティのアプリ」で、使っていない連携(mail-collect 用)を取り消す。

新しいMacで:
1. Chrome、Claudeデスクトップ、Xcode、Node.js、Python、gcloud/firebase CLI、git、Ghostscript を入れてログイン。
2. 上のフォルダを置き、`~/my-sheet` は git clone。
3. `~/fb-upload` と `~/firebase-cal-sync/functions` で `npm install`。
4. 定期実行(launchd)を再設定: 取得PDFの取り込み、現場カメラの入れ直し(場所は要確認)。
5. Chromeに SF Report Probe と MyClip4 を読み込み、SFにログイン。ダウンロード先を iCloud「goodnotesに入れる用」に。
6. iPadをつないで現場カメラを入れ直し。
7. 朝のやつ `/asa` を1回通して、動作を確認。

### 3-2. カレンダー同期のデプロイ

`cd ~/firebase-cal-sync && firebase deploy --only functions`
**`gcloud run deploy` は使わない**(過去に、トリガー失敗・メモリ不足・DB URL欠落の原因になった)。

### 3-3. 秘密ファイル(中身はここに書かない)

| ファイル | 場所 | 再発行の方法 |
|---|---|---|
| `service-account.json` | `~/firebase-cal-sync/functions` | Firebase/Google Cloud コンソールで、サービスアカウントの鍵を作り直す |
| `serviceAccount.json` | `~/fb-upload` | 同上(古い鍵は削除) |
| Gmail認証(カレンダー同期側) | `~/firebase-cal-sync` | `gmail-reauth.js` |

**PIN**(画面のログイン)は Firebase の `config/authorized_pins` と `config/viewer_pins` で管理。

### 3-4. 同期が壊れたとき(カレンダーが重複・空になった)

順番に実行: ① `clearAllEvents` → ② `resetSheetAndLocks` → ③ `syncAll`。
前に `findDuplicateTasks` → `dedupeTasks`(まず dryrun)、後に `cleanOrphanEvents`(dryrun)で orphanCount が 0 になるのを確認。
注意: ロック解除が再同期を誤って起動することがあるので、手順を分けて1つずつ実行する。

---

## 4. 困った時の切り分け

1. **画面が古い/直したのに変わらない** → 画面のバージョン表示を確認(GitHub Pagesの反映遅れ)。
2. **データが出ない/ログイン画面に戻る** → Firebase とPINを確認。他の人の案件が混ざるなら、端末のキャッシュ(`appData_` + 利用者キー)を疑う。
3. **SF取り込みが止まった** → Chromeの SF Report Probe を確認(拡張の画面に実行履歴と成否が出る)。SFにログインし直す。
4. **朝のPDFが来ない** → `~/genba_tools/ingest_log.txt`、`~/fb-upload` の実行結果を確認。Macが起きていて Chrome が開いているか。
5. **現場カメラが開かない(7日切れ)** → iPadをつなぎ、`reinstall_camera.sh --force`。
6. **Claudeごとに話が噛み合わない** → 下の5を最初に貼る。

---

## 5. 新しいClaudeへの渡し方(最初の一言)

> GitHub `kageyama1202/my-sheet` の `SYSTEM.md` を読んで。これが現状の台帳。作業の最後に、該当行とVERSION日付を更新して全文を出し直して。秘密やIDは書かないで。

---

## 6. 未決・要確認の一覧

- 台帳の「要確認」: launchd設定ファイルの場所 / MyClip4 の拡張フォルダ / chiban_navi の現状 / `~/現場元データ`・`~/スクショ` の役割
- **`~/firebase-cal-sync` と `~/.claude/skills` をバックアップする場所**(`my-sheet` は公開の可能性があるため、別の非公開リポジトリが候補)
- `~/mail-collect` の後始末(使っていないので、認証ファイルごと消す。Googleアカウント側の連携の取り消しも)
- MyClip4 のデータ書き出し機能(未作成)
- 常時稼働の専用機(2017年のiMacの案)と、Mac依存を減らす方針(取り込みスクリプトのクラウド化)
- 各機能の稼働状況を1画面で見る「状態画面」(未作成)
