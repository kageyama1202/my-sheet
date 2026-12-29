/* shared-modal.js — 共通モーダル【全即時保存版・通信履歴機能削除済・現場チェック追加・日時重複チェック強化版・連絡区分チェック追加・施工日変更定型文追加・希望日程未定オプション追加・状況連絡機能追加・下見実施チェック追加・浴室現場チェック追加(タブ切替)・浴室吊元/配管入力追加・注目理由/連絡内容メモ追加・予定日の隣にその日の下見予定一覧を表示・BOXリンク表示と今すぐ取得ボタン追加】*/
// VERSION: 2026-12-29-001
// 【2026-12-29】「📷 撮影」は現場カメラ(iPad・iPhoneアプリ)を案件名入りで開く。「純正で撮影」は端末のカメラで撮って案件の「写真」に直接入れる。ウェブ版カメラは廃止
// 【2026-12-28】仮予約と同じ案件の統合を追加。同じ日時の相手が仮予約だけの時はチェックを付けて統合できる／右の下見予定一覧の仮予約に「統合」ボタン／担当者・電話・メール・メモは案件に引き継ぐ(app_tasks/{key}/kariMerged)／閉じた仮予約は「統合済み」で kari_yoyaku_closed に残る／モーダル左上にバージョン表示
// 【2026-12-17 v003】「PDFも見せる」は、pdf-noteの「📤 書き出し」で作った書き込み入りPDFが出る、という表示に変更
// 【2026-12-17 v002】施工者用URLの画面に「📄 PDFも見せる」のチェックを追加(初期値OFF。ONにすると、この案件のPDFも共有ページに出る)
// 【2026-12-17】案件モーダルの地図リンクで「中精度」の座標も使う(以前は地番一致・高精度だけ)
// 【2026-12-16 v001】案件モーダルに「🔗 施工者用URL」ボタンを追加。押すと、この案件の写真だけをログインなしで見られる共有URL(photo-view.html?id=…)を発行/コピー/停止できる(Cloud Runの photoShareAdmin を呼ぶ)
// 【2026-12-03 v001】CSVに施工日が無い案件(メール案件など)用に「🔨 施工日(手動)」欄を追加。入れるとtodayに通常の案件と同じく施工日順で載る(Firebase: app_tasks/{key}/manualSekouDate)。「予定日と同じ」「✕解除」ボタン付き
// CREATED: 2026-10-10 07:40
var MODAL_JS_VERSION = "2026-12-29-001";

var FB_URL = "https://project-6745138395263517914-default-rtdb.firebaseio.com";

// ★2026-10-12変更★ キッチンの現場チェック(SITECHECK_GROUPS_KITCHEN)と入力欄の組み立て(renderSiteCheckGroups)は
// キッチン作図ページ(kitchen-diagram.html)側へ移した。浴室は bath-diagram.html 側。

function normalizePhoneModal(raw) {
  if (!raw) return "";
  var s = raw.replace(/[\s\-\(\)\.\u200B\u200C\u200D\uFEFF]/g, "");
  s = s.replace(/^\+81/, "0"); s = s.replace(/^81(?=\d{9,10})/, "0");
  s = s.replace(/[^0-9]/g, ""); return s;
}
function generateTimeOptions() {
  var o = '<option value="">--:--</option>';
  for (var h = 8; h <= 20; h++) { var hh = ("0"+h).slice(-2); o += '<option value="'+hh+':00">'+hh+':00</option><option value="'+hh+':30">'+hh+':30</option>'; }
  return o;
}
function getSafeValModal(c, i) {
  if (!c) return ""; if (Array.isArray(c)) return c.length > i && c[i] != null ? String(c[i]) : ""; if (typeof c === "object") return c[i] != null ? String(c[i]) : ""; return "";
}
function formatToYMDModal(ds) {
  if (!ds) return ""; var d = String(ds).replace(/\s+/g,"").replace(/\//g,"-").replace(/\./g,"-"); var p = d.split("-");
  if (p.length === 3) return p[0]+"-"+String(p[1]).padStart(2,"0")+"-"+String(p[2]).padStart(2,"0"); return d;
}

// ============ 日時重複チェック（同時刻＝入力不可／前後72分＝警告のみ） ============
function timeToMinutesModal(t) {
  if (!t) return null;
  var p = String(t).split(':');
  if (p.length < 2) return null;
  var h = parseInt(p[0], 10), m = parseInt(p[1], 10);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}
// 住所文字列から簡易エリア名（区・市・郡など）を抽出。移動時間の妥当性を判断する材料として警告文に添える。
function extractAreaModal(addr) {
  if (!addr) return '';
  var a = String(addr).replace(/\s+/g, '');
  var s = a.match(/札幌市(.+?区)/); if (s) return s[1];
  var c = a.match(/北海道(.+?市)/); if (c && c[1].indexOf('札幌') === -1) return c[1];
  var t = a.match(/郡(.+?[町村])/); if (t) return t[1];
  return '';
}
// 指定の日付・時間について、同じ対象者の他案件(globalTasks)と仮予約(kariData)を突き合わせる。
// exact=同時刻（入力不可）／nearby=前後72分以内（警告のみ）。selfKeyは自分自身の案件を除外するため。
function findConflictsModal(date, time, selfKey, globalTasks, kariData) {
  var exact = [], nearby = [];
  var tMin = timeToMinutesModal(time);
  if (!date || tMin == null) return { exact: exact, nearby: nearby };
  Object.keys(globalTasks || {}).forEach(function (k) {
    if (k === selfKey) return;
    var o = globalTasks[k];
    if (!o || o.date !== date || !o.time) return;
    var oMin = timeToMinutesModal(o.time);
    if (oMin == null) return;
    var area = extractAreaModal(o.csvData && o.csvData[11]);
    var label = o.time + ' ' + ((o.csvData && o.csvData[4]) ? o.csvData[4] : k) + (area ? '【' + area + '】' : '');
    if (oMin === tMin) exact.push(label);
    else if (Math.abs(oMin - tMin) <= 72) nearby.push(label);
  });
  if (kariData && kariData[date]) {
    Object.keys(kariData[date]).forEach(function (kid) {
      var e = kariData[date][kid];
      if (!e || !e.start) return;
      var eMin = timeToMinutesModal(e.start);
      if (eMin == null) return;
      var st = e.status === '確定' ? '✅確定' : '🟠仮予約';
      var label = e.start + ' ' + st + '：' + (e.case_name || '') + (e.tantou ? '（' + e.tantou + '）' : '') + (e.area ? '【' + e.area + '】' : '');
      if (eMin === tMin) exact.push(label);
      else if (Math.abs(eMin - tMin) <= 72) nearby.push(label);
    });
  }
  return { exact: exact, nearby: nearby };
}

// ★2026-09-01追加★
// localStorageの案件キャッシュキー'appData'が以前は全ユーザー共通だったため、
// 同じ端末を複数人（複数PIN=複数userKey）で使い回すと、後からログインした人が
// 取得したデータでキャッシュが上書きされ、先にログインしたままの人の画面にも
// 他人の案件が混ざって見える不具合があった。index.html/today.html/calendar.htmlと
// 同じくuserKeyごとにキャッシュキー自体を分ける。
function modalAppDataKey() {
  return 'appData_' + ((typeof getUserKey === 'function') ? getUserKey() : '');
}

function openCaseModal(key, obj, globalHeaders, globalTasks, fullData, firebaseDB, onSaveCallback) {
  window.__boxDb = firebaseDB; // ★2026-11-27追加★ 依頼受信(ページ全体)でも同じDB(ユーザー別の窓口)を使うため控えておく
  var cols = obj.csvData; if (!cols) return;
  var csvSekouEmpty = (getSafeValModal(cols,2).replace(/\s+/g,"") === "");
  var sekouStr = getSafeValModal(cols,2).replace(/\s+/g,"")||obj.manualSekouDate||"未定";
  var shitamiStr = formatToYMDModal(getSafeValModal(cols,12))||"未定";
  var yoteiStr = obj.date||"未定";
  var ankenText = getSafeValModal(cols,4).trim()||"名称未設定";
  var timeOpts = generateTimeOptions();
  var isFlagged = obj.flagged || false;
  var isNeedsContact = obj.needsContact || false;
  // ★2026-10-10追加★ 注目理由・連絡内容(OFFにしても残す。再ONで復活)
  var flaggedNoteVal = obj.flaggedNote || '';
  var needsContactNoteVal = obj.needsContactNote || '';
  var scheduleType = obj.scheduleType || '';
  var isVisited = obj.shitamiVisited || false;

  // 即時保存用ヘルパー
  function saveField(updates) {
    firebaseDB.ref('app_tasks/'+key).update(updates);
    for (var k in updates) { globalTasks[key][k] = updates[k]; }
    if (fullData) { fullData.app_tasks = globalTasks; localStorage.setItem(modalAppDataKey(), JSON.stringify(fullData)); }
    showSavedMsg();
    if (typeof onSaveCallback === 'function') onSaveCallback();
  }
  function showSavedMsg() {
    var msg = document.getElementById('modal-save-msg');
    if (!msg) return;
    msg.style.display = 'inline';
    clearTimeout(msg._t);
    msg._t = setTimeout(function(){ msg.style.display = 'none'; }, 1500);
  }

  var html = '<div style="font-size:10px;color:#999;text-align:left;margin-bottom:2px;">モーダル v' + MODAL_JS_VERSION + '</div>';
  html += '<div class="modal-header-info">';
  html += '<div class="modal-date-row">🔨 '+sekouStr+' | 📋 '+shitamiStr+' | 📅 '+yoteiStr+'</div>';
  html += '<div class="modal-title-row">🏷️ '+ankenText+' <button id="modal-copy-btn" class="modal-copy-btn">コピー</button> <button id="modal-copy-name-btn" class="modal-copy-btn">名前のみコピー</button> <button id="modal-camera-btn" class="modal-copy-btn" style="background:#e8f5e9;border-color:#4caf50;color:#1b5e20;font-weight:bold;">📷 撮影</button> <button id="modal-stdcam-btn" class="modal-copy-btn" style="font-size:11px;">純正で撮影</button><input type="file" id="modal-stdcam-input" accept="image/*" capture="environment" style="display:none;"><span id="modal-stdcam-status" style="font-size:11px;color:#1b5e20;margin-left:4px;"></span> <button id="modal-note-btn" class="modal-copy-btn" style="background:#ede7f6;border-color:#5e35b1;color:#311b92;font-weight:bold;">📝 ノート</button> <button id="modal-genba-btn" class="modal-copy-btn" style="background:#fff3e0;border-color:#ef6c00;color:#e65100;font-weight:bold;">🏗 現場モード</button> <button id="modal-photos-btn" class="modal-copy-btn" style="background:#e3f2fd;border-color:#1976d2;color:#0d47a1;font-weight:bold;">🖼 写真</button> <button id="modal-share-btn" class="modal-copy-btn" style="background:#e0f7fa;border-color:#00838f;color:#006064;font-weight:bold;">🔗 施工者用URL</button></div></div>';

  var geoM = obj.geocode || null;
  var geoOkM = geoM && (geoM.confidence === 'exact' || geoM.confidence === 'high' || geoM.confidence === 'mid') && geoM.lat != null && geoM.lng != null;
  var geoNeedsReviewM = geoM && (geoM.confidence === 'low' || geoM.confidence === 'fail');

  html += '<div class="modal-section"><h4>📄 CSVデータ</h4><table class="modal-table">';
  for (var idx = 0; idx < globalHeaders.length; idx++) {
    var val = getSafeValModal(cols,idx), dh = val.replace(/\n|\r/g,'<br>'), ct = val.replace(/\s+/g,'');
    if (idx===11&&ct!=="") {
      var mapUrlM = geoOkM
        ? 'https://www.google.com/maps/search/?api=1&query='+geoM.lat+','+geoM.lng
        : 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(ct);
      dh='<a href="'+mapUrlM+'" target="_blank" style="color:#0056b3;font-weight:bold;">🗺️ '+val+'</a>';
      dh += ' <button type="button" class="modal-copy-btn modal-addr-copy-btn" data-addr="'+val.replace(/\s+/g,' ').trim().replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')+'">📋 住所コピー</button>';
      if (geoNeedsReviewM) dh += ' <span style="color:#c9721f;font-size:11px;font-weight:600;" title="住所照合ツールで座標を特定できませんでした">📍要確認</span>';
    }
    else if (idx===6&&ct!=="") dh='<a href="tel:'+ct+'" style="color:#0056b3;font-weight:bold;">📞 '+val+'</a>';
    html += '<tr><th>'+(globalHeaders[idx]||'列'+(idx+1))+'</th><td>'+dh+'</td></tr>';
  }
  if (geoM) {
    var confLabelM = {exact:'🟡 地番一致', high:'🟢 高精度', mid:'🔵 中精度', low:'🟠 低精度', fail:'🔴 失敗'}[geoM.confidence] || geoM.confidence;
    var geoMapUrlM = 'https://www.google.com/maps/search/?api=1&query='+geoM.lat+','+geoM.lng;
    var geoRowHtml = confLabelM + ' &nbsp; <a href="'+geoMapUrlM+'" target="_blank" style="color:#0056b3;font-weight:bold;">🗺️ <code>'+geoM.lat+', '+geoM.lng+'</code></a>';
    if (geoM.address) geoRowHtml += '<br><span style="color:#888;font-size:11px;">'+geoM.address+'</span>';
    if (geoM.candidates && geoM.candidates.length > 0) {
      geoRowHtml += '<br><span style="color:#c9721f;font-size:11px;">丁目省略のため他候補あり（要確認）:</span>';
      geoM.candidates.forEach(function(c) {
        var cUrl = 'https://www.google.com/maps/search/?api=1&query='+c.lat+','+c.lng;
        geoRowHtml += '<br><span style="font-size:11px;color:#666;">'+c.key+' <a href="'+cUrl+'" target="_blank" style="color:#0056b3;">🗺️ 地図</a></span>';
      });
    }
    // ★2026-11-28追加★ 報告書用の住所(街区まで)。住所照合ツールが座標から作って geocode/jukyo に保存したもの。
    var jkM = geoM.jukyo || null;
    if (jkM && jkM.text) {
      var jkAttr = String(jkM.text).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
      var jkRow = '<span style="font-weight:bold;color:#2e7d32;">'+escHtmlModal(jkM.text)+'</span>';
      jkRow += ' <button type="button" class="modal-copy-btn modal-addr-copy-btn" data-addr="'+jkAttr+'">📋 住所コピー</button>';
      if (jkM.level === 'chome') jkRow += '<br><span style="color:#c9721f;font-size:11px;font-weight:600;">⚠ 丁目止まり（街区不明）— 現地で確認してください</span>';
      else if (jkM.full) jkRow += '<br><span style="color:#888;font-size:11px;">参考（号は誤差あり）: '+escHtmlModal(jkM.full)+'</span>';
      html += '<tr><th>🏠 街区住所(報告書用)</th><td>'+jkRow+'</td></tr>';
    } else if (jkM && jkM.level === 'none') {
      html += '<tr><th>🏠 街区住所(報告書用)</th><td><span style="color:#c9721f;font-size:12px;font-weight:600;">不明（要人力調査）</span></td></tr>';
    }
    html += '<tr><th>📍座標(照合ツール)</th><td>'+geoRowHtml+'</td></tr>';
  }
  html += '</table></div>';

  html += '<div class="modal-section"><h4 class="green">📝 進捗管理</h4>';
  html += '<div style="margin:10px 0;"><label style="font-weight:bold;font-size:13px;">🚦 ステータス:</label>';
  html += '<div id="kanban-bar" style="margin-top:6px;"></div><div id="kanban-sf-note" style="margin-top:4px;font-size:11px;color:#888;"></div></div>';
  html += '<div class="modal-check-row">';
  html += '<label><input type="checkbox" id="modal-constructionDateConfirmed"'+(obj.constructionDateConfirmed?' checked':'')+'> 🔨 施工日確定</label></div>';
  html += '<div class="modal-check-row" style="margin-top:8px; padding-left:20px;">';
  html += '<label><input type="checkbox" id="modal-heardFromCarpenter"'+(obj.heardFromCarpenter?' checked':'')+'> 👨‍🔧 大工さん</label>';
  html += '<label><input type="checkbox" id="modal-heardFromAccountant"'+(obj.heardFromAccountant?' checked':'')+'> 📊 帳場さん</label></div>';
  html += '<div class="modal-check-row">';
  html += '<label><input type="checkbox" id="modal-emailSent"'+(obj.emailSent?' checked':'')+'> ✉️ 施工日確認メール済</label>';
  html += '<label><input type="checkbox" id="modal-finalReport"'+(obj.finalReport?' checked':'')+'> 📋 最終報告完了</label></div>';
  html += '</div>';

  html += '<div id="modal-kari-merged"></div>';
  html += '<div class="modal-section"><h4 class="green">📅 下見スケジュール</h4>';

  // 📞 連絡区分（こちらから連絡して決定 ／ 先方にて日時指定あり）※排他選択・即時保存・解除可
  html += '<div class="modal-check-row" id="schedule-type-row" style="margin-bottom:10px;">';
  html += '<label><input type="radio" name="modal-schedule-type" id="modal-schedule-ours" value="ours"'+(scheduleType==='ours'?' checked':'')+'> 📞 こちらから連絡して決定</label>';
  html += '<label><input type="radio" name="modal-schedule-type" id="modal-schedule-client" value="client"'+(scheduleType==='client'?' checked':'')+'> 📅 先方にて日時指定あり</label>';
  html += '<button type="button" id="modal-schedule-clear" style="margin-left:8px;font-size:11px;color:#888;background:none;border:1px solid #ccc;border-radius:3px;padding:2px 8px;cursor:pointer;">✕ 解除</button>';
  html += '</div>';

  // ★2026-11-12変更★ 左=入力欄、右=その日の下見予定一覧(modal-day-list)の2カラム。狭い画面では右が下に折り返す。
  html += '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;"><div style="flex:1 1 340px;min-width:0;">';
  html += '<div class="modal-input-row"><label>📅 予定日:</label><input type="date" id="modal-date" value="'+(obj.date||'')+'" /></div>';
  // ★2026-12-03追加★ CSVに施工日が無い案件(メール案件など)だけ、手動の施工日を入れられる。todayは施工日で並ぶので、入れるとtodayに載る。
  if (csvSekouEmpty) {
    html += '<div class="modal-input-row"><label>🔨 施工日(手動):</label><input type="date" id="modal-sekou-manual" value="'+(obj.manualSekouDate||'')+'" /> <button type="button" id="modal-sekou-same" style="margin-left:6px;font-size:11px;padding:2px 8px;cursor:pointer;">予定日と同じ</button> <button type="button" id="modal-sekou-clear" style="font-size:11px;color:#888;background:none;border:1px solid #ccc;border-radius:3px;padding:2px 8px;cursor:pointer;">✕</button></div>';
    html += '<div style="font-size:11px;color:#7b1fa2;margin:-2px 0 6px 2px;">※SFのCSVに施工日が無い案件用。入れるとtodayに施工日順で載ります</div>';
  }
  html += '<div class="modal-input-row"><label>⏰ 時間:</label><select id="modal-time">'+timeOpts+'</select></div>';
  html += '<div class="modal-input-row"><label>📝 時間メモ:</label><input type="text" id="modal-timenote" maxlength="60" placeholder="例：11時の○○邸終了後すぐ" value="'+escHtmlModal(obj.timeNote||'')+'" style="flex:1;min-width:0;padding:6px 8px;border:1px solid #ccc;border-radius:4px;font-size:14px;" /></div>';
  html += '<div id="modal-time-warn" style="display:none;background:#fff3cd;color:#7a5b00;font-size:11px;padding:5px 8px;border-radius:4px;margin:2px 0 6px;white-space:pre-line;"></div>';
  var orderValInt = parseInt(obj.order, 10);
  var orderValSafe = (!isNaN(orderValInt) && orderValInt >= 1) ? orderValInt : '';
  html += '<div class="modal-input-row"><label>🔢 順:</label><input type="number" id="modal-order" min="1" step="1" placeholder="番号" value="'+orderValSafe+'" /></div>';
  html += '</div>';
  html += '<div id="modal-day-list" style="flex:1 1 230px;min-width:200px;max-height:280px;overflow:auto;box-sizing:border-box;border:1px solid #a5d6a7;border-radius:6px;background:#f1f8e9;padding:8px;font-size:12px;"></div>';
  html += '</div></div>';

  // 🚗 下見実施チェック（2026-09-01追加）：agenda.htmlの「毎朝の未確認チェック」と同じロジックの
  // モーダル側ミラー。GPS等での自動判定は不可能なため、本人が手動でチェックする一手間を前提にする。
  // 「✅ 行った」：専用フラグshitamiVisitedのみを立てる（localStatusには連動させない＝ステータス管理は
  //   現状形骸化しているためそこには触れない方針）。
  // 「❌ 行けなかった」：メモ欄末尾に自動記録を追記＋予定date/timeをクリア＋連絡必要フラグを自動ON。
  html += '<div class="modal-section"><h4 style="color:#5c6bc0;margin-bottom:6px;">🚗 下見実施チェック</h4>';
  html += '<div id="modal-visited-status" style="font-size:12px;color:#888;margin-bottom:8px;">'
    + (isVisited ? ('✅ 実施済み' + (obj.shitamiVisitedAt ? '（' + String(obj.shitamiVisitedAt).slice(0,16).replace('T',' ') + '）' : '')) : '未確認')
    + '</div>';
  html += '<button type="button" id="modal-visited-yes" style="font-size:12px;padding:6px 12px;border:1px solid #2e7d32;border-radius:4px;background:#e8f5e9;color:#1b5e20;font-weight:bold;cursor:pointer;margin-right:6px;margin-bottom:4px;">✅ 現地下見完了</button>';
  html += '<button type="button" id="modal-visited-undo" style="'+(isVisited?'':'display:none;')+'font-size:12px;padding:6px 12px;border:1px solid #757575;border-radius:4px;background:#f5f5f5;color:#424242;font-weight:bold;cursor:pointer;margin-right:6px;margin-bottom:4px;">↩ 完了を取り消す</button>';
  html += '<button type="button" id="modal-visited-revisit" style="font-size:12px;padding:6px 12px;border:1px solid #ef6c00;border-radius:4px;background:#fff3e0;color:#e65100;font-weight:bold;cursor:pointer;margin-right:6px;margin-bottom:4px;">🔁 再訪問が必要</button>';
  html += '<button type="button" id="modal-visited-no" style="font-size:12px;padding:6px 12px;border:1px solid #c62828;border-radius:4px;background:#ffebee;color:#b71c1c;font-weight:bold;cursor:pointer;margin-bottom:4px;">❌ 行けなかった</button>';
  html += '</div>';

  // 🔄 施工日の変更希望（定型文）：ビルダー・邸名・住所・現在日程はCSVから自動、希望日程とメモのみ手入力。
  // コピーボタンで定型文をクリップボードへ。工務担当者名(cols[8])に完全一致する電話番号がkoumu_contactsに
  // 登録されていれば、そのままメッセージアプリを起動できるリンクも表示する（送信は人間が行う）。
  var changeReqKibouVal = obj.changeReqKibou || '';
  var changeReqBikoVal = obj.changeReqBiko || '';
  var changeReqMiteiVal = obj.changeReqMitei || false;
  html += '<div class="modal-section"><h4 style="color:#8e24aa;margin-bottom:6px;">🔄 施工日の変更希望</h4>';
  html += '<div class="modal-input-row"><label>希望日程:</label><input type="text" id="modal-changereq-kibou" placeholder="例：〇〇/〇〇〜〇〇" value="'+escHtmlModal(changeReqKibouVal)+'"'+(changeReqMiteiVal?' disabled':'')+' /></div>';
  html += '<div class="modal-check-row" style="margin-top:0;margin-bottom:8px;"><label><input type="checkbox" id="modal-changereq-mitei"'+(changeReqMiteiVal?' checked':'')+'> 希望日程は未定（現状の施工日には間に合わない）</label></div>';
  html += '<div class="modal-input-row"><label>備考:</label><input type="text" id="modal-changereq-biko" placeholder="備考" value="'+escHtmlModal(changeReqBikoVal)+'" /></div>';
  html += '<div style="margin-top:8px;">';
  html += '<button type="button" id="modal-changereq-copy" style="font-size:12px;padding:6px 14px;border:1px solid #8e24aa;border-radius:4px;background:#f3e5f5;color:#6a1b9a;font-weight:bold;cursor:pointer;">📋 定型文コピー</button>';
  html += '<a id="modal-changereq-sms" href="#" style="display:none;margin-left:8px;font-size:12px;padding:6px 14px;border-radius:4px;background:#6a1b9a;color:#fff;font-weight:bold;text-decoration:none;">💬 工務担当者へメッセージ</a>';
  html += '</div>';
  html += '<div id="modal-changereq-status" style="font-size:11px;color:#888;margin-top:6px;"></div>';
  html += '</div>';

  // 📞 状況連絡：施工日変更とは無関係な一般連絡用。引用する自動項目は変更依頼と同じ、自由記述の「状況」欄のみ。
  var statusReportVal = obj.statusReportText || '';
  html += '<div class="modal-section"><h4 style="color:#00695c;margin-bottom:6px;">📞 状況連絡</h4>';
  html += '<div class="modal-input-row"><label>状況:</label><input type="text" id="modal-statusreport-text" placeholder="例：下見の日程について確認中です" value="'+escHtmlModal(statusReportVal)+'" /></div>';
  html += '<div style="margin-top:8px;">';
  html += '<button type="button" id="modal-statusreport-copy" style="font-size:12px;padding:6px 14px;border:1px solid #00695c;border-radius:4px;background:#e0f2f1;color:#004d40;font-weight:bold;cursor:pointer;">📋 定型文コピー</button>';
  html += '<a id="modal-statusreport-sms" href="#" style="display:none;margin-left:8px;font-size:12px;padding:6px 14px;border-radius:4px;background:#004d40;color:#fff;font-weight:bold;text-decoration:none;">💬 工務担当者へメッセージ</a>';
  html += '</div>';
  html += '<div id="modal-statusreport-status" style="font-size:11px;color:#888;margin-top:6px;"></div>';
  html += '</div>';

  // ★2026-10-11変更★ 報告書/施工図からの自動入力欄は作図ページ(bath-diagram.html)へ移した。


  var memoVal = obj.memo || '';
  var memoIsLong = memoVal.length > 300;
  html += '<div class="modal-section"><h4 class="blue">💬 メモ';
  if (memoIsLong) html += ' <span style="font-size:11px;color:#888;font-weight:normal;">（' + memoVal.length + '文字）</span>';
  html += '</h4>';
  if (memoIsLong) {
    html += '<div id="memo-preview" style="font-size:12px;color:#666;background:#f5f5f5;padding:8px;border-radius:4px;margin-bottom:6px;max-height:80px;overflow:hidden;white-space:pre-wrap;">' + escHtmlModal(memoVal.substring(0, 200)) + '...</div>';
    html += '<button onclick="toggleMemoEdit()" style="font-size:12px;color:#1a73e8;background:none;border:none;cursor:pointer;margin-bottom:6px;">✏️ 編集する</button>';
    html += '<div id="memo-edit-area" style="display:none;">';
    html += '<textarea class="modal-memo" id="modal-memo" placeholder="メモを入力...">' + escHtmlModal(memoVal) + '</textarea>';
    html += '</div>';
  } else {
    html += '<textarea class="modal-memo" id="modal-memo" placeholder="メモを入力...">' + escHtmlModal(memoVal) + '</textarea>';
  }
  html += '</div>';

  // ★2026-11-27追加★ 📦 BOX：SFレポートの「BOX」列(app_meta/boxLinks/{キー})のリンクを表示。
  // 拡張機能(SF Report Probe v0.4.0以降)が入っているChromeでだけ「今すぐ取得」ボタンが出る。
  html += '<div class="modal-section" id="box-section" style="display:none;"><h4 style="color:#0277bd;margin-bottom:6px;">📦 BOX</h4>';
  html += '<div id="box-links" style="font-size:13px;"></div>';
  html += '<button type="button" id="box-fetch-btn" style="display:none;margin-top:6px;font-size:13px;padding:8px 16px;border:1px solid #0277bd;border-radius:4px;background:#e1f5fe;color:#01579b;font-weight:bold;cursor:pointer;">⬇ 今すぐ取得</button>';
  html += '<div id="box-status" style="font-size:11px;color:#888;margin-top:4px;"></div>';
  html += '</div>';

  // ★2026-10-11変更★ 📐 作図：入力と図面表示は別ページ(bath-diagram.html)。モーダルにはボタンだけ置く。
  // ボタン名は「作図」にしてある(先々キッチンも同じボタンから作図ページへ行く想定)。
  html += '<div class="modal-section"><h4 style="color:#00695c;margin-bottom:6px;">📐 現地情報・作図</h4>';
  html += '<button type="button" id="sakuzu-open-btn" style="font-size:13px;padding:10px 22px;border:1px solid #00695c;border-radius:4px;background:#e0f2f1;color:#004d40;font-weight:bold;cursor:pointer;">📐 現地情報・作図を開く</button>';
  html += '</div>';

  // 📎 添付ファイル（Firebase Storage: users/{userKey}/case_files/{key}/）
  // capture="environment"を外し、accept + multiple のみにする。
  // → タップ時に「カメラで撮影／写真ライブラリから選択／ファイルを選択」の
  //   選択肢が出るようになる（capture指定があるとカメラ直起動に固定されてしまう）。
  html += '<div class="modal-section"><h4 style="color:#00897b;margin-bottom:6px;">📎 添付ファイル</h4>';
  html += '<div id="attach-list" style="font-size:12px;color:#888;margin-bottom:8px;">読込中...</div>';
  html += '<input type="file" id="attach-file-input" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx" multiple style="font-size:12px;" />';
  html += '<div id="attach-upload-status" style="font-size:11px;color:#888;margin-top:4px;"></div>';
  html += '</div>';

  html += '<div style="margin-top:18px;text-align:center;">';
  html += '<button class="modal-flag-btn'+(isFlagged?' flagged':'')+'" id="modal-flag-btn">'+(isFlagged?'⚑ 注目中':'⚐ 注目')+'</button>';
  html += '<button class="modal-contact-btn'+(isNeedsContact?' active':'')+'" id="modal-contact-btn" style="margin:4px 6px;padding:5px 14px;border-radius:4px;font-size:12px;font-weight:bold;cursor:pointer;border:1px solid #00838f;background:'+(isNeedsContact?'#00bcd4':'#e0f7fa')+';color:'+(isNeedsContact?'#fff':'#006064')+';">'+(isNeedsContact?'📞 連絡必要中':'📞 連絡必要')+'</button>';
  html += '<button id="modal-delete-btn" style="margin:4px 6px;padding:5px 14px;border-radius:4px;font-size:12px;font-weight:bold;cursor:pointer;border:1px solid #c62828;background:#fff;color:#c62828;">🗑 この案件を削除</button>';
  html += '<span class="modal-save-msg" id="modal-save-msg">✔ 保存しました</span>';
  html += '<div style="width:100%;text-align:right;font-size:10px;color:#aaa;margin-top:6px;">shared-modal.js v' + MODAL_JS_VERSION + '</div>';
  html += '<a id="modal-mailer-link" href="mailer-test.html?key='+encodeURIComponent(key)+'" class="modal-mailer-btn">✉️ メール送信</a>';
  var _smsTel = normalizePhoneModal(getSafeValModal(cols,6));
  var _smsLabel = encodeURIComponent(getSafeValModal(cols,5).trim()||key);
  var _smsCase = encodeURIComponent(getSafeValModal(cols,4).trim()||key);
  html += '<a href="sms.html?tel='+_smsTel+'&label='+_smsLabel+'&casename='+_smsCase+'&casekey='+encodeURIComponent(key)+'" class="modal-sms-btn">💬 SMS作成</a>';
  html += '</div>';

  // ★2026-10-10追加★ 注目理由・連絡内容の入力欄。ボタン行の「下」に置くことで、ONにした瞬間に
  // ボタンの位置がずれない。ONの時だけ表示。OFFにしても入力済みテキストは保持する(再ONで復活)。
  // today.htmlの備考列が「通常→注目理由→連絡内容」と交替表示するための元データ。
  html += '<div id="modal-flag-note-wrap" style="display:'+(isFlagged?'block':'none')+';margin-top:10px;padding:8px;border:1px solid #f48fb1;border-radius:6px;background:#fff0f5;">';
  html += '<label for="modal-flag-note" style="display:block;font-size:12px;font-weight:bold;color:#ad1457;margin-bottom:4px;">⚑ 注目理由</label>';
  html += '<textarea id="modal-flag-note" placeholder="なぜ注目か(一覧に交替表示されます)" style="width:100%;box-sizing:border-box;min-height:44px;font-size:13px;padding:6px;border:1px solid #f48fb1;border-radius:4px;">'+escHtmlModal(flaggedNoteVal)+'</textarea>';
  html += '</div>';
  html += '<div id="modal-contact-note-wrap" style="display:'+(isNeedsContact?'block':'none')+';margin-top:8px;padding:8px;border:1px solid #4dd0e1;border-radius:6px;background:#e0f7fa;">';
  html += '<label for="modal-contact-note" style="display:block;font-size:12px;font-weight:bold;color:#006064;margin-bottom:4px;">📞 連絡内容</label>';
  html += '<textarea id="modal-contact-note" placeholder="誰に何を連絡するか(一覧に交替表示されます)" style="width:100%;box-sizing:border-box;min-height:44px;font-size:13px;padding:6px;border:1px solid #4dd0e1;border-radius:4px;">'+escHtmlModal(needsContactNoteVal)+'</textarea>';
  html += '</div>';

  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-overlay').style.display = 'block';
  document.getElementById('modal-time').value = obj.time || '';

  var kanbanStatuses=['依頼','連絡済','下見日確定','下見実施済','報告書提出済','施工日連絡済'];
  var kanbanColors=['#90a4ae','#42a5f5','#ffb300','#66bb6a','#26a69a','#00695c'];
  var sfStatus=getSafeValModal(cols,1).replace(/\s+/g,"");
  var sfMap={'下見実施中':'連絡済','下見日程確定':'下見日確定','下見完了':'報告書提出済'};
  var sfLocal=sfMap[sfStatus]||sfStatus||'依頼';
  var localSt=obj.localStatus||'';
  var sfRank=kanbanStatuses.indexOf(sfLocal);if(sfRank===-1)sfRank=0;
  var localRank=kanbanStatuses.indexOf(localSt);if(localRank===-1)localRank=-1;
  var currentStatus=localRank>=sfRank?localSt:sfLocal;
  if(kanbanStatuses.indexOf(currentStatus)===-1) currentStatus='依頼';

  var kanbanBar=document.getElementById('kanban-bar');var selectedStatus=currentStatus;
  kanbanStatuses.forEach(function(st,i){
    var btn=document.createElement('div');btn.className='kanban-step';
    var isActive=kanbanStatuses.indexOf(selectedStatus)>=i;
    btn.style.background=isActive?kanbanColors[i]:'#f5f5f5';btn.style.color=isActive?'#fff':'#999';btn.textContent=st;
    btn.addEventListener('click',function(){
      selectedStatus=st;
      var bs=kanbanBar.children;
      for(var j=0;j<bs.length;j++){var a=kanbanStatuses.indexOf(st)>=j;bs[j].style.background=a?kanbanColors[j]:'#f5f5f5';bs[j].style.color=a?'#fff':'#999';}
      saveField({localStatus:selectedStatus});
    });
    kanbanBar.appendChild(btn);
  });
  document.getElementById('kanban-sf-note').textContent='SF: '+sfStatus+' → ローカル: '+currentStatus;

  // 住所コピー（iPad単体運用向け：clipboard API失敗時はexecCommandにフォールバック）
  Array.prototype.forEach.call(document.querySelectorAll('.modal-addr-copy-btn'), function(btn){
    btn.addEventListener('click', function(){
      var self = this, text = self.getAttribute('data-addr') || '';
      function done(){ self.textContent = '✔ コピー済'; self.classList.add('copied'); setTimeout(function(){ self.textContent = '📋 住所コピー'; self.classList.remove('copied'); }, 2000); }
      function fallback(){
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly',''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
        document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
        try { document.execCommand('copy'); done(); } catch(e) {}
        document.body.removeChild(ta);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, fallback); } else { fallback(); }
    });
  });
  document.getElementById('modal-copy-btn').addEventListener('click',function(){var self=this;navigator.clipboard.writeText(ankenText).then(function(){self.textContent="✔";self.classList.add('copied');setTimeout(function(){self.textContent="コピー";self.classList.remove('copied');},2000);});});

  // ★2026-12-29変更★ 📷 撮影：現場カメラ(アプリ)を案件名入りで開く。撮った写真はアプリが案件の「写真」へ送る。
  // アプリが入っていない利用者・PCでは出さない(「純正で撮影」を使う)。
  var camBtnM=document.getElementById('modal-camera-btn');
  var camUkM=(typeof getUserKey==='function')?getUserKey():'';
  var isAppleM=/iPad|iPhone/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
  if(!isAppleM||camUkM==='tozawa')camBtnM.style.display='none';
  camBtnM.addEventListener('click',function(){
    location.href='genbacam://shoot?key='+encodeURIComponent(key)+'&name='+encodeURIComponent(ankenText)+'&uk='+encodeURIComponent(camUkM);
  });
  initStdCameraModal(key, ankenText);

  // ★2026-11-08追加★ 📝 ノート：この案件の添付PDF・写真(Firebase Storage)を仮想GoodNotes(pdf-note.html)で開く。
  document.getElementById('modal-note-btn').addEventListener('click',function(){
    // ★2026-11-17変更★ 現場モードのノート画面で開く
    var url='genba-mode.html?case='+encodeURIComponent(key)+'&name='+encodeURIComponent(ankenText)+'&addr='+encodeURIComponent(getSafeValModal(cols,11).replace(/\s+/g,''))+'&mode=file';
    var w=window.open(url,'genbaMode');
    if(!w){location.href=url;}
  });

  // ★2026-11-10追加★ 🏗 現場モード：ファイル(pdf-note)と写真を1画面に常駐させたページ(genba-mode.html)を開く。
  // 同じ名前のタブを使い回すので、現場では何度押しても1つのタブに集約される。
  document.getElementById('modal-genba-btn').addEventListener('click',function(){
    var url='genba-mode.html?case='+encodeURIComponent(key)+'&name='+encodeURIComponent(ankenText)+'&addr='+encodeURIComponent(getSafeValModal(cols,11).replace(/\s+/g,''));
    var w=window.open(url,'genbaMode');
    if(!w){location.href=url;}
  });

  // ★2026-11-17追加★ 🖼 写真：この案件に結びついた写真(現場カメラで撮影→Firebaseへ送信済み)を見るページ(case-photos.html)を開く。
  document.getElementById('modal-photos-btn').addEventListener('click',function(){
    var url='genba-mode.html?case='+encodeURIComponent(key)+'&name='+encodeURIComponent(ankenText)+'&addr='+encodeURIComponent(getSafeValModal(cols,11).replace(/\s+/g,''))+'&mode=photos';
    var w=window.open(url,'genbaMode');
    if(!w){location.href=url;}
  });

  // ★2026-12-16追加★ 🔗 施工者用URL：この案件の写真だけをログインなしで見られるURLを発行/停止する(閲覧ページ photo-view.html、窓口はCloud Runの photoShareAdmin)
  document.getElementById('modal-share-btn').addEventListener('click',function(){
    var FN='https://us-central1-project-6745138395263517914.cloudfunctions.net/photoShareAdmin';
    var u=(window.firebase&&firebase.auth&&firebase.auth().currentUser)||null;
    if(!u){alert('ログイン情報を確認できません。ログインし直してください');return;}
    function call(action,extra){
      return u.getIdToken().then(function(tk){
        return fetch(FN,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+tk},
          body:JSON.stringify(Object.assign({action:action,caseKey:key,caseName:ankenText},extra||{}))});
      }).then(function(r){return r.json().catch(function(){return {};}).then(function(j){
        if(!r.ok||j.status!=='ok')throw new Error(j.message||('HTTP '+r.status));
        return j;
      });});
    }
    var ov=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;';
    var box=document.createElement('div');
    box.style.cssText='background:#fff;color:#222;border-radius:12px;padding:16px;max-width:460px;width:100%;font-size:14px;line-height:1.6;max-height:90vh;overflow:auto;';
    ov.appendChild(box);document.body.appendChild(ov);
    function close(){if(ov.parentNode)ov.parentNode.removeChild(ov);}
    ov.addEventListener('click',function(ev){if(ev.target===ov)close();});
    function btn(label,bg,fn){var b=document.createElement('button');b.textContent=label;b.style.cssText='font-size:15px;padding:10px 14px;border:none;border-radius:8px;margin:4px 6px 0 0;color:#fff;background:'+bg+';';b.onclick=fn;return b;}
    function say(t){box.textContent='';var d=document.createElement('div');d.textContent=t;box.appendChild(d);}
    function fmt(ms){var d=new Date(ms);return (d.getMonth()+1)+'/'+d.getDate()+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}
    var wantPdf=false;
    function pdfBox(checked,onchg){
      var lb=document.createElement('label');lb.style.cssText='display:block;margin:8px 0;font-size:14px;';
      var cb=document.createElement('input');cb.type='checkbox';cb.checked=checked;cb.style.cssText='width:18px;height:18px;vertical-align:middle;margin-right:6px;';
      cb.onchange=function(){onchg(cb.checked,cb);};
      lb.appendChild(cb);lb.appendChild(document.createTextNode('📄 書き込み入りPDFも見せる(ノートで「📤 書き出し」したPDFが出ます。元のPDFは出ません)'));
      return lb;
    }
    function draw(st){
      box.textContent='';
      var h=document.createElement('div');h.style.cssText='font-weight:bold;font-size:16px;margin-bottom:6px;';h.textContent='🔗 施工者用URL(写真'+(st.active&&st.includePdfs?'とPDF':'だけ')+'が見られます)';box.appendChild(h);
      var nm=document.createElement('div');nm.style.cssText='color:#666;font-size:12px;margin-bottom:8px;word-break:break-all;';nm.textContent=ankenText;box.appendChild(nm);
      if(!st.active){
        var t=document.createElement('div');t.textContent='まだ発行していません。発行すると、この案件の写真だけをログインなしで見られるURLができます。';box.appendChild(t);
        box.appendChild(pdfBox(wantPdf,function(v){wantPdf=v;}));
        box.appendChild(btn('URLを発行する','#00838f',function(){say('発行しています…');call('create',{includePdfs:wantPdf}).then(draw).catch(function(e){say('発行できませんでした: '+e.message);box.appendChild(btn('閉じる','#757575',close));});}));
        box.appendChild(btn('閉じる','#757575',close));
        return;
      }
      var url=new URL('photo-view.html?id='+encodeURIComponent(st.shareId),location.href).href;
      var inp=document.createElement('input');inp.type='text';inp.readOnly=true;inp.value=url;
      inp.style.cssText='width:100%;font-size:13px;padding:8px;border:1px solid #bbb;border-radius:6px;margin-bottom:6px;';
      inp.onfocus=function(){inp.select();};box.appendChild(inp);
      box.appendChild(pdfBox(!!st.includePdfs,function(v,cb){
        cb.disabled=true;
        call('setpdf',{includePdfs:v}).then(draw).catch(function(e){alert('切り替えできませんでした: '+e.message);cb.checked=!v;cb.disabled=false;});
      }));
      var warn=document.createElement('div');warn.style.cssText='font-size:12px;color:#b71c1c;margin-bottom:6px;';
      warn.textContent='このURLを知っている人は誰でも、この案件の写真'+(st.includePdfs?'とPDF':'')+'を見られます。渡す相手に気をつけてください。不要になったら「共有を停止」で見られなくなります。';box.appendChild(warn);
      var info=document.createElement('div');info.style.cssText='font-size:12px;color:#666;margin-bottom:4px;';
      info.textContent='発行: '+(st.createdAt?fmt(st.createdAt):'-')+'　最後に見られた: '+(st.lastViewedAt?fmt(st.lastViewedAt):'まだ見られていません');box.appendChild(info);
      var cp=btn('URLをコピー','#00838f',function(){
        var done=function(){cp.textContent='✔ コピーしました';setTimeout(function(){cp.textContent='URLをコピー';},2000);};
        if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(url).then(done).catch(function(){inp.focus();inp.select();});}
        else{inp.focus();inp.select();}
      });box.appendChild(cp);
      box.appendChild(btn('共有を停止','#c62828',function(){
        if(!confirm('共有を停止すると、このURLでは写真もPDFも見られなくなります。よろしいですか？'))return;
        say('停止しています…');call('revoke').then(draw).catch(function(e){say('停止できませんでした: '+e.message);box.appendChild(btn('閉じる','#757575',close));});
      }));
      box.appendChild(btn('閉じる','#757575',close));
    }
    say('確認しています…');
    call('status').then(draw).catch(function(e){say('確認できませんでした: '+e.message);box.appendChild(btn('閉じる','#757575',close));});
  });

  // ★2026-11-05追加★ 名前のみコピー：先頭の【SK手配】等のプレフィックスを除いた「小野 奈津子 様邸」部分だけをコピー
  document.getElementById('modal-copy-name-btn').addEventListener('click',function(){
    var self=this;
    var nameOnly=ankenText.replace(/^【[^】]*】\s*/,'').trim()||ankenText;
    navigator.clipboard.writeText(nameOnly).then(function(){
      self.textContent="✔";self.classList.add('copied');
      setTimeout(function(){self.textContent="名前のみコピー";self.classList.remove('copied');},2000);
    });
  });

  // ⚑ 注目ボタン（即時）。ONにした時は理由入力欄を展開してフォーカス、OFFにした時は欄を隠す(テキストは保持)。
  document.getElementById('modal-flag-btn').addEventListener('click', function(){
    isFlagged = !isFlagged;
    this.classList.toggle('flagged', isFlagged);
    this.textContent = isFlagged ? '⚑ 注目中' : '⚐ 注目';
    var wrap = document.getElementById('modal-flag-note-wrap');
    if (wrap) wrap.style.display = isFlagged ? 'block' : 'none';
    saveField({flagged: isFlagged});
    if (isFlagged) { var ni = document.getElementById('modal-flag-note'); if (ni) ni.focus(); }
  });

  // 📞 連絡必要ボタン（即時）。注目ボタンと同じく、ON時のみ連絡内容の入力欄を展開(テキストは保持)。
  document.getElementById('modal-contact-btn').addEventListener('click', function(){
    isNeedsContact = !isNeedsContact;
    this.classList.toggle('active', isNeedsContact);
    this.textContent = isNeedsContact ? '📞 連絡必要中' : '📞 連絡必要';
    var wrap = document.getElementById('modal-contact-note-wrap');
    if (wrap) wrap.style.display = isNeedsContact ? 'block' : 'none';
    saveField({needsContact: isNeedsContact});
    if (isNeedsContact) { var ni = document.getElementById('modal-contact-note'); if (ni) ni.focus(); }
  });

  // ★2026-10-10追加★ 注目理由・連絡内容の即時保存（入力停止0.8秒後＋フォーカスを外した時）
  function bindNoteField(id, field) {
    var el = document.getElementById(id);
    if (!el) return;
    var debounce;
    el.addEventListener('input', function(){
      clearTimeout(debounce);
      var elAtInput = this;
      debounce = setTimeout(function(){
        var upd = {}; upd[field] = elAtInput.value; saveField(upd);
      }, 800);
    });
    el.addEventListener('blur', function(){
      clearTimeout(debounce);
      var cur = (globalTasks[key] && globalTasks[key][field]) || '';
      if (this.value !== cur) { var upd = {}; upd[field] = this.value; saveField(upd); }
    });
  }
  bindNoteField('modal-flag-note', 'flaggedNote');
  bindNoteField('modal-contact-note', 'needsContactNote');

  // 🚗 下見実施チェック（即時）
  document.getElementById('modal-visited-yes').addEventListener('click', function(){
    var nowIso = new Date().toISOString();
    isVisited = true;
    saveField({ shitamiVisited: true, shitamiVisitedAt: nowIso });
    var st = document.getElementById('modal-visited-status');
    if (st) st.textContent = '✅ 実施済み（' + nowIso.slice(0,16).replace('T',' ') + '）';
    var undoBtnY = document.getElementById('modal-visited-undo'); if (undoBtnY) undoBtnY.style.display = '';
  });
  // ↩ 誤って「現地下見完了」にした場合の取り消し（フラグ・日時・自動判定の由来を消して「未確認」に戻す）
  document.getElementById('modal-visited-undo').addEventListener('click', function(){
    if (!confirm('「現地下見完了」を取り消して「未確認」に戻します。よろしいですか？')) return;
    isVisited = false;
    saveField({ shitamiVisited: null, shitamiVisitedAt: null, shitamiVisitedSource: null });
    var st = document.getElementById('modal-visited-status');
    if (st) st.textContent = '未確認（完了を取り消しました）';
    this.style.display = 'none';
  });
  function buildStamp() {
    var d = new Date();
    return d.getFullYear() + '/' + ('0'+(d.getMonth()+1)).slice(-2) + '/' + ('0'+d.getDate()).slice(-2)
      + ' ' + ('0'+d.getHours()).slice(-2) + ':' + ('0'+d.getMinutes()).slice(-2);
  }
  function clearScheduleWithMemo(label) {
    var stamp = buildStamp();
    var prevDate = obj.date || '未設定';
    var prevTime = obj.time || '';
    var memoElNow = document.getElementById('modal-memo');
    var currentMemo = memoElNow ? memoElNow.value : (obj.memo || '');
    var noteLine = '【' + label + ' ' + stamp + '】予定日時 ' + prevDate + (prevTime ? ' ' + prevTime : '') + ' → クリア';
    var newMemo = (currentMemo ? currentMemo + '\n\n' : '') + noteLine;
    if (memoElNow) memoElNow.value = newMemo;
    saveField({ date: '', time: '', order: '', timeNote: '', memo: newMemo });
    var dEl = document.getElementById('modal-date'); if (dEl) dEl.value = '';
    var tEl = document.getElementById('modal-time'); if (tEl) tEl.value = '';
    var oEl = document.getElementById('modal-order'); if (oEl) oEl.value = '';
    var tnEl = document.getElementById('modal-timenote'); if (tnEl) tnEl.value = '';
    var st = document.getElementById('modal-visited-status');
    if (st) st.textContent = '未確認（' + stamp + ' ' + label + '）';
    document.querySelector('.modal-date-row').innerHTML='🔨 '+sekouStr+' | 📋 '+shitamiStr+' | 📅 未定';
    checkTimeConflict();
  }
  document.getElementById('modal-visited-revisit').addEventListener('click', function(){
    if (!confirm('現地には行ったが「再訪問が必要」として記録します。\n予定日時をクリアします。よろしいですか？')) return;
    clearScheduleWithMemo('再訪問必要');
  });
  document.getElementById('modal-visited-no').addEventListener('click', function(){
    if (!confirm('この下見を「行けなかった」として記録します。\n予定日時をクリアします。よろしいですか？')) return;
    clearScheduleWithMemo('下見未実施');
  });

  // 📞 連絡区分（こちらから連絡して決定／先方にて日時指定あり）※排他・即時保存・解除可
  var scheduleTypeRow = document.getElementById('schedule-type-row');
  if (scheduleTypeRow) {
    scheduleTypeRow.addEventListener('change', function(e){
      var t = e.target;
      if (t && t.name === 'modal-schedule-type' && t.checked) {
        scheduleType = t.value;
        saveField({scheduleType: scheduleType});
      }
    });
  }
  var scheduleClearBtn = document.getElementById('modal-schedule-clear');
  if (scheduleClearBtn) {
    scheduleClearBtn.addEventListener('click', function(){
      var radios = document.getElementsByName('modal-schedule-type');
      for (var ri=0; ri<radios.length; ri++) { radios[ri].checked = false; }
      scheduleType = '';
      saveField({scheduleType: ''});
    });
  }

  // 🗑 削除ボタン（確認あり。削除するとFirebase側のonTaskChangedが
  // 既存のcleanupDeletedTaskを自動で呼び、カレンダー・管理表からも消える）
  // ローカルのglobalTasks/localStorageからも即座に消して、リロードなしで
  // 一覧（today.htmlなど）にすぐ反映されるようにする。
  document.getElementById('modal-delete-btn').addEventListener('click', function(){
    var caseLabel = getSafeValModal(cols,4).trim() || key;
    if (!confirm('「'+caseLabel+'」を削除します。\nカレンダー・管理表からも自動で削除されます。\n\nこの操作は取り消せません。よろしいですか？')) return;
    firebaseDB.ref('app_tasks/'+key).remove().then(function(){
      if (globalTasks && globalTasks[key]) { delete globalTasks[key]; }
      if (fullData) { fullData.app_tasks = globalTasks; localStorage.setItem(modalAppDataKey(), JSON.stringify(fullData)); }
      document.getElementById('modal-overlay').style.display = 'none';
      if (typeof onSaveCallback === 'function') onSaveCallback();
    }).catch(function(e){
      alert('削除できませんでした：' + e.message);
    });
  });

  // チェックボックス類（即時）
  function bindCheck(id, field) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', function(){ var upd={}; upd[field]=this.checked; saveField(upd); });
  }
  bindCheck('modal-constructionDateConfirmed','constructionDateConfirmed');
  bindCheck('modal-heardFromCarpenter','heardFromCarpenter');
  bindCheck('modal-heardFromAccountant','heardFromAccountant');
  bindCheck('modal-emailSent','emailSent');
  bindCheck('modal-finalReport','finalReport');

  // 日付・時間・順番
  // checkTimeConflict()：現在保存されている日時について、前後72分（1.2時間）以内の予定を
  // 警告ボックスに表示する（ブロックはしない。既に保存済みの状態を後から知らせるだけ）。
  // ★2026-11-12追加★ 選択中の予定日の下見予定を「順→時間」の順に一覧表示する(この案件は黄色でハイライト)。
  // 他案件はglobalTasks、仮予約/確定はkariSlots(あれば)から。この案件は入力欄の現在値(未保存の選択直後も反映)を使う。
  // ★2026-12-28追加★ 仮予約との統合
  var ownKari = null; // このモーダルで読み直した仮予約(どの画面から開いても同じように使える)
  function pageKari() {
    return (typeof kariSlots !== 'undefined') ? kariSlots
         : (typeof kariSlotsCache !== 'undefined') ? kariSlotsCache
         : null;
  }
  function currentKari() { return ownKari || pageKari(); }
  function isReadOnlyModal() {
    var n = document.getElementById('readonly-note');
    return !!(n && n.style.display === 'block');
  }
  function renderKariMerged() {
    var box = document.getElementById('modal-kari-merged');
    if (!box) return;
    var m = obj.kariMerged || {};
    var ids = Object.keys(m);
    if (!ids.length) { box.innerHTML = ''; return; }
    var h = '<div class="modal-section"><h4 style="color:#e65100;">🟠 仮予約からの引き継ぎ</h4>';
    ids.forEach(function (id) {
      var e = m[id] || {};
      h += '<div style="font-size:13px;padding:4px 0;border-bottom:1px solid #eee;">';
      h += escHtmlModal((e.date || '') + ' ' + (e.start || '') + ' ' + (e.case_name || ''));
      if (e.tantou) h += '<br>担当: ' + escHtmlModal(e.tantou);
      if (e.tel) h += '<br>電話: <a href="tel:' + escHtmlModal(e.tel) + '">' + escHtmlModal(e.tel) + '</a>';
      if (e.email) h += '<br>メール: <a href="mailto:' + escHtmlModal(e.email) + '">' + escHtmlModal(e.email) + '</a>';
      if (e.memo) h += '<br>メモ: ' + escHtmlModal(e.memo).replace(/\n/g, '<br>');
      if (/^https?:\/\//i.test(e.attachment_url || '')) h += '<br>添付: <a href="' + escHtmlModal(e.attachment_url) + '" target="_blank">' + escHtmlModal(e.attachment_name || '開く') + '</a>';
      h += '</div>';
    });
    box.innerHTML = h + '</div>';
  }
  function setScheduleInputs(d, t) {
    var dEl = document.getElementById('modal-date');
    var tEl = document.getElementById('modal-time');
    if (dEl) dEl.value = d || '';
    if (tEl) {
      if (t && !Array.prototype.some.call(tEl.options, function (o) { return o.value === t; })) {
        tEl.add(new Option(t, t));
      }
      tEl.value = t || '';
    }
  }
  function kariIdsAt(d, t) {
    var day = (currentKari() || {})[d] || {};
    var tm = timeToMinutesModal(t);
    return Object.keys(day).filter(function (id) {
      var e = day[id];
      return e && e.start && timeToMinutesModal(e.start) === tm;
    });
  }
  // 同じ日時の相手が仮予約だけなら統合画面を出して true。本物の案件がいる時は false(従来どおりブロック)
  function offerMergeForConflict(d, t, revert) {
    if (!d || !t || isReadOnlyModal()) return false;
    if (findConflictsModal(d, t, key, globalTasks, null).exact.length) return false;
    var ids = kariIdsAt(d, t);
    if (!ids.length) return false;
    openMergeDialog(d, ids, [t], revert);
    return true;
  }
  function openMergeDialog(d, ids, timeChoices, onCancel) {
    var day = (currentKari() || {})[d] || {};
    var old = document.getElementById('kari-merge-overlay');
    if (old) old.parentNode.removeChild(old);
    var ov = document.createElement('div');
    ov.id = 'kari-merge-overlay';
    ov.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:12px;';
    var groups = {};
    var warns = [];
    var h = '<div style="background:#fff;color:#222;border-radius:10px;padding:16px;max-width:440px;width:100%;max-height:90vh;overflow:auto;box-sizing:border-box;font-size:14px;text-align:left;">';
    h += '<div style="font-weight:bold;margin-bottom:8px;">仮予約の統合（' + escHtmlModal(d) + '）</div>';
    ids.forEach(function (id) {
      var e = day[id] || {};
      if (e.candidate_group) groups[e.candidate_group] = true;
      if ((e.status || '仮') === '仮') warns.push('この仮予約には、まだ可否を回答していません。');
      else if ((e.status === '許可' || e.status === '断り') && !e.replied) warns.push('この仮予約の回答は、まだ送信していません。');
      if (e.status === '断り') warns.push('この仮予約は「対応不可」になっています。');
      h += '<label style="display:block;border:1px solid #ef6c00;background:#fff3e0;border-radius:6px;padding:8px;margin-bottom:6px;cursor:pointer;">';
      h += '<input type="checkbox" class="km-slot" value="' + escHtmlModal(id) + '"> <b>この案件と同じなので統合する</b><br>';
      h += escHtmlModal((e.start || '--:--') + ' ' + (e.case_name || '(名称なし)') + (e.tantou ? '（' + e.tantou + '）' : '') + (e.area ? '【' + e.area + '】' : ''));
      h += '</label>';
    });
    if (timeChoices.length > 1) {
      h += '<div style="margin:8px 0;">残す時間: ';
      timeChoices.forEach(function (t, i) {
        h += '<label style="margin-right:12px;"><input type="radio" name="km-time" value="' + escHtmlModal(t) + '"' + (i === 0 ? ' checked' : '') + '> ' + escHtmlModal(t || '未定') + (i === 0 ? '（仮予約）' : '（この案件）') + '</label>';
      });
      h += '</div>';
    }
    var others = [];
    var all = currentKari() || {};
    Object.keys(all).forEach(function (od) {
      Object.keys(all[od] || {}).forEach(function (oid) {
        var e = all[od][oid];
        if (e && groups[e.candidate_group] && !(od === d && ids.indexOf(oid) >= 0)) others.push(od + ' ' + (e.start || ''));
      });
    });
    h += '<label style="display:block;margin:8px 0;"><input type="checkbox" id="km-copy" checked> 担当者・電話・メール・メモを案件に引き継ぐ</label>';
    if (others.length) h += '<label style="display:block;margin:8px 0;"><input type="checkbox" id="km-others"> 同じ申し込みの他の候補も閉じる（' + escHtmlModal(others.sort().join('、')) + '）</label>';
    warns.filter(function (w, i) { return warns.indexOf(w) === i; }).forEach(function (w) {
      h += '<div style="color:#c62828;font-size:12px;">⚠ ' + escHtmlModal(w) + '</div>';
    });
    h += '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">';
    h += '<button type="button" id="km-cancel" style="padding:8px 16px;border:1px solid #aaa;border-radius:6px;background:#f5f5f5;cursor:pointer;">やめる</button>';
    h += '<button type="button" id="km-ok" disabled style="padding:8px 16px;border:none;border-radius:6px;background:#1a73e8;color:#fff;font-weight:bold;opacity:.4;">統合する</button>';
    h += '</div></div>';
    ov.innerHTML = h;
    document.body.appendChild(ov);
    var okBtn = ov.querySelector('#km-ok');
    var boxes = Array.prototype.slice.call(ov.querySelectorAll('.km-slot'));
    // 時間の重複から開いた時は、同じ時間の仮予約すべてにチェックが必要(残すと同じ時間に2件になるため)
    boxes.forEach(function (b) {
      b.addEventListener('change', function () {
        var ok = boxes.every(function (x) { return x.checked; });
        okBtn.disabled = !ok;
        okBtn.style.opacity = ok ? '1' : '.4';
        okBtn.style.cursor = ok ? 'pointer' : 'default';
      });
    });
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.querySelector('#km-cancel').addEventListener('click', function () { close(); if (onCancel) onCancel(); });
    okBtn.addEventListener('click', function () {
      var r = ov.querySelector('input[name="km-time"]:checked');
      var othersEl = ov.querySelector('#km-others');
      okBtn.disabled = true;
      doMerge(d, ids, r ? r.value : timeChoices[0], ov.querySelector('#km-copy').checked, !!(othersEl && othersEl.checked))
        .then(close)
        .catch(function (err) {
          close();
          if (onCancel) onCancel();
          alert('統合できませんでした：' + err.message);
        });
    });
  }
  function doMerge(d, ids, time, copy, withOthers) {
    return firebaseDB.ref('kari_yoyaku_slots').once('value').then(function (snap) {
      var all = snap.val() || {};
      var targets = ids.map(function (id) {
        var e = (all[d] || {})[id];
        if (!e) throw new Error('仮予約が見つかりません（すでに消されたかもしれません）');
        return { date: d, id: id, e: e };
      });
      if (time) {
        var clash = findConflictsModal(d, time, key, globalTasks, null).exact;
        Object.keys(all[d] || {}).forEach(function (oid) {
          var e = all[d][oid];
          if (ids.indexOf(oid) < 0 && e && e.start && timeToMinutesModal(e.start) === timeToMinutesModal(time)) clash.push(e.start + ' 仮予約：' + (e.case_name || ''));
        });
        if (clash.length) throw new Error('同じ日時に別の予定があります：' + clash.join('、'));
      }
      if (withOthers) {
        var groups = {};
        targets.forEach(function (x) { if (x.e.candidate_group) groups[x.e.candidate_group] = true; });
        Object.keys(all).forEach(function (od) {
          Object.keys(all[od] || {}).forEach(function (oid) {
            var e = all[od][oid];
            if (e && groups[e.candidate_group] && !(od === d && ids.indexOf(oid) >= 0)) targets.push({ date: od, id: oid, e: e });
          });
        });
      }
      var now = Date.now();
      var user = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth().currentUser : null;
      var u = {}, copied = {};
      targets.forEach(function (x) {
        var rec = {};
        Object.keys(x.e).forEach(function (k) { if (k !== 'kari_gcal_event_id') rec[k] = x.e[k]; });
        rec.closedReason = '統合済み';
        rec.closedAt = now;
        rec.closedBy = user ? user.uid : '';
        rec.mergedTo = key;
        u['kari_yoyaku_closed/' + x.date + '/' + x.id] = rec;
        u['kari_yoyaku_slots/' + x.date + '/' + x.id] = null;
        if (copy && ids.indexOf(x.id) >= 0) {
          var c = { date: x.date, mergedAt: now };
          ['start', 'case_name', 'tantou', 'tel', 'email', 'memo', 'area', 'attachment_url', 'attachment_name'].forEach(function (f) {
            if (x.e[f]) c[f] = x.e[f];
          });
          copied[x.id] = c;
          u['app_tasks/' + key + '/kariMerged/' + x.id] = c;
        }
      });
      u['app_tasks/' + key + '/date'] = d;
      u['app_tasks/' + key + '/time'] = time || '';
      return firebaseDB.ref().update(u).then(function () {
        globalTasks[key].date = d;
        globalTasks[key].time = time || '';
        var m = {};
        Object.keys(globalTasks[key].kariMerged || {}).forEach(function (k) { m[k] = globalTasks[key].kariMerged[k]; });
        Object.keys(copied).forEach(function (k) { m[k] = copied[k]; });
        globalTasks[key].kariMerged = m;
        obj.date = d; obj.time = time || ''; obj.kariMerged = m;
        if (fullData) { fullData.app_tasks = globalTasks; localStorage.setItem(modalAppDataKey(), JSON.stringify(fullData)); }
        [ownKari, pageKari()].forEach(function (store) {
          if (!store) return;
          targets.forEach(function (x) { if (store[x.date]) delete store[x.date][x.id]; });
        });
        setScheduleInputs(d, time);
        var hdr = document.querySelector('.modal-date-row');
        if (hdr) hdr.innerHTML = '🔨 ' + sekouStr + ' | 📋 ' + shitamiStr + ' | 📅 ' + escHtmlModal(d);
        renderKariMerged();
        checkTimeConflict();
        showSavedMsg();
        if (typeof onSaveCallback === 'function') onSaveCallback();
        if (typeof renderPendingBadge === 'function') renderPendingBadge();
      });
    });
  }
  function renderDayList() {
    var box = document.getElementById('modal-day-list');
    if (!box) return;
    box.setAttribute('data-key', key);
    var d = document.getElementById('modal-date').value;
    if (!d) {
      box.innerHTML = '<div style="color:#888;">📅 予定日を入れると、その日の下見予定がここに表示されます</div>';
      return;
    }
    box.setAttribute('data-key', key);
    var selfOrderRaw = parseInt(document.getElementById('modal-order').value, 10);
    var items = [{
      self: true,
      order: (!isNaN(selfOrderRaw) && selfOrderRaw >= 1) ? selfOrderRaw : null,
      time: document.getElementById('modal-time').value || '',
      name: ankenText,
      area: extractAreaModal(getSafeValModal(cols, 11)),
      note: (document.getElementById('modal-timenote') || {}).value || '',
      mark: ''
    }];
    Object.keys(globalTasks || {}).forEach(function (k) {
      if (k === key) return;
      var o = globalTasks[k];
      if (!o || o.date !== d) return;
      var ov = parseInt(o.order, 10);
      items.push({
        self: false,
        order: (!isNaN(ov) && ov >= 1) ? ov : null,
        time: o.time || '',
        name: getSafeValModal(o.csvData, 4).trim() || k,
        area: extractAreaModal(getSafeValModal(o.csvData, 11)),
        note: o.timeNote || '',
        mark: o.shitamiVisited ? '✅' : ''
      });
    });
    var kariData = currentKari();
    if (kariData && kariData[d]) {
      Object.keys(kariData[d]).forEach(function (kid) {
        var e = kariData[d][kid];
        if (!e) return;
        items.push({
          self: false, order: null, time: e.start || '',
          kariId: (e.status === '断り') ? '' : kid,
          name: (e.case_name || '(名称なし)') + (e.tantou ? '（' + e.tantou + '）' : ''),
          area: e.area || '', note: '',
          mark: e.status === '確定' ? '✅確定' : '🟠仮'
        });
      });
    }
    items.sort(function (a, b) {
      var ao = a.order == null ? 1e6 : a.order, bo = b.order == null ? 1e6 : b.order;
      if (ao !== bo) return ao - bo;
      var at = timeToMinutesModal(a.time), bt = timeToMinutesModal(b.time);
      at = at == null ? 1e6 : at; bt = bt == null ? 1e6 : bt;
      if (at !== bt) return at - bt;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
    var h = '<div style="font-weight:bold;color:#2e7d32;margin-bottom:4px;">📋 ' + escHtmlModal(d) + ' の下見予定（' + items.length + '件）</div>';
    items.forEach(function (it) {
      h += '<div style="padding:4px 4px;border-bottom:1px solid #dcedc8;' + (it.self ? 'background:#fff59d;font-weight:bold;border-radius:3px;' : '') + '">';
      h += '<span style="display:inline-block;min-width:34px;color:#1565c0;font-weight:bold;">' + (it.order != null ? '順' + it.order : '－') + '</span>';
      h += '<span style="display:inline-block;min-width:42px;color:#555;">' + (it.time ? escHtmlModal(it.time) : '--:--') + '</span> ';
      h += (it.mark ? escHtmlModal(it.mark) + ' ' : '') + escHtmlModal(it.name) + (it.area ? '<span style="color:#888;font-weight:normal;">【' + escHtmlModal(it.area) + '】</span>' : '');
      if (it.self) h += ' <span style="color:#e65100;">◀この案件</span>';
      if (it.kariId && !isReadOnlyModal()) h += ' <button type="button" class="km-merge-btn" data-id="' + escHtmlModal(it.kariId) + '" style="font-size:11px;padding:2px 8px;border:1px solid #ef6c00;border-radius:4px;background:#fff;color:#e65100;font-weight:bold;cursor:pointer;">統合</button>';
      if (it.note) h += '<div style="color:#8d6e63;font-size:11px;font-weight:normal;">📝 ' + escHtmlModal(it.note) + '</div>';
      h += '</div>';
    });
    if (items.length === 1) h += '<div style="color:#888;margin-top:4px;">この日は他の予定はありません</div>';
    box.innerHTML = h;
    Array.prototype.forEach.call(box.querySelectorAll('.km-merge-btn'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id');
        var e = ((currentKari() || {})[d] || {})[id];
        if (!e) return;
        var mine = document.getElementById('modal-time').value || '';
        var choices = [e.start || mine];
        if (e.start && mine && mine !== e.start) choices.push(mine);
        openMergeDialog(d, [id], choices, null);
      });
    });
  }
  function checkTimeConflict() {
    renderDayList();
    var warnBox = document.getElementById('modal-time-warn');
    if (!warnBox) return;
    var d = document.getElementById('modal-date').value;
    var t = document.getElementById('modal-time').value;
    if (!d || !t) { warnBox.style.display = 'none'; return; }
    var kariData = currentKari();
    var res = findConflictsModal(d, t, key, globalTasks, kariData);
    var msgs = [];
    if (res.exact.length) msgs.push('⚠ 同じ日時（'+d+' '+t+'）に他の予定があります：'+res.exact.join('、'));
    if (res.nearby.length) msgs.push('🕐 前後1.2時間以内に予定があります。移動時間にご注意ください：'+res.nearby.join('、'));
    if (msgs.length) { warnBox.innerHTML = msgs.join('\n'); warnBox.style.display = 'block'; }
    else { warnBox.style.display = 'none'; }
  }
  checkTimeConflict();
  renderKariMerged();
  firebaseDB.ref('kari_yoyaku_slots').once('value').then(function (snap) {
    ownKari = snap.val() || {};
    // 別の案件に開き直した後に届いた分は描かない
    var box = document.getElementById('modal-day-list');
    if (box && box.getAttribute('data-key') === key) checkTimeConflict();
  }).catch(function (e) { console.warn('kari_yoyaku_slots取得失敗', e); });
  document.getElementById('modal-date').addEventListener('change', function(){
    var newDate = this.value;
    var t = document.getElementById('modal-time').value;
    var kariData = currentKari();
    var res = findConflictsModal(newDate, t, key, globalTasks, kariData);
    if (res.exact.length) {
      var dateEl = this;
      if (offerMergeForConflict(newDate, t, function(){ dateEl.value = obj.date || ''; checkTimeConflict(); })) return;
      // 同時刻の予定が既にある場合は変更不可。入力前の日付に戻す。
      alert('⚠ 同じ日時に他の予定があります：\n' + res.exact.join('\n') + '\n\nこの日時には変更できません。別の日時を選んでください。');
      this.value = obj.date || '';
      checkTimeConflict();
      return;
    }
    saveField({date: newDate});
    document.querySelector('.modal-date-row').innerHTML='🔨 '+sekouStr+' | 📋 '+shitamiStr+' | 📅 '+(newDate||"未定");
    checkTimeConflict();
  });
  // ★2026-12-03追加★ 施工日(手動)：変更で即時保存。ヘッダーの🔨表示も更新する。
  (function(){
    var skEl = document.getElementById('modal-sekou-manual');
    if (!skEl) return;
    function applySekou(v){
      v = v || '';
      skEl.value = v;
      saveField({ manualSekouDate: v });
      sekouStr = v || '未定';
      var hdr = document.querySelector('.modal-date-row');
      var dEl = document.getElementById('modal-date');
      if (hdr) hdr.innerHTML = '🔨 '+sekouStr+' | 📋 '+shitamiStr+' | 📅 '+((dEl && dEl.value) || '未定');
    }
    skEl.addEventListener('change', function(){ applySekou(this.value); });
    var sameBtn = document.getElementById('modal-sekou-same');
    if (sameBtn) sameBtn.addEventListener('click', function(){
      var dEl = document.getElementById('modal-date');
      if (!dEl || !dEl.value) { alert('先に予定日を入れてください'); return; }
      applySekou(dEl.value);
    });
    var clrBtn = document.getElementById('modal-sekou-clear');
    if (clrBtn) clrBtn.addEventListener('click', function(){ applySekou(''); });
  })();
  document.getElementById('modal-time').addEventListener('change', function(){
    var newTime = this.value;
    var d = document.getElementById('modal-date').value;
    var kariData = currentKari();
    var res = findConflictsModal(d, newTime, key, globalTasks, kariData);
    if (res.exact.length) {
      var timeEl = this;
      if (offerMergeForConflict(d, newTime, function(){ timeEl.value = obj.time || ''; checkTimeConflict(); })) return;
      // 同時刻の予定が既にある場合は変更不可。入力前の時間に戻す。
      alert('⚠ 同じ日時に他の予定があります：\n' + res.exact.join('\n') + '\n\nこの時間には変更できません。別の時間を選んでください。');
      this.value = obj.time || '';
      checkTimeConflict();
      return;
    }
    saveField({time: newTime});
    checkTimeConflict();
  });
  // 📝 時間メモ（「○○邸終了後すぐ」など時刻で表せない条件）：入力1秒後 or フォーカス外れで即時保存
  (function(){
    var tnEl = document.getElementById('modal-timenote');
    if (!tnEl) return;
    var tnDeb;
    var lastSaved = obj.timeNote || '';
    function flush(){
      clearTimeout(tnDeb);
      var v = tnEl.value.trim();
      if (v === lastSaved) return;
      lastSaved = v;
      saveField({ timeNote: v });
    }
    tnEl.addEventListener('input', function(){ clearTimeout(tnDeb); tnDeb = setTimeout(flush, 1000); });
    tnEl.addEventListener('change', flush);
    tnEl.addEventListener('blur', flush);
  })();
  // 🔢 順：他案件の自動並べ替えは廃止。入力した数値をそのまま保存するだけ。
  document.getElementById('modal-order').addEventListener('change', function(){
    var noRaw = parseInt(this.value, 10);
    var safeVal = (!isNaN(noRaw) && noRaw >= 1) ? noRaw : '';
    this.value = safeVal;
    saveField({order: safeVal});
    renderDayList();
  });
  // 時間メモの入力中も一覧のメモ表示を追従させる(保存は別処理)
  (function(){
    var tnEl2 = document.getElementById('modal-timenote');
    if (tnEl2) tnEl2.addEventListener('input', renderDayList);
  })();

  // メモ（blurで即時）
  var memoDebounce;
  var modalMemoEl = document.getElementById('modal-memo');
  if (modalMemoEl) {
    modalMemoEl.addEventListener('input', function(){
      clearTimeout(memoDebounce);
      var memoElAtInput = this;
      memoDebounce = setTimeout(function(){
        saveField({memo: memoElAtInput.value});
      }, 1000);
    });
  }

  // 🔄 施工日の変更希望（定型文コピー＋工務担当者へのメッセージ起動）
  (function(){
    var kibouEl = document.getElementById('modal-changereq-kibou');
    var bikoEl = document.getElementById('modal-changereq-biko');
    var miteiEl = document.getElementById('modal-changereq-mitei');
    var copyBtn = document.getElementById('modal-changereq-copy');
    var smsLink = document.getElementById('modal-changereq-sms');
    var statusEl = document.getElementById('modal-changereq-status');
    if (!kibouEl || !bikoEl || !copyBtn) return;

    var koumuName = getSafeValModal(cols, 8).replace(/[\s\u3000]+/g, '');
    var koumuPhone = null; // lookupKoumuPhoneModal完了後に設定される

    function buildChangeReqText() {
      var builder = getSafeValModal(cols, 5);
      var teiName = getSafeValModal(cols, 4);
      var addr = getSafeValModal(cols, 11).replace(/[\r\n]+/g, '');
      var genzai = getSafeValModal(cols, 2);
      var kibouLine = miteiEl && miteiEl.checked
        ? '未定（現状の施工日には間に合わないため要相談）'
        : kibouEl.value;
      return 'お疲れ様です\n'
        + '施工日の変更希望\n'
        + 'ビルダー : ' + builder + '\n'
        + '邸名　　 : ' + teiName + '\n'
        + '住所概略 : ' + addr + '\n'
        + '現在日程 : ' + genzai + '\n'
        + '希望日程 : ' + kibouLine + '\n'
        + '備考　　:  ' + bikoEl.value;
    }

    // 希望日程未定チェック：ONなら日付入力を無効化（排他）。即時保存。
    if (miteiEl) {
      miteiEl.addEventListener('change', function(){
        kibouEl.disabled = this.checked;
        saveField({ changeReqMitei: this.checked });
      });
    }

    // 希望日程・備考は入力欄を離れた時点で即時保存
    var changeReqDebounce;
    function bindChangeReqField(el, field) {
      el.addEventListener('input', function(){
        clearTimeout(changeReqDebounce);
        var elAtInput = this;
        changeReqDebounce = setTimeout(function(){
          var upd = {}; upd[field] = elAtInput.value; saveField(upd);
        }, 800);
      });
    }
    bindChangeReqField(kibouEl, 'changeReqKibou');
    bindChangeReqField(bikoEl, 'changeReqBiko');

    // 工務担当者名(cols[8])に完全一致する電話番号をkoumu_contactsから検索（全ユーザー共通データのためscopedDatabase不使用）
    if (koumuName && typeof firebase !== 'undefined' && firebase.database) {
      firebase.database().ref('koumu_contacts').once('value').then(function(snap){
        var val = snap.val() || {};
        Object.keys(val).forEach(function(k){
          var c = val[k];
          if (c && c.name && c.name.replace(/[\s\u3000]+/g, '') === koumuName && c.phone) {
            koumuPhone = c.phone;
          }
        });
      }).catch(function(){ /* 読み込み失敗時は電話番号なし扱いで続行 */ });
    }

    copyBtn.addEventListener('click', function(){
      var text = buildChangeReqText();
      navigator.clipboard.writeText(text).then(function(){
        if (koumuPhone) {
          smsLink.href = 'sms:' + koumuPhone + '?body=' + encodeURIComponent(text);
          smsLink.style.display = 'inline-block';
          statusEl.textContent = '✔ コピーしました（工務担当者：' + koumuName + '）';
        } else {
          smsLink.style.display = 'none';
          statusEl.textContent = koumuName
            ? '✔ コピーしました（工務担当者「' + koumuName + '」の電話番号が未登録：koumu-contacts.htmlで追加してください）'
            : '✔ コピーしました（工務担当者名が案件データに未入力です）';
        }
        clearTimeout(statusEl._t);
        statusEl._t = setTimeout(function(){ statusEl.textContent = ''; }, 5000);

        // 履歴用：コピーした定型文を日時付きでメモ欄末尾に自由記述として残す（自分の身を守るための記録）
        var d = new Date();
        var stamp = d.getFullYear() + '/' + ('0'+(d.getMonth()+1)).slice(-2) + '/' + ('0'+d.getDate()).slice(-2)
          + ' ' + ('0'+d.getHours()).slice(-2) + ':' + ('0'+d.getMinutes()).slice(-2);
        var memoEl = document.getElementById('modal-memo');
        var currentMemo = memoEl ? memoEl.value : (obj.memo || '');
        var newMemo = (currentMemo ? currentMemo + '\n\n' : '') + '【施工日変更依頼 ' + stamp + '】\n' + text;
        if (memoEl) memoEl.value = newMemo;
        saveField({ memo: newMemo });
      }).catch(function(e){
        statusEl.textContent = '❌ コピーに失敗しました：' + e.message;
      });
    });
  })();

  // 📞 状況連絡（定型文コピー＋工務担当者へのメッセージ起動）：施工日変更とは独立した一般連絡用
  (function(){
    var textEl = document.getElementById('modal-statusreport-text');
    var copyBtn = document.getElementById('modal-statusreport-copy');
    var smsLink = document.getElementById('modal-statusreport-sms');
    var statusEl = document.getElementById('modal-statusreport-status');
    if (!textEl || !copyBtn) return;

    var koumuName = getSafeValModal(cols, 8).replace(/[\s\u3000]+/g, '');
    var koumuPhone = null;

    function buildStatusReportText() {
      var builder = getSafeValModal(cols, 5);
      var teiName = getSafeValModal(cols, 4);
      var addr = getSafeValModal(cols, 11).replace(/[\r\n]+/g, '');
      var genzai = getSafeValModal(cols, 2);
      return 'お疲れ様です\n'
        + '状況連絡\n'
        + 'ビルダー : ' + builder + '\n'
        + '邸名　　 : ' + teiName + '\n'
        + '住所概略 : ' + addr + '\n'
        + '現在日程 : ' + genzai + '\n'
        + '状況　　 : ' + textEl.value;
    }

    var statusReportDebounce;
    textEl.addEventListener('input', function(){
      clearTimeout(statusReportDebounce);
      var elAtInput = this;
      statusReportDebounce = setTimeout(function(){
        saveField({ statusReportText: elAtInput.value });
      }, 800);
    });

    if (koumuName && typeof firebase !== 'undefined' && firebase.database) {
      firebase.database().ref('koumu_contacts').once('value').then(function(snap){
        var val = snap.val() || {};
        Object.keys(val).forEach(function(k){
          var c = val[k];
          if (c && c.name && c.name.replace(/[\s\u3000]+/g, '') === koumuName && c.phone) {
            koumuPhone = c.phone;
          }
        });
      }).catch(function(){ /* 読み込み失敗時は電話番号なし扱いで続行 */ });
    }

    copyBtn.addEventListener('click', function(){
      var text = buildStatusReportText();
      navigator.clipboard.writeText(text).then(function(){
        if (koumuPhone) {
          smsLink.href = 'sms:' + koumuPhone + '?body=' + encodeURIComponent(text);
          smsLink.style.display = 'inline-block';
          statusEl.textContent = '✔ コピーしました（工務担当者：' + koumuName + '）';
        } else {
          smsLink.style.display = 'none';
          statusEl.textContent = koumuName
            ? '✔ コピーしました（工務担当者「' + koumuName + '」の電話番号が未登録：koumu-contacts.htmlで追加してください）'
            : '✔ コピーしました（工務担当者名が案件データに未入力です）';
        }
        clearTimeout(statusEl._t);
        statusEl._t = setTimeout(function(){ statusEl.textContent = ''; }, 5000);

        // 履歴用：状況連絡もメモ欄末尾に日時付きで残す
        var d = new Date();
        var stamp = d.getFullYear() + '/' + ('0'+(d.getMonth()+1)).slice(-2) + '/' + ('0'+d.getDate()).slice(-2)
          + ' ' + ('0'+d.getHours()).slice(-2) + ':' + ('0'+d.getMinutes()).slice(-2);
        var memoEl = document.getElementById('modal-memo');
        var currentMemo = memoEl ? memoEl.value : (obj.memo || '');
        var newMemo = (currentMemo ? currentMemo + '\n\n' : '') + '【状況連絡 ' + stamp + '】\n' + text;
        if (memoEl) memoEl.value = newMemo;
        saveField({ memo: newMemo });
      }).catch(function(e){
        statusEl.textContent = '❌ コピーに失敗しました：' + e.message;
      });
    });
  })();

  // ★2026-10-11変更★ 報告書/施工図からの自動入力は作図ページ(bath-diagram.html)側に移した。


  // 📎 添付ファイル 初期化（Firebase Storage SDKを必要時のみ動的読込）
  window._modalCaseTitle = ankenText;
  initCaseAttachments(key);

  // 📐 作図ページ(bath-diagram.html)へ飛ぶ。案件はkeyで渡す。
  // ★2026-10-11変更★ 作図に使う情報の入力(現地情報・報告書/施工図の取込)と図面表示は、すべてbath-diagram.html側に移した。
  // モーダルには入力欄を置かず、このボタンで飛ぶだけにする。今は浴室用ページへ飛ぶ。キッチンも作図対応になった時は、
  // 工事区分(CSV 3列目)で飛び先を分けるか、作図ページ側で切り替える。
  (function(){
    var btn = document.getElementById('sakuzu-open-btn');
    if (!btn) return;
    btn.addEventListener('click', function(){
      // 工事区分(CSV 4列目)がSKのみならキッチン用、それ以外は浴室用ページへ
      var kubun = getSafeValModal(cols, 3);
      var page = (kubun.indexOf('SK') >= 0 && kubun.indexOf('SB') < 0) ? 'kitchen-diagram.html' : 'bath-diagram.html';
      var url = page + '?key=' + encodeURIComponent(key);
      var w = window.open(url, '_blank');
      if (!w) location.href = url; // ポップアップ不可の端末は同じタブで開く
    });
  })();

  // ★2026-11-27追加★ 📦 BOXリンクの表示と「今すぐ取得」
  (function(){
    var secEl = document.getElementById('box-section');
    if (!secEl) return;
    var linksEl = document.getElementById('box-links');
    var fetchBtn = document.getElementById('box-fetch-btn');
    var stEl = document.getElementById('box-status');
    var boxLinks = null, bridgeReady = !!window.__sfBridgeReady;
    // ★2026-11-27追加★ 拡張機能のない端末(iPadなど)でも押せる。その場合は Firebase に依頼を書き、MacのChromeが取得する
    function refreshBtn() {
      fetchBtn.style.display = boxLinks ? 'inline-block' : 'none';
      fetchBtn.textContent = bridgeReady ? '⬇ 今すぐ取得' : '☁ Macに取得を依頼';
    }
    // 拡張機能からの合図・取得状況を受け取る(モーダルを開くたびに付け替える)
    if (window.__boxMsgHandler) window.removeEventListener('message', window.__boxMsgHandler);
    window.__boxMsgHandler = function (ev) {
      if (ev.source !== window || ev.origin !== location.origin || !ev.data) return;
      if (ev.data.type === 'SF_BRIDGE_READY') { window.__sfBridgeReady = true; bridgeReady = true; refreshBtn(); }
      if (ev.data.type === 'SF_BOX_STATUS' && ev.data.key === key) { stEl.textContent = ev.data.text || ''; }
    };
    window.addEventListener('message', window.__boxMsgHandler);
    window.postMessage({ type: 'SF_BRIDGE_PING' }, location.origin);
    firebaseDB.ref('app_meta/boxLinks/' + key).once('value').then(function (snap) {
      var v = snap.val();
      if (!v || typeof v !== 'object') return;
      var names = Object.keys(v).filter(function (n) { return /^https:\/\/[a-z0-9.-]*box\.com\//.test(String(v[n])); });
      if (!names.length) return;
      boxLinks = {};
      linksEl.innerHTML = '';
      names.forEach(function (n) {
        boxLinks[n] = String(v[n]);
        var a = document.createElement('a');
        a.href = boxLinks[n]; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = '📂 ' + n;
        a.style.cssText = 'display:inline-block;margin:2px 12px 2px 0;color:#0277bd;font-weight:bold;';
        linksEl.appendChild(a);
      });
      secEl.style.display = 'block';
      refreshBtn();
    }).catch(function () {});
    fetchBtn.addEventListener('click', function () {
      if (!boxLinks) return;
      stEl.textContent = '依頼中...';
      if (bridgeReady) {
        window.postMessage({ type: 'SF_BOX_FETCH', key: key, title: ankenText, links: boxLinks }, location.origin);
      } else {
        // 拡張機能なし(iPadなど): Macが1分おきに見に行く
        firebaseDB.ref('app_meta/boxRequests/' + key).set({ state: 'pending', ts: Date.now(), title: ankenText || '', text: '☁ Macへ依頼しました(最大1〜2分で受付)' })
          .catch(function () { stEl.textContent = '⚠ 依頼を送れませんでした'; });
      }
    });
    // Macからの進み具合(Firebase経由)。30分以内の依頼だけ表示する
    if (window.__boxReqRef) { try { window.__boxReqRef.off(); } catch (e) {} }
    window.__boxReqRef = firebaseDB.ref('app_meta/boxRequests/' + key);
    window.__boxReqRef.on('value', function (snap) {
      var v = snap.val();
      if (!v || !v.ts || Date.now() - v.ts > 30 * 60 * 1000) return;
      var t = v.text || '';
      if (v.state === 'ok' && !/取り込み待ち|完了/.test(t)) t += '';
      if (t) stEl.textContent = t;
    });
  })();

  document.getElementById('modal-close').addEventListener('click',function(){document.getElementById('modal-overlay').style.display='none';});
  document.getElementById('modal-overlay').addEventListener('click',function(e){if(e.target===this)this.style.display='none';});
}

function toggleMemoEdit() {
  var area = document.getElementById('memo-edit-area');
  var preview = document.getElementById('memo-preview');
  var btn = event.target;
  if (area.style.display === 'none') {
    area.style.display = 'block';
    if (preview) preview.style.display = 'none';
    btn.textContent = '▲ 閉じる';
  } else {
    area.style.display = 'none';
    if (preview) preview.style.display = 'block';
    btn.textContent = '✏️ 編集する';
  }
}

// ============ 📷 純正で撮影（撮った写真を案件の「写真」へ） ============
// 保存場所と索引の形は、現場カメラアプリ・Macの取り込みと同じ(share_photos と genba_photo_index)。
function shrinkImageModal(file, edge) {
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var r = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * r);
      c.height = Math.round(img.naturalHeight * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(function (b) { b ? resolve(b) : reject(new Error('画像を作れません')); }, 'image/jpeg', 0.8);
    };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('写真を読めません')); };
    img.src = url;
  });
}

function initStdCameraModal(caseKey, ankenText) {
  var btn = document.getElementById('modal-stdcam-btn');
  var input = document.getElementById('modal-stdcam-input');
  var st = document.getElementById('modal-stdcam-status');
  if (!btn || !input) return;
  btn.addEventListener('click', function () {
    ensureStorageSDKModal(function () {});
    input.value = '';
    input.click();
  });
  input.addEventListener('change', function () {
    var file = input.files && input.files[0];
    if (!file) return;
    st.style.color = '#1b5e20';
    st.textContent = '送信中…';
    var uk = (typeof getUserKey === 'function') ? getUserKey() : '';
    var d = new Date();
    function p(n, w) { return String(n).padStart(w || 2, '0'); }
    var day = '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
    var name = day + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '_' + p(d.getMilliseconds(), 3) + '.jpg';
    var rel = 'share_photos/' + caseKey + '/';
    var site = ankenText.replace(/^[【\[][^】\]]*[】\]]/, '').trim() || ankenText;
    ensureStorageSDKModal(function () {
      var root = firebase.storage().ref('users/' + uk + '/' + rel);
      Promise.all([shrinkImageModal(file, 2000), shrinkImageModal(file, 480)]).then(function (b) {
        var meta = { contentType: 'image/jpeg' };
        return Promise.all([root.child(name).put(b[0], meta), root.child('thumb_' + name).put(b[1], meta)]);
      }).then(function () {
        return firebase.database().ref('users/' + uk + '/genba_photo_index/' + day + '/std_' + d.getTime()).set({
          key: caseKey, site: site, name: name, ts: d.getTime(),
          path: rel + name, thumbPath: rel + 'thumb_' + name, memo: '', src: 'std'
        });
      }).then(function () {
        st.textContent = '✔ 案件の写真に入りました';
      }).catch(function (err) {
        st.style.color = '#c62828';
        st.textContent = '送れませんでした。もう一度撮ってください(' + err.message + ')';
      });
    });
  });
}

// ============ 📎 添付ファイル（Firebase Storage: users/{userKey}/case_files/{key}/） ============
function ensureStorageSDKModal(cb) {
  if (typeof firebase !== 'undefined' && firebase.storage) { cb(); return; }
  var existing = document.querySelector('script[data-fbstorage]');
  if (existing) { existing.addEventListener('load', cb); return; }
  var s = document.createElement('script');
  s.src = 'https://www.gstatic.com/firebasejs/8.10.1/firebase-storage.js';
  s.setAttribute('data-fbstorage', '1');
  s.onload = cb;
  document.head.appendChild(s);
}

// ★2026-10-11変更★ 浴室図面の遅延読込ローダー(ensureBathDiagramLibModal)は廃止。
// 図面の描画はbath-diagram.html(bath-diagram.jsを直接読み込む)側で行う。

// ★2026-10-11変更★ 報告書パーサーの遅延ローダー(ensureReportParserLibModal)は廃止。
// 報告書・施工図の自動入力は作図ページ(bath-diagram.html)側に移した。

var IMAGE_EXT_RE_MODAL = /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i;

// ライトボックス（画像を大きく表示し、左右矢印/スワイプで送る）
function ensureLightboxModal() {
  var el = document.getElementById('attach-lightbox');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'attach-lightbox';
  el.style.cssText = 'display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.9);z-index:9999;align-items:center;justify-content:center;flex-direction:column;';
  el.innerHTML =
    '<div style="position:absolute;top:12px;right:16px;color:#fff;font-size:28px;cursor:pointer;z-index:2;" id="lightbox-close">&times;</div>' +
    '<div style="position:absolute;top:12px;left:16px;color:#fff;font-size:13px;" id="lightbox-counter"></div>' +
    '<img id="lightbox-img" style="max-width:92%;max-height:80%;object-fit:contain;" />' +
    '<div style="margin-top:14px;color:#eee;font-size:12px;max-width:90%;word-break:break-all;text-align:center;" id="lightbox-name"></div>' +
    '<div style="position:absolute;left:8px;top:50%;transform:translateY(-50%);color:#fff;font-size:36px;cursor:pointer;padding:8px 14px;user-select:none;" id="lightbox-prev">&#8249;</div>' +
    '<div style="position:absolute;right:8px;top:50%;transform:translateY(-50%);color:#fff;font-size:36px;cursor:pointer;padding:8px 14px;user-select:none;" id="lightbox-next">&#8250;</div>';
  document.body.appendChild(el);

  var imgEl = el.querySelector('#lightbox-img');
  var nameEl = el.querySelector('#lightbox-name');
  var counterEl = el.querySelector('#lightbox-counter');
  var items = [], idx = 0;

  function show(i) {
    if (!items.length) return;
    idx = (i + items.length) % items.length;
    imgEl.src = items[idx].url;
    nameEl.textContent = items[idx].name;
    counterEl.textContent = (idx + 1) + ' / ' + items.length;
  }
  el.open = function (list, startIndex) {
    items = list; show(startIndex || 0);
    el.style.display = 'flex';
  };
  el.querySelector('#lightbox-close').addEventListener('click', function () { el.style.display = 'none'; });
  el.addEventListener('click', function (e) { if (e.target === el) el.style.display = 'none'; });
  el.querySelector('#lightbox-prev').addEventListener('click', function (e) { e.stopPropagation(); show(idx - 1); });
  el.querySelector('#lightbox-next').addEventListener('click', function (e) { e.stopPropagation(); show(idx + 1); });

  // スワイプ対応
  var touchStartX = null;
  el.addEventListener('touchstart', function (e) { touchStartX = e.touches[0].clientX; });
  el.addEventListener('touchend', function (e) {
    if (touchStartX == null) return;
    var dx = e.changedTouches[0].clientX - touchStartX;
    if (dx > 40) show(idx - 1); else if (dx < -40) show(idx + 1);
    touchStartX = null;
  });
  return el;
}

function initCaseAttachments(caseKey) {
  var listBox = document.getElementById('attach-list');
  var input = document.getElementById('attach-file-input');
  var statusBox = document.getElementById('attach-upload-status');
  if (!listBox || !input) return;

  ensureStorageSDKModal(function () {
    var userKey = (typeof getUserKey === 'function') ? getUserKey() : '';
    var folderPath = 'users/' + userKey + '/case_files/' + caseKey + '/';
    var storageRef = firebase.storage().ref(folderPath);

    function refreshList() {
      listBox.textContent = '読込中...';
      storageRef.listAll().then(function (res) {
        if (res.items.length === 0) { listBox.textContent = '添付ファイルはありません'; return; }
        listBox.innerHTML = '';

        var gridBox = document.createElement('div');
        gridBox.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px;margin-bottom:8px;';
        var fileListBox = document.createElement('div');

        var urlPromises = res.items.map(function (itemRef) {
          return itemRef.getDownloadURL().then(function (url) { return { ref: itemRef, name: itemRef.name, url: url }; });
        });

        Promise.all(urlPromises).then(function (entries) {
          var imageEntries = entries.filter(function (e) { return IMAGE_EXT_RE_MODAL.test(e.name); });
          var otherEntries = entries.filter(function (e) { return !IMAGE_EXT_RE_MODAL.test(e.name); });
          var lightboxItems = imageEntries.map(function (e) { return { url: e.url, name: e.name }; });
          var lightbox = ensureLightboxModal();

          imageEntries.forEach(function (e, i) {
            var cell = document.createElement('div');
            cell.style.cssText = 'position:relative;';
            var thumb = document.createElement('img');
            thumb.src = e.url;
            thumb.style.cssText = 'width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:4px;cursor:pointer;border:1px solid #ddd;';
            thumb.addEventListener('click', function () { lightbox.open(lightboxItems, i); });
            var delBtn = document.createElement('button');
            delBtn.textContent = '×';
            delBtn.style.cssText = 'position:absolute;top:-6px;right:-6px;width:20px;height:20px;line-height:18px;text-align:center;padding:0;font-size:13px;color:#c62828;background:#fff;border:1px solid #c62828;border-radius:50%;cursor:pointer;';
            delBtn.addEventListener('click', function (ev) {
              ev.stopPropagation();
              if (!confirm('「' + e.name + '」を削除しますか？')) return;
              e.ref.delete().then(refreshList).catch(function (err) { alert('削除できませんでした：' + err.message); });
            });
            cell.appendChild(thumb);
            cell.appendChild(delBtn);
            gridBox.appendChild(cell);
          });

          otherEntries.forEach(function (e) {
            var row = document.createElement('div');
            row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:4px 0;border-bottom:1px solid #eee;';
            var link = document.createElement('a');
            link.href = e.url; link.target = '_blank';
            link.style.cssText = 'color:#0056b3;font-size:12px;word-break:break-all;';
            link.textContent = '📄 ' + e.name;
            var delBtn = document.createElement('button');
            delBtn.textContent = '削除';
            delBtn.style.cssText = 'margin-left:8px;font-size:11px;color:#c62828;background:#fff;border:1px solid #c62828;border-radius:3px;padding:2px 8px;cursor:pointer;flex-shrink:0;';
            delBtn.addEventListener('click', function () {
              if (!confirm('「' + e.name + '」を削除しますか？')) return;
              e.ref.delete().then(refreshList).catch(function (err) { alert('削除できませんでした：' + err.message); });
            });
            row.appendChild(link);
            if (/\.pdf$/i.test(e.name)) { // ★2026-11-08追加★ PDFはノート(pdf-note.html)で直接開ける
              var noteLink = document.createElement('a');
              noteLink.href = 'pdf-note.html?case=' + encodeURIComponent(caseKey) + '&name=' + encodeURIComponent(window._modalCaseTitle || '') + '&file=' + encodeURIComponent(e.name);
              noteLink.target = '_blank';
              noteLink.textContent = '📝 ノート';
              noteLink.style.cssText = 'margin-left:8px;font-size:11px;color:#311b92;background:#ede7f6;border:1px solid #5e35b1;border-radius:3px;padding:2px 8px;text-decoration:none;flex-shrink:0;';
              row.appendChild(noteLink);
            }
            row.appendChild(delBtn);
            fileListBox.appendChild(row);
          });

          if (imageEntries.length) listBox.appendChild(gridBox);
          if (otherEntries.length) listBox.appendChild(fileListBox);
        });
      }).catch(function (e) {
        listBox.textContent = '読込エラー：' + e.message;
      });
    }
    refreshList();

    input.addEventListener('change', function () {
      var files = input.files;
      if (!files || files.length === 0) return;
      statusBox.textContent = '⏳ アップロード中... (0/' + files.length + ')';
      var done = 0, failed = 0;
      Array.prototype.forEach.call(files, function (file) {
        var fileRef = storageRef.child(Date.now() + '_' + file.name);
        fileRef.put(file).then(function () {
          done++;
          statusBox.textContent = '⏳ アップロード中... (' + done + '/' + files.length + ')';
          if (done + failed === files.length) {
            statusBox.textContent = failed ? '⚠ 一部失敗しました（' + failed + '件）' : '✅ アップロード完了';
            input.value = '';
            refreshList();
            setTimeout(function () { statusBox.textContent = ''; }, 2000);
          }
        }).catch(function (e) {
          failed++;
          if (done + failed === files.length) {
            statusBox.textContent = '❌ アップロード失敗：' + e.message;
          }
        });
      });
    });
  });
}

function escHtmlModal(s) {
  if (!s) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}


// ============ ☁ iPadなどからの「今すぐ取得」依頼を、Macで受けて拡張機能に渡す（2026-11-27追加） ============
// 拡張機能(SF Report Probe)が入っているMacのChromeでこのファイルを読み込んだページが開いていると、
// Firebase の app_meta/boxRequests/{案件ID} に書かれた依頼(state:'pending')を見つけて取得を始め、進み具合を同じ場所へ書き戻す。
// (Firebaseの認証が済んだページの中で動くので、拡張機能側にログイン情報を持たせずに済む)
(function () {
  if (window.__boxRelayLoaded) return;
  window.__boxRelayLoaded = true;
  var relayKeys = {};
  var started = false;
  // firebaseDB はopenCaseModalの引数でありグローバルではない。ページのグローバル変数 database(today.html等)か、モーダルを開いたときに控えた window.__boxDb を使う
  function db() {
    try {
      if (window.__boxDb && window.__boxDb.ref) return window.__boxDb;
      if (typeof database !== 'undefined' && database && database.ref) return database;
    } catch (e) {}
    return null;
  }
  function patch(key, obj) { var d = db(); if (d) d.ref('app_meta/boxRequests/' + key).update(obj).catch(function () {}); }
  window.addEventListener('message', function (ev) {
    if (ev.source !== window || ev.origin !== location.origin || !ev.data) return;
    if (ev.data.type === 'SF_BRIDGE_READY') start();
    if (ev.data.type === 'SF_BOX_STATUS' && relayKeys[ev.data.key]) {
      patch(ev.data.key, { state: ev.data.state || 'run', text: ev.data.text || '', ts2: Date.now() });
      if (ev.data.state === 'ok' || ev.data.state === 'ng') delete relayKeys[ev.data.key];
    }
  });
  function handle(snapAll) {
    var all = snapAll.val();
    if (!all || typeof all !== 'object') return;
    Object.keys(all).forEach(function (key) {
      var rq = all[key];
      if (!rq || rq.state !== 'pending' || relayKeys[key]) return;
      if (Date.now() - (rq.ts || 0) > 6 * 3600 * 1000) { patch(key, { state: 'ng', text: '⚠ 依頼が古いため無効(もう一度押してください)' }); return; }
      relayKeys[key] = true;
      db().ref('app_meta/boxLinks/' + key).once('value').then(function (s) {
        var v = s.val() || {}, links = {};
        Object.keys(v).forEach(function (n) { if (/^https:\/\/[a-z0-9.-]*box\.com\//.test(String(v[n]))) links[n] = String(v[n]); });
        if (!Object.keys(links).length) { delete relayKeys[key]; patch(key, { state: 'ng', text: '⚠ BOXリンクがありません' }); return; }
        patch(key, { state: 'run', text: '⏳ Macが受け付けました' });
        window.postMessage({ type: 'SF_BOX_FETCH', key: key, title: rq.title || key, links: links }, location.origin);
      }).catch(function () { delete relayKeys[key]; });
    });
  }
  function start() {
    if (started) return;
    var n = 0;
    (function wait() {
      if (db()) {
        started = true;
        db().ref('app_meta/boxRequests').on('value', handle, function () {});
        return;
      }
      if (++n < 60) setTimeout(wait, 1000);
    })();
  }
  window.postMessage({ type: 'SF_BRIDGE_PING' }, location.origin);
  setTimeout(function () { window.postMessage({ type: 'SF_BRIDGE_PING' }, location.origin); }, 3000);
})();
