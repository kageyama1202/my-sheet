<!-- VERSION: 2026-12-13 (初版・下書き。「要確認」は実機/リポジトリを見て埋める) -->

# 現場システム 復旧説明書 (SYSTEM.md)

**この1枚だけ読めば、Mac買い替え・故障・緊急時に「何がどこで動いていて、どう戻すか」が分かる状態を保つ。**
最終更新: 2026-12-13

---

## 0. 更新ルール(最重要)

- 機能を **作った・直した・消した・置き場所を変えた** ときは、その作業の最後に、Claudeがこのファイルの該当行と上の VERSION 日付を更新し、**全文を出し直す**。
- 更新が止まるとこの説明書は嘘になる。「SYSTEM.md を更新して終わり」まで1つの作業とする。
- 正本は GitHub の `kageyama1202/my-sheet` 直下の `SYSTEM.md`。Macのコピーは写し。
- パスワード・鍵・暗証番号は **ここに書かない**(別の保管場所に置く。置き場所だけ書く)。

---

## 1. 全体像: 3つの置き場所

| 区分 | 意味 | Mac買い替えの影響 |
|---|---|---|
| **A. クラウド** | GitHub Pages、Firebase、Cloud Run | なし(URLで開くだけ) |
| **B. Macの中だけ** | `~/` 以下のスクリプト・自動取り込み | **再構築が必要** |
| **C. Chromeプロファイルの中だけ** | 拡張機能、拡張内のデータ、ログイン状態 | **移し替えが必要** |

方針: **B と C をできるだけ減らし、A に寄せる。** 台帳の「置き場所」列で B・C の物が、引っ越しの作業リストになる。

---

## 2. 機能台帳

凡例: 区分 A=クラウド / B=Macのみ / C=Chromeのみ。「要確認」は未確認(推測を書かない)。

### 2-1. 案件管理の本体(クラウド)

| 機能 | 役割 | 区分 | ソース置き場 | 壊れたら | 引っ越し時 |
|---|---|---|---|---|---|
| my-sheet 一式 (today / action / comm / calendar / admin / agenda / archive など) | 案件・日程・連絡の管理画面群 | A (GitHub Pages + Firebase Realtime Database) | GitHub `kageyama1202/my-sheet` (Macの `~/my-sheet` は写し) | GitHubの履歴から前の版へ戻す。画面にバージョン表示があるので、反映遅れかどうかはまずそれで見分ける | URLで開くだけ。Macの `~/my-sheet` は git clone し直し |
| shared-modal.js / .css | 案件モーダル(各ページ共通) | A | 同上 | 同上。ここを壊すと全ページに影響 | 同上 |
| firebase-db.js / user-scope.js / user-admin.html / login.html | Firebase接続、ログイン、利用者ごとのデータ分離 | A | 同上 | 要確認 | 同上 |
| カレンダー同期 (firebase-cal-sync, ontaskchanged) | Firebase変更をカレンダーへ反映 | A (Cloud Run) | Macの `~/firebase-cal-sync` / リポジトリ要確認 | デプロイ手順で再デプロイ(手順は要確認) | gcloud の再ログインとプロジェクト設定が必要(要確認) |
| 戸澤さん用の利用 | 同じ仕組みを別データで使う別利用者。admin.htmlはCSV貼り付けで使う | A | 同上 | 要確認 | なし |

### 2-2. Salesforce(SF)まわり

| 機能 | 役割 | 区分 | ソース置き場 | 壊れたら | 引っ越し時 |
|---|---|---|---|---|---|
| mail-collect | メール等の日次収集・更新 | **B** | Macの `~/mail-collect` | 要確認(実行方法・定期実行の仕組み) | **フォルダごと移し、定期実行を再設定** |
| SFファイル取得 (Claude in Chrome 経由) | 下見予定の現場のSF/Boxファイルを取得しiPad/GoodNotesへ | **B + C** | 手順はClaudeへの指示文(置き場所は要確認) | Chromeにログインし直す。手順を新しいClaudeに渡す | Chrome拡張の再インストールとSFログイン |
| SF Report Probe | SFのレポートから情報を引く自作Chrome拡張(試作) | **C** | 要確認 | 拡張を「パッケージ化されていない拡張」として読み込み直す | 拡張フォルダを新しいChromeに読み込み直す |
| SF入力スキル (下見日時入力など) | 下見日・時間をSFへ入力するClaudeのスキル | Claude側 | Claudeのスキル(アカウントに保存) | スキルの有効化を確認 | アカウントに紐づくので不要。SFへのログインだけ必要 |
| CSV取り込み | SFのCSVを取り込む流れ(CSV不要化は構想中) | 要確認 | 要確認 | 要確認 | 要確認 |

### 2-3. 現場で使うツール

| 機能 | 役割 | 区分 | ソース置き場 | 壊れたら | 引っ越し時 |
|---|---|---|---|---|---|
| genba-camera.html | 現場名・日時・住所を焼き込む撮影Webアプリ | A | リポジトリ | 前の版へ戻す | なし |
| 現場カメラ (iPadアプリ) | 同上のネイティブ版(SwiftUI) | B (ビルドはMacのXcode) | Macの `~/Documents/GenbaCamera` | **7日ごとにXcodeから入れ直しが必要** | **Xcodeの再インストール、Apple IDでの署名設定、フォルダ移動** |
| genba-mode / pdf-note / genba-annotate | ファイル閲覧・PDF書き込み・カメラの一体運用 | A | リポジトリ | 前の版へ戻す | なし |
| bath-diagram / kitchen-diagram | 浴室・キッチン図面の作図 | A | リポジトリ | 前の版へ戻す | なし |
| nyuko-calc / nyuko-min | 長尺物の搬入判定 | A | リポジトリ(ファイル名は要確認) | 同上 | なし |
| geocode_tool / chiban_navi | 地番から座標を出し、オフラインで案内 | A + B | リポジトリ (`chiban.json.gz`) / Macの `~/chiban_navi` | 要確認 | `~/chiban_navi` を移す |
| MyClip (clip.html / MyClip4) | よく使う文言をクリックでコピー | **C** | リポジトリの `clipboard.html` / 拡張フォルダは要確認 | 拡張を読み込み直す | **定型文・履歴は今のChromeプロファイル内だけ。書き出し機能が未作成のため、買い替え前に作るか手で控える** |
| sms.html | SMS定型文ツール | A | リポジトリ | 前の版へ戻す | なし |
| kari-yoyaku | 仮予約の登録 | A | リポジトリ | 前の版へ戻す | なし |

### 2-4. Macの中にあるが役割が未確認のフォルダ

`~/fb-upload` / `~/genba_tools` / `~/genba_tools_backup_20261104_1157` / `~/現場元データ` / `~/スクショ` → **要確認(Macを見て役割を書く)**

---

## 3. Mac買い替え時チェックリスト(下書き)

買い替える **前** にやる:
1. このファイルを最新にする(台帳の「区分 B・C」を見る)。
2. `~/my-sheet` を含め、GitHubに載っていないフォルダがないか確認(`~/mail-collect`, `~/firebase-cal-sync`, `~/chiban_navi`, `~/fb-upload`, `~/genba_tools`, `~/現場元データ`, `~/Documents/GenbaCamera`)。
3. MyClip の定型文・履歴を控える(書き出し機能が未作成)。
4. Chromeの同期に頼らず、拡張フォルダの場所をメモする。

新しいMacで:
1. Chrome、Claudeデスクトップ、Xcode、gcloud、git をインストールしてログイン。
2. 上のフォルダを移し、`~/my-sheet` を git clone。
3. mail-collect の定期実行を再設定。
4. Chrome拡張(SF Report Probe、MyClip)を読み込み直し。
5. SF・Firebase・GitHubにログインし直し、現場カメラをiPadへ入れ直す。
6. 今日の案件画面が開く・保存できることを確認。

---

## 4. 困った時の切り分け

1. **画面が古い/直したのに変わらない** → 画面のバージョン表示を確認(GitHub Pagesの反映遅れを疑う)。
2. **データが出ない/保存されない** → Firebase とログイン状態を確認。
3. **SF関連が動かない** → Chromeでのログイン、SFの画面変更、SF側の権限を確認(SFの管理者へは発注元の担当者経由)。
4. **Mac依存の物が動かない** → 台帳の区分 B・C の行を上から確認。
5. **Claudeごとに話が噛み合わない** → 下の「新しいClaudeへの渡し方」を最初に貼る。

---

## 5. 新しいClaudeへの渡し方(最初の一言)

> GitHub `kageyama1202/my-sheet` の `SYSTEM.md` を読んで。これが現状の台帳。作業の最後に、該当行とVERSION日付を更新して全文を出し直して。

---

## 6. 未決・要確認の一覧

- 台帳の「要確認」の行をMac/リポジトリを見て埋める
- 各機能の稼働状況を1画面で見る「状態画面」(未作成)
- MyClip のデータ書き出し機能(未作成)
- 区分 B・C の機能を、クラウドへ寄せられるか検討
