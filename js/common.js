/*
	index.html 與 search/index.html 共用：常數、卡片索引、卡圖、構築規則、Deck Code 解析
	(先載入 card_info.js 再載入本檔)
*/

// 卡圖直接連官網。改成 false 時全部改用文字卡 (不讀取官網圖片)
const SHOW_CARD_IMG = true;
// 官網的縮圖服務 (原圖 716×996、約 1MB，列表用縮圖)
const THUMB_BASE = "https://xross-stars.com/_next/image?q=75&w=";
const THUMB_W = { s: 256, m: 384, l: 640 };

const LEADER_MAX = 4;
const MAIN_MAX = 50;
const TACTICS_MAX = 5;
const TICKET_MAX = 1;
const ACE_MAX = 8;
const SAME_NAME_MAX = 4;
// BANペア：兩張不能同時放進牌組 (2026/12/30 起；官網 API 沒有這項資料，公告時手動更新)
// https://xross-stars.com/news/limitedban20261230
const BAN_PAIR = [
	["BP05-024", "BP05-059"]	// アブソリュートドミニオン × 魔王再臨
];

// 牌組各區：[代號, 名稱, 張數]
const ZONE_LIST = ["leader", "main", "tactics", "ticket"];
const ZONE_LABEL = { leader: "リーダー", main: "デッキ", tactics: "タクティクス", ticket: "PPチケット" };
const ZONE_MAX = { leader: LEADER_MAX, main: MAIN_MAX, tactics: TACTICS_MAX, ticket: TICKET_MAX };
const TYPE_ZONE = { "リーダー": "leader", "アタック": "main", "メモリア": "main", "タクティクス": "tactics", "PPチケット": "ticket" };

const COLOR_LIST = ["赤", "青", "黄", "緑", "無"];
const COLOR_HEX = { "赤": "#d63a3a", "青": "#2c72d2", "黄": "#e2b100", "緑": "#2e9b57", "無": "#7d8590" };
const TYPE_LIST = ["リーダー", "アタック", "メモリア", "タクティクス", "PPチケット", "PPカード"];
const KIND_LIST = ["ACE", "リーダー専用", "色3体以上", "ニュートラル"];
const COST_LIST = ["0", "1", "2", "3", "5"];
const RARITY_LIST = ["LR", "LRP", "LRPP", "SR", "SRP", "CP", "R", "UC", "C", "TSR", "TR", "TUC", "PP", "PPR", "P"];

var cardById = {};		// 卡號 → cardData 列
var cardByName = {};	// 正規化卡名 → 列 (卡名不重複)
var artToId = {};		// 版本卡號 → 卡號
var exclusive = {};		// リーダー名 → 專用卡 [列]
var setByCode = {};
const ART = 15;	// 牌組列才有：所選版本的卡號

(function() {
	SET_LIST.forEach(function(x) { setByCode[x[0]] = x; });
	cardData.forEach(function(c) {
		cardById[c[ID]] = c;
		cardByName[nameKey(c[NAME])] = c;
		var r = ruleOf(c);
		if(r && r.leader) (exclusive[r.leader] = exclusive[r.leader] || []).push(c);
		ALT_ART[c[ID]].forEach(function(v) { artToId[v[0]] = c[ID]; });
	});
})();

function escapeHtml(s)
{
	return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// 全形／半形、大小寫、空白統一 (搜尋與卡名比對用)
function nameKey(s) { return String(s).normalize("NFKC").toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, "\"").replace(/\s+/g, " ").trim(); }
function setOf(no) { return no.slice(0, no.indexOf("-")); }
function setLabel(code) { var s = setByCode[code]; return s ? "[" + code + "] " + s[1] : code; }
function isHoriz(c) { return c[TYPE] == "タクティクス" || c[TYPE] == "PPチケット"; }	// 橫式卡
function zoneOf(c) { return TYPE_ZONE[c[TYPE]] || ""; }	// PPカード不屬於牌組
// ビルドルール：{leader: 名} 或 {color: 色, n: 體數}；沒有則為 null
function ruleOf(c)
{
	var p = c[RULE].split("|");
	return p[0] == "L" ? { leader: p[1] } : p[0] == "C" ? { color: p[1], n: +p[2] } : null;
}
function ruleText(c) { var r = ruleOf(c); return !r ? "" : r.leader ? "リーダー：" + r.leader : r.color + "のリーダー" + r.n + "体以上"; }
// アタック・メモリア的構築分類
function kindOf(c)
{
	if(zoneOf(c) != "main") return "";
	var r = ruleOf(c);
	return c[ACE] ? "ACE" : !r ? "ニュートラル" : r.leader ? "リーダー専用" : "色3体以上";
}
// 卡片相關的リーダー：リーダー本身或其專用卡
function leaderOf(c) { var r = ruleOf(c); return c[TYPE] == "リーダー" ? c[NAME] : r && r.leader ? r.leader : ""; }

const NO_TEAM = "所屬なし";
// 所屬：リーダー本身，或專用卡所屬的リーダー；沒有所屬的リーダー為 NO_TEAM，其他卡為空
function teamsOf(c)
{
	var l = leaderOf(c) && cardFromName(leaderOf(c));
	return !l ? [] : l[TEAM] ? l[TEAM].split("|") : [NO_TEAM];
}

/* ========================================================= */
/*  Card image (text placeholder when the image cannot load)  */
/* ========================================================= */

var placeholderCache = {};
var failedSrc = {};
var srcCard = {};	// 圖片網址 → [卡, 原圖網址] (讀取失敗時用)

function deckCardId(row) { return row[ART] || row[ID]; }

function artRow(card)
{
	var pid = deckCardId(card), v = ALT_ART[card[ID]];
	for(var i = 0; i < v.length; i++) if(v[i][0] == pid) return v[i];
	return v[0];
}

// size: s = 256px、m = 384px、l = 640px；awake = 覚醒面
function artSrc(card, art, size, awake)
{
	if(!SHOW_CARD_IMG) return makePlaceholder(card);
	var raw = IMG_BASE + (awake && art[4] || art[3]), src = THUMB_BASE + THUMB_W[size || "s"] + "&url=" + encodeURIComponent(raw);
	srcCard[src] = [card, raw];
	srcCard[raw] = [card, ""];
	return !failedSrc[src] ? src : !failedSrc[raw] ? raw : makePlaceholder(card);
}

function cardImgSrc(card, size, awake) { return card ? artSrc(card, artRow(card), size, awake) : "img/empty.jpg"; }

// 縮圖讀不到 → 原圖 → 文字卡
document.addEventListener('error', function(e) {
	var img = e.target;
	if(!img || img.tagName !== 'IMG') return;
	var src = img.getAttribute('src') || "", x = srcCard[src];
	if(!x) return;
	failedSrc[src] = true;
	img.setAttribute('src', x[1] && !failedSrc[x[1]] ? x[1] : makePlaceholder(x[0]));
}, true);

function makePlaceholder(card)
{
	if(placeholderCache[card[ID]]) return placeholderCache[card[ID]];
	var t = function(y, fs, fill, s) { return "<text x='230' y='" + y + "' font-size='" + fs + "' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='" + fill + "'>" + escapeHtml(s) + "</text>"; };
	var name = card[NAME].match(/.{1,10}/g) || [];
	if(isHoriz(card)) return placeholderCache[card[ID]] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
		"<svg xmlns='http://www.w3.org/2000/svg' width='641' height='459' viewBox='0 0 641 459'><rect width='641' height='459' rx='22' fill='#111'/>" +
		"<rect x='14' y='14' width='613' height='431' rx='16' fill='" + COLOR_HEX[card[COLOR]] + "'/><rect x='30' y='100' width='581' height='230' rx='12' fill='#fff' opacity='0.92'/><g transform='translate(90,0)'>" +
		t(70, 38, "#fff", card[ID]) + t(232, Math.min(56, Math.floor(540 / card[NAME].length)), "#222", card[NAME]) + t(400, 38, "#fff", card[TYPE] + "　コスト " + card[COST]) + "</g></svg>");
	var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='459' height='641' viewBox='0 0 459 641'>" +
		"<rect width='459' height='641' rx='22' fill='#111'/>" +
		"<rect x='14' y='14' width='431' height='613' rx='16' fill='" + COLOR_HEX[card[COLOR]] + "'/>" +
		"<rect x='30' y='100' width='399' height='340' rx='12' fill='#fff' opacity='0.92'/>" +
		t(70, 38, "#fff", card[ID]);
	name.forEach(function(l, i) { svg += t(270 + (i - (name.length - 1) / 2) * 48, 38, "#222", l); });
	svg += t(500, 34, "#fff", card[TYPE] + (card[ACE] ? "・ACE" : "")) +
		t(560, 38, "#fff", card[HP] ? "体力" + card[HP] + "　攻撃" + card[ATK] : card[COST] !== "" ? "コスト " + card[COST] : "") + "</svg>";
	return placeholderCache[card[ID]] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/* ========================================================= */
/*  構築規則 (公式クイックマニュアル、公式デッキビルダー)          */
/* ========================================================= */
/* deck = {leader: [], main: [], tactics: [], ticket: []} (各為卡片列) */

function emptyDeck() { return { leader: [], main: [], tactics: [], ticket: [] }; }
function deckSize(deck) { return ZONE_LIST.reduce(function(n, z) { return n + deck[z].length; }, 0); }
function countIn(arr, c) { return arr.filter(function(x) { return x[ID] == c[ID]; }).length; }
function aceCount(deck) { return deck.main.filter(function(c) { return c[ACE]; }).length; }
function isBanned(c) { return LIMIT[c[ID]] === 0; }
// BANペア的另一張卡 [列]
function pairsOf(c)
{
	return BAN_PAIR.filter(function(p) { return p.indexOf(c[ID]) != -1; }).map(function(p) { return cardById[p[0] == c[ID] ? p[1] : p[0]]; }).filter(Boolean);
}
// 牌組裡已有的BANペア對象；沒有則為 null
function pairInDeck(c, deck)
{
	return pairsOf(c).filter(function(x) { return deck[zoneOf(x)].some(function(y) { return y[ID] == x[ID]; }); })[0] || null;
}
function pairText(c) { return pairsOf(c).map(function(x) { return "《" + x[NAME] + "》"; }).join("、"); }
function maxCopies(c)
{
	var n = zoneOf(c) == "main" ? SAME_NAME_MAX : zoneOf(c) ? 1 : 0;
	return LIMIT[c[ID]] === undefined ? n : Math.min(n, LIMIT[c[ID]]);
}

// 不能加入的理由 (張數類)；可以加回傳 ""
function limitReason(c, deck)
{
	var z = zoneOf(c);
	if(!z) return "PPカード不列入牌組構築（每副牌另備 5 張 PPカード）";
	if(isBanned(c)) return "《" + c[NAME] + "》是 BAN 卡，不能放入牌組";
	var pair = pairInDeck(c, deck);
	if(pair) return "BANペア：不能和牌組裡的《" + pair[NAME] + "》同時放入";
	var n = countIn(deck[z], c), max = maxCopies(c);
	if(n >= max) return z == "main" ? "同名卡最多 " + max + " 張" : z == "leader" ? "同名的リーダー只能放 1 張" : z == "ticket" ? "PPチケット只有 1 張" : "相同的タクティクス只能放 1 張";
	if(deck[z].length >= ZONE_MAX[z]) return ZONE_LABEL[z] + "最多 " + ZONE_MAX[z] + " 張";
	if(z == "main" && c[ACE] && aceCount(deck) >= ACE_MAX) return "ACE 合計最多 " + ACE_MAX + " 張";
	return "";
}

// 和目前リーダー不合的理由 (顏色、ビルドルール)；リーダー還沒選時不檢查
function fitReason(c, leaders)
{
	if(zoneOf(c) != "main" || !leaders.length) return "";
	var r = ruleOf(c);
	if(r && r.leader && !leaders.some(function(l) { return l[NAME] == r.leader; })) return "需要リーダー《" + r.leader + "》";
	if(r && r.color && leaders.filter(function(l) { return l[COLOR] == r.color; }).length < r.n) return "需要" + r.color + "色リーダー " + r.n + " 體以上";
	if(!leaders.some(function(l) { return l[COLOR] == c[COLOR]; })) return "沒有" + c[COLOR] + "色的リーダー";
	return "";
}

// 「只顯示可放入的卡」
function isUsable(c, deck)
{
	var z = zoneOf(c);
	if(!z || isBanned(c) || pairInDeck(c, deck) || fitReason(c, deck.leader)) return false;
	return z != "leader" || deck.leader.length < LEADER_MAX || countIn(deck.leader, c) > 0;
}

function deckWarnings(deck)
{
	var w = [];
	if(!deckSize(deck)) return w;
	["leader", "main", "tactics"].forEach(function(z) {
		var d = ZONE_MAX[z] - deck[z].length;
		if(d > 0) w.push(ZONE_LABEL[z] + "還差 " + d + " 張"); else if(d < 0) w.push(ZONE_LABEL[z] + "多了 " + (-d) + " 張");
	});
	if(deck.ticket.length > TICKET_MAX) w.push("PPチケット多了 " + (deck.ticket.length - TICKET_MAX) + " 張");
	if(aceCount(deck) > ACE_MAX) w.push("ACE 超過 " + ACE_MAX + " 張（目前 " + aceCount(deck) + " 張）");
	var seen = {};
	ZONE_LIST.forEach(function(z) {
		deck[z].forEach(function(c) {
			if(seen[c[ID]]) return;
			seen[c[ID]] = true;
			var n = countIn(deck[z], c), max = maxCopies(c), why = fitReason(c, deck.leader);
			if(isBanned(c)) w.push("《" + c[NAME] + "》是 BAN 卡");
			else if(n > max) w.push("《" + c[NAME] + "》超過 " + max + " 張");
			if(why) w.push("《" + c[NAME] + "》" + why);
		});
	});
	BAN_PAIR.forEach(function(p) {
		var a = cardById[p[0]], b = cardById[p[1]];
		if(a && b && countIn(deck[zoneOf(a)], a) && countIn(deck[zoneOf(b)], b)) w.push("BANペア：《" + a[NAME] + "》和《" + b[NAME] + "》不能同時放入");
	});
	return w;
}

// 牌組裡不合規則的卡 (紅框)
function isBadInDeck(c, deck) { return isBanned(c) || !!pairInDeck(c, deck) || !!fitReason(c, deck.leader); }

// 把目前リーダー的專用卡補到各 4 張，直接改 deck.main；回傳加入的張數
function addExclusives(deck)
{
	var n = 0;
	deck.leader.forEach(function(l) {
		(exclusive[l[NAME]] || []).forEach(function(c) {
			while(!limitReason(c, deck)) { deck.main.push(c); n++; }
		});
	});
	return n;
}

/* ========================================================= */
/*  Sort helpers                                              */
/* ========================================================= */

var cardIdx = {};
cardData.forEach(function(c, i) { cardIdx[c[ID]] = i; });
function numOf(c, col) { var n = parseInt(c[col], 10); return isNaN(n) ? -1 : n; }
function colorIdx(c) { return COLOR_LIST.indexOf(c[COLOR]); }
function typeIdx(c) { return TYPE_LIST.indexOf(c[TYPE]); }
function cmpText(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }
// 牌組排序：ACE → リーダー専用 → 色3体以上 → ニュートラル，各組內アタック在前
function sortDeck(deck)
{
	var cmp = function(a, b) {
		return KIND_LIST.indexOf(kindOf(a)) - KIND_LIST.indexOf(kindOf(b)) || typeIdx(a) - typeIdx(b) || colorIdx(a) - colorIdx(b) ||
			cardIdx[a[ID]] - cardIdx[b[ID]] || cmpText(deckCardId(a), deckCardId(b));
	};
	deck.main.sort(cmp);
	deck.tactics.sort(cmp);
}

/* ========================================================= */
/*  效果文字                                                   */
/* ========================================================= */

const TIMING_HEX = { "アタックする": "#c62828", "アタック後": "#ad5200", "アタック強化": "#1565c0", "プレイ時": "#2e7d32", "覚醒時": "#6a1b9a", "ラウンド中": "#37474f" };

function formatText(t)
{
	return t.split("\n").map(function(line) {
		return "<div class='skill'>" + escapeHtml(line)
			.replace(/（[^（）]*(?:（[^（）]*）[^（）]*)*）/g, "<span class='reminder'>$&</span>")
			.replace(/【([^】]+)】/g, function(m, k) { return "<i class='tk' style='background:" + (TIMING_HEX[k] || "#5a6472") + "'>" + k + "</i>"; })
			.replace(/^(エコー|オーバーキル\d+)/, "<b>$1</b>") + "</div>";
	}).join("");
}

/* ========================================================= */
/*  Deck Code                                                 */
/* ========================================================= */

/* 支援兩種格式 (區域由卡片種類決定，標題行只是方便閱讀):
 *   leader,BP01-001,... / main,BP01-033,... / tactics,... / ticket,...   (本站 Deck Code)
 *   リーダー: / 1 カード名 / デッキ: / 4 カード名 (或 4 BP01-033)            (文字牌表) */
function parseCode(text)
{
	var r = emptyDeck();
	r.unknown = [];
	var put = function(c, n) {
		var z = zoneOf(c);
		if(!z) { r.unknown.push(c[NAME]); return; }
		for(; n > 0; n--) r[z].push(c);
	};
	var one = function(s, n) { var c = cardFromCode(s) || cardFromName(s); if(c) put(c, n); else r.unknown.push(s); };
	String(text || "").replace(/\r/g, "").split("\n").forEach(function(line) {
		line = line.trim();
		if(!line) return;
		if(cardFromName(line)) { one(line, 1); return; }
		var m = line.match(/^(leader|main|deck|tactics|ticket|リーダー|デッキ|タクティクス|PPチケット)\s*(?:[,:：]|$)/i);
		if(m)
		{
			line = line.slice(m[0].length).trim();
			if(!line) return;
		}
		m = line.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
		if(m && !cardFromName(line)) { one(m[2].trim(), Math.min(+m[1], 99)); return; }
		line.split(",").forEach(function(p) { p = p.trim(); if(p) one(p, 1); });
	});
	return r;
}

function cardFromName(name) { return cardByName[nameKey(name)] || null; }

function withArt(card, key)
{
	if(!card || !key || artToId[key] != card[ID]) return card;
	var c = cardById[card[ID]];
	if(key == c[ID]) return c;
	c = c.slice();
	c[ART] = key;
	return c;
}

// 版本卡號 → 牌組列；也接受卡面寫法 (BP01-001/100 LR)
function cardFromCode(code)
{
	var m = String(code).toUpperCase().match(/^([A-Z]+\d*-\d{3})(?:\/\d+)?(?:\s+[A-Z]+)?$/);
	return m && artToId[m[1]] ? withArt(cardById[artToId[m[1]]], m[1]) : null;
}

function buildCode(deck) { return ZONE_LIST.map(function(z) { return [z].concat(deck[z].map(deckCardId)).join(","); }).join("\n"); }
