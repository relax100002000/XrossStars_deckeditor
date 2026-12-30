/*
	Xross Stars（クロススターズ） Deck Builder
	based on WIXOSS_deckeditor / FEcipher_deckeditor

	規則依據：公式クイックマニュアル、公式デッキビルダー、Limited・BANカード頁
*/

const PAGE_SIZE = 10;

const DECK_LIST_KEY = "XSTARSDeckNameList";
const DECK_KEY_PREFIX = "XSTARS_deck_";
const COMMENT_SUFFIX = "_XSTARScomment";
const DARK_KEY = "xstars_dark_mode";

var rdeckArr = [];
var page = 0;

var curDeck = emptyDeck();	// {leader, main, tactics, ticket}

var deckNamelist = [];

var costobj = null, kindobj = null;

/* ========================================================= */
/*  Init                                                      */
/* ========================================================= */

// function.js is loaded before jQuery, so wait for DOMContentLoaded instead of $(document).ready
window.addEventListener('DOMContentLoaded', function() {
	buildFilterControls();
	buildDeckSlots();
	buildResultSlots();
	buildCharts();
	showInfotable(null);

	document.getElementById('fileinput').addEventListener('change', readSingleFile, false);
	document.getElementById('commentFileinput').addEventListener('change', readSingleCommentFile, false);

	$("#textsearch").keydown(function(event) {
		if(event.keyCode == 13) search();
	});
	$(".filter-select, #onlyUsable, #filterBox input[type=checkbox]").change(function() { search(); });

	onloaddeck();
	showAlldeck();
	search();
	updateDarkModeButton();
	applyDarkModeImages();
});

function hideInfo()
{
	$('#cardinformation').css('visibility', 'hidden');
}

function fillSelect(sel, all, list, labelFn)
{
	var str = "<option value=\"0\">" + all + "</option>";
	for(var i = 0; i < list.length; i++) str += "<option value=\"" + escapeHtml(list[i]) + "\">" + escapeHtml(labelFn ? labelFn(list[i]) : list[i]) + "</option>";
	$(sel).html(str);
}

function buildFilterControls()
{
	var chk = function(id, cls, label, color) {
		return "<input type='checkbox' id='" + id + "' class='" + cls + "' checked><span onclick='clickSpan(this)'>" +
			(color ? "<i class='color-chip' style='background:" + color + "'></i>" : "") + label + " </span>&ensp;";
	};
	$("#typeBox").html(TYPE_LIST.map(function(k, i) { return chk("t_" + i, "type-check", k); }).join(""));
	$("#colorBox").html(COLOR_LIST.map(function(k, i) { return chk("k_" + i, "color-check", k, COLOR_HEX[k]); }).join(""));
	$("#costBox").html(COST_LIST.map(function(n, i) { return chk("cost_" + i, "cost-check", n); }).join(""));

	fillSelect("#selectKind", "--構築分類--", KIND_LIST);
	fillSelect("#selectTT", "--タクティクス種類--", ["装備", "消費"]);
	fillSelect("#selectHP", "--体力--", ["100", "110"], function(x) { return "体力 " + x; });
	fillSelect("#selectRarity", "--稀有度--", RARITY_LIST);
	var names = cardData.filter(function(c) { return c[TYPE] == "リーダー"; }).sort(function(a, b) { return a[KANA].localeCompare(b[KANA], "ja"); }).map(function(c) { return c[NAME]; });
	fillSelect("#selectLeader", "--リーダーと専用カード--", names);
	fillSelect("#selectTeam", "--所屬--", TEAM_LIST.concat([NO_TEAM]));
	fillSelect("#selectProduct", "--全部商品--", SET_LIST.map(function(x) { return x[0]; }), setLabel);
}

/* ========================================================= */
/*  Slots                                                     */
/* ========================================================= */

function slotImg(zone, idx, w, h)
{
	return "<img id=\"" + zone + "_" + idx + "\" class=\"deck-slot\" width=\"" + w + "px\" height=\"" + h + "px\" src=\"img/empty.jpg\" alt=\"\"" +
		" onmouseover=\"onmouseShow(this, 'deck');\"" +
		" onclick=\"delDeck('" + zone + "', " + idx + ");\"" +
		" oncontextmenu=\"addCopy('" + zone + "', this); return false;\">";
}

function buildDeckSlots()
{
	var row = function(zone, n, w, h) { for(var i = 0, s = ""; i < n; i++) s += slotImg(zone, i, w, h) + (zone == "main" && i % 10 == 9 ? "<br>" : ""); return s; };
	$("#leaderZone").html(row("leader", LEADER_MAX, 123, 172));
	$("#tacticsZone").html(row("tactics", TACTICS_MAX, 114, 82));
	$("#ticketZone").html(row("ticket", TICKET_MAX, 114, 82));
	buildMainSlots();
}

// 固定 50 格；匯入的牌組超過時往下加
function buildMainSlots()
{
	var n = Math.max(MAIN_MAX, Math.ceil(curDeck.main.length / 10) * 10), str = "";
	if($("#mainZone img").length == n) return;
	for(var i = 0; i < n; i++) str += slotImg("main", i, 86, 120) + (i % 10 == 9 ? "<br>" : "");
	$("#mainZone").html(str);
}

function buildResultSlots()
{
	var i, s0 = "", s1 = "";
	for(i = 0; i < PAGE_SIZE; i++)
	{
		var tag = "<img id=\"rdeck_" + i + "\" class=\"deck-slot\" onmouseover=\"onmouseShow(this, 'search');\" onclick=\"addDeck(this)\" oncontextmenu=\"addDeck(this); return false;\" alt=\"\" height=\"172px\" width=\"123px\" src=\"img/empty.jpg\"> ";
		if(i < PAGE_SIZE / 2) s0 += tag; else s1 += tag;
	}
	$("#resultRow0").html(s0);
	$("#resultRow1").html(s1);
}

/* ========================================================= */
/*  Search                                                    */
/* ========================================================= */

var hayCache = {};
function haystack(c)
{
	return hayCache[c[ID]] || (hayCache[c[ID]] = nameKey([c[NAME], c[KANA], c[TYPE], c[COLOR], kindOf(c), c[TT], ruleText(c), teamsOf(c).join(" "), c[TEXT].replace(/\n/g, " "),
		ALT_ART[c[ID]].map(function(a) { return a[0] + " " + a[2] + " " + a[5]; }).join(" ")].join(" ")));
}

function checkedOf(cls, list)
{
	return $(cls).toArray().filter(function(x) { return x.checked; }).map(function(x) { return list ? list[+x.id.split("_")[1]] : x.id.split("_")[1]; });
}

function search(keepPage)
{
	// "..." 內的空白視為同一個關鍵字；開頭 - 為排除
	var keywords = (nameKey($("#textsearch").val()).match(/-?"[^"]+"|[^\s"]+/g) || []).map(function(k) {
		var not = k.length > 1 && k.charAt(0) == "-";
		return { not: not, k: (not ? k.slice(1) : k).replace(/"/g, "") };
	});
	var val = {};
	$(".filter-select").each(function() { val[this.id] = $(this).val(); });
	var types = checkedOf(".type-check", TYPE_LIST), colors = checkedOf(".color-check", COLOR_LIST), costs = checkedOf(".cost-check", COST_LIST);
	var onlyUsable = $("#onlyUsable").prop("checked");
	var is = function(sel, v) { return val[sel] == "0" || val[sel] == v; };
	var anyArt = function(c, fn) { return ALT_ART[c[ID]].some(fn); };

	rdeckArr = cardData.filter(function(c) {
		if(types.indexOf(c[TYPE]) == -1 || colors.indexOf(c[COLOR]) == -1) return false;
		if(c[COST] !== "" && costs.indexOf(c[COST]) == -1) return false;
		if(onlyUsable && !isUsable(c, curDeck)) return false;
		if(!is("selectKind", kindOf(c)) || !is("selectTT", c[TT]) || !is("selectHP", c[HP]) || !is("selectLeader", leaderOf(c))) return false;
		if(val.selectTeam != "0" && teamsOf(c).indexOf(val.selectTeam) == -1) return false;
		if(val.selectRarity != "0" && !anyArt(c, function(a) { return a[1] == val.selectRarity; })) return false;
		if(val.selectProduct != "0" && !anyArt(c, function(a) { return setOf(a[0]) == val.selectProduct; })) return false;
		if(!keywords.length) return true;
		var hay = haystack(c);
		return keywords.every(function(k) { return (hay.indexOf(k.k) != -1) != k.not; });
	});

	// cardData 為新→舊；Array.sort 為穩定排序，同值時維持原順序
	var sorters = {
		"type": function(a, b) { return typeIdx(a) - typeIdx(b) || colorIdx(a) - colorIdx(b) || numOf(a, COST) - numOf(b, COST); },
		"color": function(a, b) { return colorIdx(a) - colorIdx(b) || typeIdx(a) - typeIdx(b) || numOf(a, COST) - numOf(b, COST); },
		"cost": function(a, b) { return numOf(a, COST) - numOf(b, COST) || typeIdx(a) - typeIdx(b); },
		"kana": function(a, b) { return a[KANA].localeCompare(b[KANA], "ja"); }
	};
	var sort = $("#selectSort").val();
	if(sort == "old") rdeckArr.reverse();
	else if(sorters[sort]) rdeckArr.sort(sorters[sort]);

	if(keepPage !== true) page = 0;
	page = Math.min(page, Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1));
	showrdeck();
}

// 列出リーダー本身和專用卡
function searchLeader(name)
{
	uncheckall();
	checkall();
	$("#selectLeader").val(name);
	search();
}

function checkall()
{
	$("#filterBox input[type=checkbox]").not("#onlyUsable").prop("checked", true);
}

function uncheckall()
{
	$("#filterBox input[type=checkbox]").prop("checked", false);
	$("#textsearch").val("");
	$(".filter-select").each(function() { this.selectedIndex = 0; });
}

function clickSpan(x)
{
	var cb = $(x).prev("input");
	cb.prop("checked", !cb.prop("checked")).change();
}

function showrdeck()
{
	for(var i = 0; i < PAGE_SIZE; i++)
	{
		var c = rdeckArr[page * PAGE_SIZE + i];
		$("#rdeck_" + i).attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "");
	}
	applyDarkModeImages();
	$("#totalCard").html(rdeckArr.length);
	$("#pageInput").val(rdeckArr.length ? page + 1 : 0);
	$("#pageMax").text(Math.ceil(rdeckArr.length / PAGE_SIZE));
}

function changePage(x)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	if(x == "back") page = (page > 0) ? page - 1 : maxPage;
	else page = (page < maxPage) ? page + 1 : 0;
	showrdeck();
}

function gotoPage(v)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	page = Math.max(0, Math.min(maxPage, (parseInt(v, 10) || 1) - 1));
	showrdeck();
}

/* ========================================================= */
/*  Add / Delete                                              */
/* ========================================================= */

var toastTimer = null;
function toast(msg)
{
	var el = document.getElementById("xsToast");
	if(!el)
	{
		el = document.createElement("div");
		el.id = "xsToast";
		el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(40,40,40,0.92);color:#fff;padding:8px 16px;border-radius:8px;z-index:10001;font-size:14px;pointer-events:none;transition:opacity .2s;max-width:80vw;";
		document.body.appendChild(el);
	}
	el.textContent = msg;
	el.style.opacity = "1";
	clearTimeout(toastTimer);
	toastTimer = setTimeout(function(){ el.style.opacity = "0"; }, 2600);
}

function addDeck(x)
{
	var c = cardById[x.alt];
	if(c) addRow(withArt(c, pendingArtKey));
}

function addCopy(zone, x)
{
	var row = curDeck[zone][+x.id.split("_")[1]];
	if(row) addRow(row);
}

function addRow(row)
{
	var why = limitReason(row, curDeck);
	if(why) { toast(why); return false; }
	why = fitReason(row, curDeck.leader);
	curDeck[zoneOf(row)].push(row);
	sortDeck(curDeck);
	deckChanged();
	if(why) toast("已加入，但" + why);
	return true;
}

function addLeaderCards()
{
	if(!curDeck.leader.length) { toast("請先選リーダー"); return; }
	var n = addExclusives(curDeck);
	sortDeck(curDeck);
	deckChanged();
	toast(n ? "已加入 " + n + " 張リーダー専用卡" : "專用卡都已放滿（或デッキ已滿 50 張）");
}

function delDeck(zone, idx)
{
	var arr = zoneArr(zone);
	if(idx >= arr.length) return;
	// ALT＋點牌組的卡：替換這一張的卡圖（不刪除）
	if(window.event && window.event.altKey)
	{
		openArtPicker(cardById[arr[idx][ID]], {zone: zone, index: idx});
		return;
	}
	arr.splice(idx, 1);
	deckChanged();

	// keep preview in sync with what is now under the cursor
	var img = document.getElementById(zone + "_" + idx);
	if(img) onmouseShow(img, 'deck');
}

function deckChanged()
{
	showAlldeck();
	if($("#onlyUsable").prop("checked")) search(true);
}

function cleardeck()
{
	if(!confirm("It will clear current deck. Are you sure?")) return;
	dataInit();
}

function dataInit()
{
	curDeck = emptyDeck();
	deckChanged();
}

/* ========================================================= */
/*  Render deck                                               */
/* ========================================================= */

function renderZone(zone)
{
	var arr = curDeck[zone], slots = document.querySelectorAll("#" + zone + "Zone img");
	for(var i = 0; i < slots.length; i++)
	{
		var c = arr[i];
		$(slots[i]).attr("src", cardImgSrc(c, "s")).attr("alt", c ? c[ID] : "").toggleClass("bad-card", !!c && isBadInDeck(c, curDeck));
	}
}

function setCount(sel, n, max) { $(sel).text(n + " / " + max).toggleClass("ok", n == max).toggleClass("ng", n > max); }

function showAlldeck()
{
	var main = curDeck.main, num = function(fn) { return main.filter(fn).length; };
	buildMainSlots();
	ZONE_LIST.forEach(function(z) {
		renderZone(z);
		setCount("#" + z + "Count", curDeck[z].length, ZONE_MAX[z]);
	});
	$("#teamCount").text(TEAM_LIST.map(function(t) { var n = curDeck.leader.filter(function(c) { return teamsOf(c).indexOf(t) != -1; }).length; return n ? t + " " + n : ""; }).filter(Boolean).join("・"));
	setCount("#aceCount", aceCount(curDeck), ACE_MAX);
	$("#mainDetail").html(main.length ? "アタック " + num(function(c) { return c[TYPE] == "アタック"; }) + "・メモリア " + num(function(c) { return c[TYPE] == "メモリア"; }) + "　" +
		COLOR_LIST.map(function(k) { var n = num(function(c) { return c[COLOR] == k; }); return n ? chip(COLOR_HEX[k], k + " " + n) : ""; }).filter(Boolean).join("　") : "");

	var w = deckWarnings(curDeck);
	$("#deckWarn").html(w.map(function(s) { return "⚠ " + escapeHtml(s); }).join("<br>") || (deckSize(curDeck) ? "<span class='deck-ok'>✔ 符合構築規則</span>" : ""));

	applyDarkModeImages();
	updatechart();
}

/* ========================================================= */
/*  Charts                                                    */
/* ========================================================= */

function getLegendColor()
{
	return document.body.classList.contains('dark-mode') ? '#e6e6e6' : 'rgb(0, 0, 0)';
}

function makeDoughnut(id, labels, colors)
{
	if(typeof Chart === 'undefined') return null;	// 離線時圖表省略
	return new Chart(document.getElementById(id), {
		type: 'doughnut',
		data: {
			labels: labels,
			datasets: [{ data: labels.map(function(){ return 0; }), backgroundColor: colors, hoverOffset: 4 }]
		},
		options: {
			plugins: {
				legend: { display: true, labels: { color: getLegendColor(), font: { size: 11 }, boxWidth: 12 } }
			}
		}
	});
}

const KIND_HEX = { "ACE": "#e0a800", "リーダー専用": "#7e57c2", "色3体以上": "#26a69a", "ニュートラル": "#90a4ae" };
const COST_HEX = ['#d6eaf8', '#85c1e9', '#3498db', '#1f618d', '#154360'];

function buildCharts()
{
	costobj = makeDoughnut('costChart', COST_LIST, COST_HEX);
	kindobj = makeDoughnut('kindChart', KIND_LIST, KIND_LIST.map(function(t) { return KIND_HEX[t]; }));
}

// 圖例標示張數；0 張的項目不列
function setChart(obj, labels, colors, data)
{
	var idx = data.map(function(n, i) { return i; }).filter(function(i) { return data[i]; });
	obj.data.labels = idx.map(function(i) { return labels[i] + " (" + data[i] + ")"; });
	obj.data.datasets[0].data = idx.map(function(i) { return data[i]; });
	obj.data.datasets[0].backgroundColor = idx.map(function(i) { return colors[i]; });
	obj.update();
}

function updatechart()
{
	if(!costobj) return;
	var count = function(list, fn) { return list.map(function(k) { return curDeck.main.filter(function(c) { return fn(c) == k; }).length; }); };
	setChart(costobj, COST_LIST.map(function(n) { return "コスト" + n; }), COST_HEX, count(COST_LIST, function(c) { return c[COST]; }));
	setChart(kindobj, KIND_LIST, KIND_LIST.map(function(t) { return KIND_HEX[t]; }), count(KIND_LIST, kindOf));
}

function updateChartsTheme()
{
	var color = getLegendColor();
	[costobj, kindobj].forEach(function(obj) {
		if(obj) { obj.options.plugins.legend.labels.color = color; obj.update(); }
	});
}

/* ========================================================= */
/*  Card preview                                              */
/* ========================================================= */

var bigPicLocked = false;
(function setupBigPicAltLock(){
	function setLocked(v) {
		if(v === bigPicLocked) return;
		bigPicLocked = v;
		window.bigPicLocked = v;
		document.body.classList.toggle('bigpic-locked', v);
	}
	function sync(e) { setLocked(!!e.altKey); }
	window.addEventListener('keydown', function(e) {
		if((e.key === 'Alt' || e.keyCode === 18) && !e.ctrlKey && !e.shiftKey && !e.metaKey) e.preventDefault();
		sync(e);
	}, true);
	window.addEventListener('keyup', sync, true);
	window.addEventListener('mousemove', sync, true);
	window.addEventListener('mouseover', sync, true);
	window.addEventListener('mousedown', sync, true);
	window.addEventListener('blur', function() { setLocked(false); });
})();

function onmouseShow(x, source)
{
	if(bigPicLocked) return;
	// 空白欄位：不影響目前預覽
	if(!x.alt) return;

	if(source == 'search') $('#cardinformation').css('margin', '150px 0px 0px 40px');
	else $('#cardinformation').css('margin', '150px 0px 0px 960px');

	var c = cardById[x.alt];
	// 記住預覽來源；牌組的卡顯示該張的卡圖與資料
	bigPicSource = source; bigPicZone = ""; bigPicIdx = -1;
	var m = source == 'deck' ? x.id.match(/^(leader|main|tactics|ticket)_(\d+)$/) : null;
	if(m && zoneArr(m[1])[+m[2]])
	{
		bigPicZone = m[1]; bigPicIdx = +m[2];
		c = zoneArr(m[1])[+m[2]];
	}

	$("#cardinformation").css("visibility", "visible");
	$("#big_pic").attr("src", cardImgSrc(c, "l")).attr("alt", c[ID]).css(isHoriz(c) ? { width: "460px", height: "331px" } : { width: "358px", height: "499px" });
	showInfotable(c);
}

function infoRow(label, value)
{
	return "<tr><td class='label'>" + label + "</td><td>" + value + "</td></tr>";
}

function chip(color, text)
{
	return "<i class='color-chip' style='background:" + color + "'></i>" + escapeHtml(text);
}

function showInfotable(c)
{
	if(!c)
	{
		$("#infoTable").html(infoRow("卡號", "") + infoRow("卡名", ""));
		return;
	}
	var arts = ALT_ART[c[ID]], str = "", art = artRow(c), lead = leaderOf(c);
	str += infoRow("卡號", escapeHtml(art[0]) + "　" + art[1] + (arts.length > 1 ? "　<span class='sub-note'>（點卡圖：共 " + arts.length + " 個版本）</span>" : ""));
	str += infoRow("卡名", "<b>" + escapeHtml(art[5] || c[NAME]) + "</b><br><span class='sub-note'>" + escapeHtml(c[KANA]) + "</span>");
	str += infoRow("種類", escapeHtml(c[TYPE]) + (c[TT] ? "（" + c[TT] + "）" : "") + (c[ACE] ? "　<i class='tk' style='background:#b8860b'>ACE</i>" : ""));
	if(c[COLOR] != "無") str += infoRow("顏色", chip(COLOR_HEX[c[COLOR]], c[COLOR]));
	if(c[TYPE] == "リーダー") str += infoRow("所屬", escapeHtml(teamsOf(c).join("・")));
	if(c[COST] !== "") str += infoRow("コスト", c[COST]);
	if(c[HP]) str += infoRow("体力/攻撃力", c[HP] + " / " + c[ATK] + "　→　覚醒 " + c[AHP] + " / " + c[AATK]);
	if(c[RULE]) str += infoRow("ビルドルール", escapeHtml(ruleText(c)));
	if(LIMIT[c[ID]] !== undefined) str += infoRow("<b style='color:#c62828;'>制限</b>", LIMIT[c[ID]] ? "Limited：最多 " + LIMIT[c[ID]] + " 張" : "BAN：不能放入牌組");
	if(pairsOf(c).length) str += infoRow("<b style='color:#c62828;'>BANペア</b>", "不能和" + escapeHtml(pairText(c)) + "同時放入牌組");
	if(lead) str += infoRow(c[TYPE] == "リーダー" ? "專用卡" : "リーダー", (c[TYPE] == "リーダー" ? (exclusive[lead] || []).map(function(x) { return escapeHtml(x[NAME]) + "（" + x[TYPE] + "）"; }).join("<br>") + "<br>" : "") +
		"<button class='small-btn' onclick=\"searchLeader(cardById['" + c[ID] + "'][TYPE] == 'リーダー' ? cardById['" + c[ID] + "'][NAME] : leaderOf(cardById['" + c[ID] + "']))\">列出</button>");
	if(c[TEXT]) str += "<tr><td colspan='2'>" + formatText(c[TEXT]) + "</td></tr>";
	if(art[4]) str += "<tr><td colspan='2' style='text-align:center;'><img src='" + escapeHtml(cardImgSrc(c, "s", true)) + "' alt='' width='150' height='209' style='cursor:pointer;' title='點一下放大／切換覚醒面' onclick='toggleAwake(this)'><br><span class='sub-note'>覚醒面（點一下與大圖對調）</span></td></tr>";
	if(art[2]) str += "<tr><td colspan='2' class='sub-note'>Illust. " + escapeHtml(art[2]) + "</td></tr>";

	var comment = "";
	try { comment = localStorage.getItem(c[ID] + COMMENT_SUFFIX) || ""; } catch(e) {}
	str += "<tr><td colspan='2'><textarea id='comment' placeholder='Comment' style='width: 270px; height: 40px; resize: vertical; vertical-align: middle;'>" + escapeHtml(comment) + "</textarea>" +
		"<button style='vertical-align: middle; margin-left: 6px;' onclick=\"setComment('" + c[ID] + "')\">更新</button>" +
		"<span id='commentMsg' style='font-size: 12px; color: #2e7d32; margin: 0 0 0 6px;'></span></td></tr>";
	infoCard = c; bigAwake = false;
	$("#infoTable").html(str);
}

// 大圖與小圖的通常面／覚醒面對調
var infoCard = null, bigAwake = false;
function toggleAwake(img)
{
	bigAwake = !bigAwake;
	$("#big_pic").attr("src", cardImgSrc(infoCard, "l", bigAwake));
	$(img).attr("src", cardImgSrc(infoCard, "s", !bigAwake));
}

function setComment(id)
{
	try {
		var v = $("#comment").val();
		if(v != "") localStorage.setItem(id + COMMENT_SUFFIX, v);
		else localStorage.removeItem(id + COMMENT_SUFFIX);
		$("#commentMsg").text(v != "" ? "已儲存" : "已刪除");
	} catch(e) {
		$("#commentMsg").text("Failed");
	}
}

/* ========================================================= */
/*  Popup windows                                             */
/* ========================================================= */

function showPopup(containerId)
{
	var el = document.getElementById(containerId);
	el.style.display = "block";
	window.onmousedown = function(e) {
		if(e.target == el) el.style.display = "none";
	};
}

function openWindow(x)
{
	if(x == "view")
	{
		showDeckView();
		showPopup("window-container");
	}
	else
	{
		showList();
		showPopup("window-container-list");
	}
}

function viewRow(title, arr, w, h)
{
	var s = "<div class='view-row'><span class='view-title'>" + title + " (" + arr.length + ")</span>";
	for(var i = 0; i < arr.length; i++)
	{
		s += "<img width='" + w + "px' height='" + h + "px' src='" + cardImgSrc(arr[i], "m") + "' alt='' title='" + escapeHtml(deckCardId(arr[i]) + " " + arr[i][NAME]) + "'>";
	}
	return s + "</div>";
}

function showDeckView()
{
	var str = "";
	var title = $("#selectDeck").val() || "";
	if(title) str += "<div style='font-size:20px;font-weight:bold;margin-bottom:8px;'>" + escapeHtml(title) + "</div>";
	ZONE_LIST.forEach(function(z) { if(curDeck[z].length) str += viewRow(ZONE_LABEL[z], curDeck[z], z == "main" ? 115 : z == "leader" ? 172 : 223, z == "main" || z != "leader" ? 160 : 240); });
	$("#deckView").html(str);
}

function groupList(arr)
{
	var list = [], idx = {};
	for(var i = 0; i < arr.length; i++)
	{
		var id = arr[i][ID];
		if(idx[id] === undefined) { idx[id] = list.length; list.push([arr[i], 0]); }
		list[idx[id]][1]++;
	}
	return list;
}

function listTable(title, arr)
{
	var s = "<br><b>" + title + " (" + arr.length + ")</b><br><br><table>";
	groupList(arr).forEach(function(g) {
		var c = g[0];
		s += "<tr><td style='width: 30px;'>" + g[1] + "</td><td style='width: 100px;'>" + escapeHtml(c[ID]) + "</td><td style='width: 50px;'>" + escapeHtml(c[COLOR] == "無" ? "" : c[COLOR]) + "</td><td style='width: 40px;'>" + escapeHtml(c[COST]) + "</td><td>" + escapeHtml(c[NAME]) + (c[ACE] ? "　<b>ACE</b>" : "") + "</td></tr>";
	});
	return s + "</table>";
}

function showList()
{
	var str = "<button class='small-btn' onclick='copyTextList(this);'>複製文字牌表</button><table><tr><td style='vertical-align: top;'>";
	var kind = function(t) { return curDeck.main.filter(function(c) { return c[TYPE] == t; }); };
	str += listTable("リーダー", curDeck.leader) + listTable("タクティクス", curDeck.tactics) + listTable("PPチケット", curDeck.ticket);
	str += "</td><td style='vertical-align: top; padding-left: 60px;'>";
	str += listTable("アタック", kind("アタック")) + listTable("メモリア", kind("メモリア"));
	str += "</td></tr></table>";
	$("#decklist").html(str);
}

// 「張數 卡名」的純文字牌表 (Load code 也讀得回來)
function buildTextList()
{
	return ZONE_LIST.filter(function(z) { return curDeck[z].length; }).map(function(z) {
		return [ZONE_LABEL[z] + ":"].concat(groupList(curDeck[z]).map(function(g) { return g[1] + " " + g[0][NAME]; })).join("\n");
	}).join("\n\n");
}

function copyTextList(btn)
{
	var ta = document.createElement("textarea");
	ta.value = buildTextList();
	btn.parentNode.appendChild(ta);
	ta.select();
	document.execCommand("copy");
	ta.parentNode.removeChild(ta);
	btn.textContent = "已複製";
}

/* ========================================================= */
/*  Deck code / save / load                                   */
/* ========================================================= */

function applyCode(text)
{
	var r = parseCode(text);
	ZONE_LIST.forEach(function(z) { curDeck[z] = r[z]; });
	sortDeck(curDeck);
	deckChanged();
	if(r.unknown.length) toast("找不到或不屬於牌組的卡: " + r.unknown.slice(0, 8).join(", ") + (r.unknown.length > 8 ? " …等 " + r.unknown.length + " 筆" : ""));
	return r;
}

function openCodeWindow()
{
	$("#textCode").val(buildCode(curDeck));
	$("#deckTitle").val($("#selectDeck").val() || $("#deckTitle").val() || "Simple Deck");
	$("#deckStr").html("&emsp;");
	showPopup("window-container-code");
}

function loadFromCode()
{
	var r = applyCode($("#textCode").val());
	$("#deckStr").html(r.unknown.length ? "Deck code loaded（" + r.unknown.length + " not found）" : "Deck code loaded.");
}

function downloadDeck()
{
	var content = buildCode(curDeck);
	$("#textCode").val(content);
	var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', ($("#deckTitle").val() || "deck") + ".csv");
	a.click();
}

function readSingleFile(evt)
{
	var f = evt.target.files[0];
	if(!f) { alert("Failed to load file"); return; }
	$("#deckTitle").val(f.name.replace(/\.(csv|txt)$/i, ""));
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCode").val(e.target.result);
		applyCode(e.target.result);
		$("#deckStr").html("Deck file loaded.");
	};
	r.readAsText(f);
	$("#fileinput").val("");
}

function copyClipboard()
{
	var t = document.querySelector('#textCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#deckStr").html("Deck code copied!");
}

function saveDeckNameList()
{
	try { localStorage.setItem(DECK_LIST_KEY, JSON.stringify(deckNamelist)); } catch(e) {}
}

function onloaddeck()
{
	try {
		deckNamelist = JSON.parse(localStorage.getItem(DECK_LIST_KEY)) || [];
	} catch(e) {
		deckNamelist = [];
	}
	updateDecklist("");
}

function updateDecklist(select)
{
	var str = "<option value=''>--Select Deck--</option>";
	for(var i = 0; i < deckNamelist.length; i++)
	{
		var n = escapeHtml(deckNamelist[i]);
		str += "<option value='" + n + "'" + (select == deckNamelist[i] ? " selected" : "") + ">" + n + "</option>";
	}
	$("#selectDeck").html(str);
}

function selectDeck()
{
	var deck = $("#selectDeck").val();
	if(!deck) { dataInit(); return; }
	var code = "";
	try { code = localStorage.getItem(DECK_KEY_PREFIX + deck) || ""; } catch(e) {}
	applyCode(code);
}

function addDecklist()
{
	var title = $.trim($("#deckTitle").val());
	if(title == "") { alert("Do not set empty string as title."); return; }

	var exists = deckNamelist.indexOf(title) != -1;
	if(exists && !confirm("Deck exist. Do you want to overwrite it?")) return;

	applyCode($("#textCode").val());
	try { localStorage.setItem(DECK_KEY_PREFIX + title, buildCode(curDeck)); } catch(e) { alert("Failed to save deck."); return; }
	if(!exists) deckNamelist.push(title);
	saveDeckNameList();
	updateDecklist(title);
	$("#deckStr").html("Deck has been added.");
}

function deletedecklist()
{
	var deck = $("#selectDeck").val();
	if(!deck) return;
	if(!confirm("It will delete this deck. Are you sure?")) return;
	try { localStorage.removeItem(DECK_KEY_PREFIX + deck); } catch(e) {}
	var idx = deckNamelist.indexOf(deck);
	if(idx != -1) deckNamelist.splice(idx, 1);
	saveDeckNameList();
	updateDecklist("");
	dataInit();
}

function resetAllDecks()
{
	if(!confirm("Delete ALL saved decks? This cannot be undone.")) return;
	for(var i = 0; i < deckNamelist.length; i++)
	{
		try { localStorage.removeItem(DECK_KEY_PREFIX + deckNamelist[i]); } catch(e) {}
	}
	deckNamelist = [];
	saveDeckNameList();
	updateDecklist("");
	$("#deckStr").html("All saved decks were deleted.");
}

/* ========================================================= */
/*  Comment manager                                           */
/* ========================================================= */

function collectCurrentComments()
{
	var obj = {};
	try {
		for(var i = 0; i < localStorage.length; i++)
		{
			var k = localStorage.key(i);
			if(k && k.length > COMMENT_SUFFIX.length && k.slice(-COMMENT_SUFFIX.length) == COMMENT_SUFFIX)
			{
				obj[k.slice(0, -COMMENT_SUFFIX.length)] = localStorage.getItem(k);
			}
		}
	} catch(e) {}
	return obj;
}

function openCommentManager()
{
	$("#textCommentCode").val(JSON.stringify(collectCurrentComments(), null, 2));
	$("#commentStr").html("&emsp;");
	showPopup("window-container-comment");
}

function applyCommentText()
{
	var obj;
	try { obj = JSON.parse($("#textCommentCode").val()); } catch(e) { $("#commentStr").html("Invalid JSON."); return; }
	var n = 0;
	for(var k in obj)
	{
		if(!cardById[k]) continue;
		try {
			if(obj[k]) localStorage.setItem(k + COMMENT_SUFFIX, String(obj[k]));
			else localStorage.removeItem(k + COMMENT_SUFFIX);
			n++;
		} catch(e) {}
	}
	$("#commentStr").html(n + " comment(s) applied.");
}

function downloadCommentBlob()
{
	var content = JSON.stringify(collectCurrentComments(), null, 2);
	var blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', "xrossstars_comment.json");
	a.click();
}

function copyCommentClipboard()
{
	var t = document.querySelector('#textCommentCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#commentStr").html("Comment copied!");
}

function readSingleCommentFile(evt)
{
	var f = evt.target.files[0];
	if(!f) return;
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCommentCode").val(e.target.result);
		applyCommentText();
	};
	r.readAsText(f);
	$("#commentFileinput").val("");
}

function resetAllComments()
{
	if(!confirm("Delete ALL comments? This cannot be undone.")) return;
	var obj = collectCurrentComments();
	for(var k in obj)
	{
		try { localStorage.removeItem(k + COMMENT_SUFFIX); } catch(e) {}
	}
	$("#textCommentCode").val("{}");
	$("#commentStr").html("All comments were deleted.");
}

/* ========================================================= */
/*  Dark mode                                                 */
/* ========================================================= */

function updateDarkModeButton()
{
	var btn = document.getElementById('darkModeToggle');
	if(btn) btn.textContent = document.body.classList.contains('dark-mode') ? '☀ Light' : '🌙 Dark';
}

function swapImageForDarkMode(img, isDark)
{
	var src = img.getAttribute('src');
	if(!src || src.indexOf("img/") != 0) return;
	var pairs = [["empty.jpg", "empty_black.jpg"], ["cancel_icon.png", "cancel_icon_black.png"], ["larrow.png", "larrow_black.png"], ["rarrow.png", "rarrow_black.png"]];
	for(var i = 0; i < pairs.length; i++)
	{
		if(isDark && src == "img/" + pairs[i][0]) { img.setAttribute('src', "img/" + pairs[i][1]); return; }
		if(!isDark && src == "img/" + pairs[i][1]) { img.setAttribute('src', "img/" + pairs[i][0]); return; }
	}
}

function applyDarkModeImages()
{
	var isDark = document.body.classList.contains('dark-mode');
	var imgs = document.getElementsByTagName('img');
	for(var i = 0; i < imgs.length; i++) swapImageForDarkMode(imgs[i], isDark);
}

function toggleDarkMode()
{
	document.body.classList.toggle('dark-mode');
	var isDark = document.body.classList.contains('dark-mode');
	try { localStorage.setItem(DARK_KEY, isDark ? '1' : '0'); } catch(e) {}
	updateDarkModeButton();
	updateChartsTheme();
	applyDarkModeImages();
}

/* ========================================================= */
/*  About                                                     */
/* ========================================================= */

function showVersion()
{
	alert("Xross Stars Deck Builder（非官方）\n" +
		"(based on WIXOSS_deckeditor by ZZZ)\n\n" +
		"20261224 v1.01\n" +
		"1.新增リーダー所屬（CR／Neo-Porte／REJECT／VSPO!）的顯示與篩選\n\n" +
		"20261224 v1.00\n" +
		"1.First release.\n" +
		"2.收錄 BP01～BP05、ST01～ST04、AN01、プロモ 全 " + cardData.length + " 種卡片 / " + Object.keys(artToId).length + " 個版本（" + DATA_DATE + "）\n" +
		"3.search/index.html：手機版卡片搜尋＋組牌（可安裝成 App），牌組與本頁共用\n\n" +
		"卡片資料・卡圖: https://xross-stars.com/card\n" +
		"© Game & Co.\n");
}

/* ========================================================= */
/*  版本切換（同一張卡的不同系列／再錄／異圖）: ALT_ART          */
/* ========================================================= */
/* 牌組列是 cardData 的複本：ART 欄記版本卡號 (例: BP01-101)。
 * 張數限制以卡名計算；存檔／Deck Code 寫版本卡號，註解以原卡號存取。 */
function cardArts(card)
{
	return ALT_ART[card[ID]].map(function(a) { return {key: a[0], label: a[0] + " " + a[1] + (a[5] ? " " + a[5] : ""), src: artSrc(card, a, "m"), big: artSrc(card, a, "l")}; });
}

// 預覽大圖：記住預覽來自哪裡（牌組的話點大圖＝替換那一張）
var bigPicSource = "", bigPicZone = "", bigPicIdx = -1;

function onBigPicClick(x)
{
	if(!x || !x.alt) return;
	var c = cardById[x.alt];
	if(!c) return;
	if(bigPicSource == "deck" && bigPicZone)
	{
		var arr = zoneArr(bigPicZone);
		if(arr[bigPicIdx] && arr[bigPicIdx][ID] == c[ID]) { openArtPicker(c, {zone: bigPicZone, index: bigPicIdx}); return; }
	}
	if(cardArts(c).length <= 1) { addDeck(x); return; }
	openArtPicker(c, null);
}

function deckCopies(card)
{
	var out = [];
	ZONE_LIST.forEach(function(z) {
		curDeck[z].forEach(function(r, i) { if(r[ID] == card[ID]) out.push({zone: z, index: i}); });
	});
	return out;
}

function zoneArr(z) { return curDeck[z]; }

function artPickerTouch() { return !!(window.matchMedia && window.matchMedia('(hover: none)').matches); }

function openArtPicker(card, replace)
{
	closeArtPicker();
	var arts = cardArts(card);
	var copies = replace ? [] : deckCopies(card);
	var pmode = "add", target = 0;
	var current = replace ? deckCardId(zoneArr(replace.zone)[replace.index]) : card[ID];
	var touch = artPickerTouch();
	var ov = document.createElement("div");
	ov.id = "artPicker";
	ov.setAttribute("style", "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;padding:16px;box-sizing:border-box;");
	var html = '<div style="width:100%;max-width:1100px;display:flex;align-items:center;gap:12px;color:#fff;margin-bottom:10px;">' +
		'<b style="font-size:18px;flex:1;">' + escapeHtml(card[ID] + "　" + card[NAME]) + '　共 ' + arts.length + ' 個版本' + (replace ? '　<span style="color:#f0c040;">［替換卡圖］</span>' : '') + '</b>' +
		'<span id="artPickerMsg" style="color:#9f9;font-size:14px;"></span>' +
		'<button type="button" id="artPickerClose" style="font-size:16px;padding:4px 14px;cursor:pointer;">✕</button></div>' +
		'<div style="color:#ddd;font-size:13px;width:100%;max-width:1100px;margin-bottom:8px;">' +
		(replace ? '點選卡圖即替換牌組裡的這一張（只換這一張）。' : '點選卡圖即以該卡圖加入牌組（存檔記錄該版本的卡號）。' + (copies.length ? '牌組已有這張卡，可切換成「替換」。' : '')) +
		'點背景或按 Esc 關閉。</div>' +
		(copies.length ? '<div id="artPickerMode" style="width:100%;max-width:1100px;color:#fff;font-size:14px;margin-bottom:8px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;"></div>' : '') +
		'<div id="artPickerGrid" style="width:100%;max-width:1100px;flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(' + (touch ? 110 : 160) + 'px,1fr));gap:10px;align-content:start;">';
	arts.forEach(function(a) {
		html += '<div class="artPickerItem" data-art="' + escapeHtml(a.key) + '" data-big="' + escapeHtml(a.big) + '" style="cursor:pointer;background:#222;border-radius:8px;padding:6px;text-align:center;' + (a.key == current ? 'outline:3px solid #f0c040;' : '') + '">' +
			'<img loading="lazy" src="' + escapeHtml(a.src) + '" alt="" style="width:100%;border-radius:6px;display:block;border:none;">' +
			'<div style="color:#fff;font-size:13px;margin-top:4px;">' + escapeHtml(a.label) + (a.key == current ? '（目前）' : '') + '</div></div>';
	});
	html += '</div><img id="artPickerZoom" alt="" style="position:fixed;display:none;pointer-events:none;z-index:10000;width:400px;max-width:45vw;max-height:90vh;object-fit:contain;border-radius:14px;box-shadow:0 6px 30px rgba(0,0,0,.8);background:#111;">';
	ov.innerHTML = html;
	document.body.appendChild(ov);

	var modeBar = document.getElementById("artPickerMode");
	function renderMode()
	{
		if(!modeBar) return;
		var btn = function(m, label) { return '<button type="button" data-pmode="' + m + '" style="padding:5px 12px;border-radius:999px;cursor:pointer;border:1px solid #f0c040;' + (pmode == m ? 'background:#f0c040;color:#000;font-weight:bold;' : 'background:transparent;color:#f0c040;') + '">' + label + '</button>'; };
		var h = btn("add", "加入一張") + btn("rep", "替換牌組裡的一張（" + copies.length + " 張）");
		if(pmode == "rep")
		{
			h += '<span style="margin-left:6px;color:#ddd;">要換哪一張：</span>';
			copies.forEach(function(cp, n) {
				var row = zoneArr(cp.zone)[cp.index];
				h += '<span data-copy="' + n + '" style="cursor:pointer;display:inline-flex;flex-direction:column;align-items:center;font-size:11px;color:#fff;padding:2px;border-radius:6px;' + (n == target ? 'outline:3px solid #f0c040;' : 'outline:1px solid #555;') + '">' +
					'<img src="' + escapeHtml(cardImgSrc(row)) + '" alt="" style="height:64px;border-radius:4px;">' + escapeHtml(deckCardId(row)) + '</span>';
			});
		}
		modeBar.innerHTML = h;
	}
	renderMode();

	var zoom = document.getElementById("artPickerZoom");
	function placeZoom(e)
	{
		var w = zoom.offsetWidth || 400, h = zoom.offsetHeight || 560, gap = 24;
		var x = e.clientX + gap, y = e.clientY - h / 2;
		if(x + w > window.innerWidth - 8) x = e.clientX - gap - w;
		if(x < 8) x = 8;
		y = Math.max(8, Math.min(y, window.innerHeight - h - 8));
		zoom.style.left = x + "px"; zoom.style.top = y + "px";
	}
	ov.addEventListener("mouseover", function(e) {
		if(touch) return;
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) { zoom.style.display = "none"; return; }
		var src = item.getAttribute("data-big");
		if(zoom.getAttribute("src") != src) zoom.setAttribute("src", src);
		zoom.style.display = "block";
		placeZoom(e);
	});
	ov.addEventListener("mousemove", function(e) { if(zoom.style.display == "block") placeZoom(e); });
	ov.addEventListener("mouseleave", function() { zoom.style.display = "none"; });

	ov.addEventListener("click", function(e) {
		if(e.target === ov || e.target.id == "artPickerClose") { closeArtPicker(); return; }
		var pm = e.target.closest ? e.target.closest("[data-pmode]") : null;
		if(pm) { pmode = pm.getAttribute("data-pmode"); renderMode(); return; }
		var cpEl = e.target.closest ? e.target.closest("[data-copy]") : null;
		if(cpEl) { target = +cpEl.getAttribute("data-copy"); renderMode(); return; }
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) return;
		var key = item.getAttribute("data-art");
		var msg = document.getElementById("artPickerMsg");
		if(replace)
		{
			zoneArr(replace.zone)[replace.index] = withArt(card, key);
			showAlldeck();
			closeArtPicker();
			return;
		}
		if(pmode == "rep" && copies[target])
		{
			zoneArr(copies[target].zone)[copies[target].index] = withArt(card, key);
			showAlldeck();
			copies = deckCopies(card);
			if(target >= copies.length) target = 0;
			renderMode();
			if(msg) msg.textContent = "已替換成：" + key;
			return;
		}
		var before = deckSize(curDeck);
		pendingArtKey = key;
		try { addDeck({alt: card[ID]}); } finally { pendingArtKey = null; }
		if(deckSize(curDeck) > before)
		{
			if(msg) msg.textContent = "已加入：" + key;
			if(!modeBar) { closeArtPicker(); openArtPicker(card, null); var m2 = document.getElementById("artPickerMsg"); if(m2) m2.textContent = "已加入：" + key; }
			else { copies = deckCopies(card); renderMode(); }
		}
		else if(copies.length)
		{
			pmode = "rep"; renderMode();
			if(msg) msg.textContent = "無法再加入，已切換成「替換」：選要換的那張，再點卡圖";
		}
	});
	document.addEventListener("keydown", artPickerKey);
}

var pendingArtKey = null;

function artPickerKey(e) { if(e.key == "Escape") closeArtPicker(); }

function closeArtPicker()
{
	var ov = document.getElementById("artPicker");
	if(ov) ov.parentNode.removeChild(ov);
	document.removeEventListener("keydown", artPickerKey);
}
