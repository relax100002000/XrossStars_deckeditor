# XrossStars_deckeditor

Xross Stars（クロススターズ／クロスタ）的組牌器，以 WIXOSS_deckeditor 系列為基礎改寫。**非官方**愛好者工具，非營利。

## 使用方式
直接用瀏覽器開啟 `index.html`（卡圖從官網讀取，需要連網；讀不到時改用文字卡）。

- 搜尋結果點一下 → 依卡片種類自動放入リーダー／デッキ／タクティクス／PPチケット；牌組中點一下 → 移除；右鍵 → 再加一張
- 「＋ 專用卡各 4 張」：把目前リーダー的專用アタック・メモリア各補到 4 張
- 「只顯示目前リーダー可放入的卡」：依リーダー的顏色與ビルドルール篩選
- 換掉リーダー後變得不能放的卡會加紅框，並列出原因（不會自動刪除）
- 滑鼠移到卡片上顯示大圖與效果；按住 ALT 可鎖定預覽。リーダー的預覽有覚醒面，點一下和大圖對調
- 點預覽大圖（或 ALT＋點牌組的卡）→ 選擇該卡的其他版本（LRP／LRPP／SRP／プロモ等）
- 關鍵字：空白 = AND，`-字` = 排除，`"片語"` 用引號；假名讀音和繪師也搜得到
- Deck Code：匯出／匯入、下載 CSV、存到 Deck List (localStorage)；也能貼上「`4 カード名`」「`4 BP01-022/100 C`」的文字牌表。和官網デッキビルダー的デッキコード不相通（官網 API 不允許其他網站讀取）
- Comment：每張卡可寫備註，可匯出／匯入 JSON

## 卡片搜尋頁（search/index.html）
手機友善，可安裝成 App；牌組與註解和 `index.html` 共用（localStorage）。

- 搜尋語法：`c:`顏色 `t:`種類 `k:`構築分類 `l:`リーダー（本人＋專用卡） `team:`所屬 `s:`商品代碼 `a:`繪師 `is:`標記（ace／exclusive／neutral／echo／ban）；`cost` `hp` 可用 `= > >= < <= !=`。例：`c:紅 t:アタック cost<=1`、`l:Ras`、`is:ace 回復`
- 底部牌組列：展開時點卡＝加入，長按＝看詳細；長按牌組裡的卡＝換卡圖
- 更新檔案後要把 `search/sw.js` 的 `CACHE` 版本往上加

## 構築規則
依[クイックマニュアル](https://assets.xross-stars.com/rules/quick-manual/document.pdf)、公式デッキビルダー的檢查項目、[Limited・BANカード](https://xross-stars.com/rules/limited-ban)（2026/7/13 更新）與 [BANペア公告](https://xross-stars.com/news/limitedban20261230)（2026/12/30 施行）。

- リーダー 4 張，同名 1 張（「Ras」和「Ras (IGV)」是不同名）
- デッキ 50 張（アタック・メモリア）：同名 4 張、ACE 合計 8 張、顏色要和任一リーダー相同、要符合卡片的ビルドルール
- タクティクス 5 張，同名 1 張；PPチケット另外 1 張，不算在 5 張內
- PPカード可以查詢，但不列入牌組
- BAN：エナジーチャージャー；Limited：目前沒有
- BANペア（兩張不能同時放入）：アブソリュートドミニオン × 魔王再臨。官網 API 沒有這項資料，公告時手動改 `js/common.js` 的 `BAN_PAIR`

## 檔案
- `js/card_info.js`：卡片資料（由 `tools/export_card_info_console.js` 產生，勿手改）
- `js/common.js`：兩頁共用的構築規則、卡圖、Deck Code 解析
- `js/function.js`：`index.html` 專用；`search/app.js`：搜尋頁專用

## 資料
[公式カードリスト](https://xross-stars.com/card)（2026-12-24 取得，12-30 確認張數沒有變動）：BP01～BP05、ST01～ST04、AN01、LO、PR，共 441 種／824 個版本。

- 更新：在官方カードリスト頁的 Console 執行 `tools/export_card_info_console.js`，用下載的檔案覆蓋 `js/card_info.js`（Limited・BAN 也會一起更新）
- リーダー的所屬（CR／Neo-Porte／REJECT／VSPO!）不在卡片欄位裡，是用官網的 tag 篩選反查的（`tag` 要搭配 `type=leader` 才有作用）

## 卡圖
卡圖外連官網，本 repo 不含卡圖。把 `js/common.js` 的 `SHOW_CARD_IMG` 改成 `false` 會全部改用文字卡。

© Game & Co.

## Release note
20261231 v1.08
1. search/：牌組面板新增「刪除」按鈕，可刪除已儲存的牌組（與 deckeditor 主頁共用）

20261230 v1.07
1. search/：卡圖依捲動位置優先讀取（進入畫面才讀，快速捲過還沒讀完的卡圖會取消，讓頻寬留給目前看得到的卡）

20261230 v1.06
1. 新增 BANペア（2026/12/30 施行）：《アブソリュートドミニオン》和《魔王再臨》不能同時放入牌組；加卡時擋下，讀入的舊牌組會提示並加框，卡片資料顯示 BANペア 對象（index.html 與 search/ 都適用）

20261228 v1.05
1. search/：黑暗模式下卡片資料表內的按鈕（如「列出專用卡」「關聯卡」）看不到字，改為淺色底深色字

20261228 v1.04
1. search/：卡片詳細不再顯示畫師（Illust.）

20261228 v1.03
1. 主組牌器的卡片庫與牌組加上禁限卡外框（禁止＝紅色實線、制限＝橘色虛線）；search/ 外框樣式統一；牌組中不符合構築規則改為紫色虛線框；search/ 的 BAN 標籤改為紅框

20261224 v1.02
1. search/：卡圖讀取失敗時自動重試（隔 1.5／4／8 秒，仍失敗則捲回畫面時再試），修正手機快速滑動時部分卡圖讀不出來

20261224 v1.01
1. 新增リーダー所屬的顯示與篩選（選所屬時連同專用卡一起列出）

20261224 v1.00
1. First release.
