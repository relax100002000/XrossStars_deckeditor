/* Xross Stars 卡片搜尋 — 統一規則：沒選＝不限制、選了＝只要這些；同組 OR、跨組 AND
 * 卡圖、構築規則、Deck Code 解析與 index.html 共用 ../js/common.js */
'use strict';
(function(){
var THEME_KEY = 'xstarssearch_theme', PAGE_SIZE = 30, CMT = '_XSTARScomment';
var results = [], shown = 0, currentIdx = -1;
function el(id){ return document.getElementById(id); }
function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function norm(s){ return String(s).normalize('NFKC').replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').toUpperCase(); }
function thumb(c){ return cardImgSrc(c, 'm'); }

/* ===== 每張卡預先算好各條件組的值 ===== */
// 搜尋語法可用的中文／英文別名
var ZH = {'赤':'紅 RED R', '青':'藍 BLUE B', '黄':'黃 YELLOW Y', '緑':'綠 GREEN G', '無':'NONE COLORLESS',
	'リーダー':'LEADER 隊長', 'アタック':'ATTACK 攻擊', 'メモリア':'MEMORIA 回憶', 'タクティクス':'TACTICS 戰術', 'PPチケット':'TICKET', 'PPカード':'PP',
	'リーダー専用':'專用 EXCLUSIVE', '色3体以上':'COLOR', 'ニュートラル':'NEUTRAL 中立', '装備':'裝備 EQUIP', '消費':'CONSUME'};
function n0(v){ var n = parseInt(v, 10); return isNaN(n) ? null : n; }
var CARDS = cardData.map(function(c, i){
	var sets = [], kind = kindOf(c), lead = leaderOf(c);
	ALT_ART[c[ID]].forEach(function(a){ var s = setOf(a[0]); if(sets.indexOf(s) == -1) sets.push(s); });
	return {
		c: c, idx: i,
		v: {
			use: [],
			type: [c[TYPE]],
			color: [c[COLOR]],
			cost: c[COST] === '' ? [] : [c[COST]],
			kind: kind ? [kind] : [],
			tt: c[TT] ? [c[TT]] : [],
			hp: c[HP] ? [c[HP]] : [],
			leader: lead ? [lead] : [],
			team: teamsOf(c),
			set: sets
		},
		costN: n0(c[COST]), hpN: n0(c[HP]),
		hay: {}
	};
});

/* ===== 條件組定義 ===== */
var labelColor = {}; COLOR_LIST.forEach(function(k){ labelColor[k] = '<i class="color-chip" style="background:' + COLOR_HEX[k] + '"></i>' + k; });
var LEADERS = cardData.filter(function(c){ return c[TYPE] == 'リーダー'; }).sort(function(a, b){ return a[KANA].localeCompare(b[KANA], 'ja'); }).map(function(c){ return c[NAME]; });

var FACETS = [
	{key:'use', label:'牌組', values:['1'], text:'可放入', labelOf:function(){ return '只顯示目前リーダー可放入的卡'; }},
	{key:'type', label:'種類', values: TYPE_LIST},
	{key:'color', label:'顏色', values: COLOR_LIST, labelHtml: labelColor},
	{key:'cost', label:'コスト', values: COST_LIST},
	{key:'kind', label:'構築分類', values: KIND_LIST},
	{key:'tt', label:'タクティクス', values:['装備','消費']},
	{key:'hp', label:'体力', values:['100','110']},
	{key:'team', label:'所屬（リーダーと専用カード）', values: TEAM_LIST.concat([NO_TEAM])},
	{key:'leader', label:'リーダーと専用カード', values: LEADERS, scroll:true},
	{key:'set', label:'商品', values: SET_LIST.map(function(s){ return s[0]; }), scroll:true, labelOf:function(v){ return esc(setLabel(v)); }}
];
/* ===== 稀有度（只在搜尋頁）：沒勾＝每張卡只顯示最低版本（同原本）；勾了＝搜尋結果改列出所選稀有度的各個版本（異圖各自一格） ===== */
function variantsOf(c){
	return ALT_ART[c[ID]].map(function(a){ return {art: a[0], rarity: a[1]}; });
}
var RARITY_ORDER = RARITY_LIST;
CARDS.forEach(function(x){
	x.vars = variantsOf(x.c).filter(function(r){ return r; });
	if(x.vars.length) x.vars[0].base = true;
	x.v.rarity = [];
	x.vars.forEach(function(r){ if(r.rarity && x.v.rarity.indexOf(r.rarity) == -1) x.v.rarity.push(r.rarity); });
});
(function(){
	var all = []; CARDS.forEach(function(x){ x.v.rarity.forEach(function(v){ if(all.indexOf(v) == -1) all.push(v); }); });   // 這個檔沒有 ordered()／allValues()，在這裡自己算
	var vals = RARITY_ORDER.filter(function(v){ return all.indexOf(v) != -1; }).concat(all.filter(function(v){ return RARITY_ORDER.indexOf(v) == -1; }));
	var f = {key:'rarity', label:'稀有度', values: vals, scroll: vals.length > 12};
	var at = FACETS.map(function(f){ return f.key; }).indexOf("set");
	if(at >= 0) FACETS.splice(at, 0, f); else FACETS.push(f);
})();
function variantRow(c, r){
	if(r.art) return withArt(c, r.art);   // 版本記在 ART 欄（卡號欄維持原卡號），卡圖與卡號都跟著版本
	var row = c.slice();
	if(r.id) row[ID] = r.id;   // 有獨立卡號的異圖用自己的卡號；沒有的維持原卡號、只換卡圖
	if(r.src != null) row[SRC] = r.src;
	if(typeof RARE !== 'undefined') row[RARE] = r.rarity;
	if(typeof RARITY !== 'undefined') row[RARITY] = r.rarity;
	row.baseId = c[ID];
	return row;
}
function expandRarity(out){
	var sel = state.sel.rarity;
	if(!sel || !sel.length) return out;
	var res = [];
	out.forEach(function(x){
		x.vars.forEach(function(r){
			if(sel.indexOf(r.rarity) == -1) return;
			res.push(r.base ? x : Object.assign({}, x, {c: variantRow(x.c, r), variant: true}));
		});
	});
	return res;
}
var MODE_HINT = {any:'任一：具有任一個所選項目即可。', all:'全部：所選項目都要有，可以多出其他項目。', exact:'完全一致：剛好就是所選項目，不能多也不能少。'};
function facet(key){ return FACETS.filter(function(f){ return f.key == key; })[0]; }
function visible(f){ return !f.show || f.show(); }

/* ===== 狀態（同步到網址） ===== */
var state = {q:'', sel:{}, mode:{}, range:{}, sort:'id', dir:1};
FACETS.forEach(function(f){ if(!f.range) state.sel[f.key] = []; if(f.modal) state.mode[f.key] = 'any'; });

function toURL(){
	var p = new URLSearchParams();
	if(state.q) p.set('q', state.q);
	FACETS.forEach(function(f){
		if(f.range){ var r = state.range[f.key]; if(r[0] != null || r[1] != null) p.set(f.key, (r[0] != null ? r[0] : '') + '~' + (r[1] != null ? r[1] : '')); }
		else if(state.sel[f.key].length) p.set(f.key, state.sel[f.key].join(','));
	});
	FACETS.forEach(function(f){ if(f.modal && state.mode[f.key] != 'any') p.set(f.modal, state.mode[f.key]); });
	if(state.sort != 'id') p.set('sort', state.sort);
	if(state.dir < 0) p.set('dir', 'desc');
	var s = p.toString();
	history.replaceState(history.state, '', location.pathname + (s ? '?' + s : ''));
}
function fromURL(){
	var p = new URLSearchParams(location.search);
	state.q = p.get('q') || '';
	FACETS.forEach(function(f){
		var v = p.get(f.key); if(!v) return;
		if(f.range){ var m = v.split('~'); state.range[f.key] = [m[0] ? +m[0] : null, m[1] ? +m[1] : null]; }
		else state.sel[f.key] = v.split(',').filter(function(x){ return f.values.indexOf(x) != -1; });
	});
	FACETS.forEach(function(f){ if(f.modal){ var mv = p.get(f.modal); state.mode[f.key] = (mv == 'all' || mv == 'exact') ? mv : 'any'; } });
	state.sort = p.get('sort') || 'id';
	state.dir = p.get('dir') == 'desc' ? -1 : 1;
}

/* ===== 關鍵字＋語法（類 Scryfall） =====
 * 一般字：空格＝且、-字＝排除、"片語"
 * 欄位：名:/n:  文:/o:  ID:  註:  繪:/a:
 * c:顏色 t:種類 k:構築分類 l:リーダー（本人＋專用卡） team:所屬 s:商品代碼 is:標記（顏色、種類也可用中文、英文）
 * 數值 cost / hp：= : > >= < <= !=
 */
var FIELD_ALIAS = {'名':'name','NAME':'name','N':'name','文':'text','TEXT':'text','O':'text','ID':'id','註':'memo','MEMO':'memo','繪':'art','A':'art'};
var KEY_ALIAS = {'COST':'costN','コスト':'costN','費用':'costN','HP':'hpN','体力':'hpN',
	'C':'color','COLOR':'color','色':'color','顏色':'color','T':'type','TYPE':'type','種類':'type','K':'kind','KIND':'kind','分類':'kind',
	'L':'leader','LEADER':'leader','リーダー':'leader','TEAM':'team','所屬':'team','所属':'team','S':'set','SET':'set','商品':'set','IS':'is'};
var NUM_KEYS = ['costN', 'hpN'];
function numCompare(op, v, n){
	if(v == null || isNaN(v)) return false;
	if(op == ':' || op == '=') return v == n;
	if(op == '!=') return v != n;
	if(op == '>') return v > n; if(op == '>=') return v >= n;
	if(op == '<') return v < n; if(op == '<=') return v <= n;
	return false;
}
function likes(v, w, exact){ return (exact ? norm(v) == w : norm(v).indexOf(w) != -1) || (ZH[v] && (' ' + ZH[v] + ' ').indexOf(' ' + w + ' ') != -1); }
function buildSyntax(key, op, val){
	var k = KEY_ALIAS[norm(key)];
	if(!k) return null;
	var w = norm(val);
	if(NUM_KEYS.indexOf(k) != -1){
		var n = +val; if(isNaN(n) || val === '') return null;
		return function(x){ return numCompare(op, x[k], n); };
	}
	if(op != ':' && op != '=' && op != '!=') return null;
	var test;
	if(k == 'set') test = function(x){ return x.v.set.some(function(s){ return s == w; }); };
	else if(k == 'is'){
		if(w == 'ACE') test = function(x){ return !!x.c[ACE]; };
		else if(w == 'BAN') test = function(x){ return isBanned(x.c); };
		else if(w == 'EXCLUSIVE' || w == '専用' || w == '專用') test = function(x){ return kindOf(x.c) == 'リーダー専用'; };
		else if(w == 'NEUTRAL') test = function(x){ return kindOf(x.c) == 'ニュートラル'; };
		else if(w == 'ECHO') test = function(x){ return /^エコー/m.test(x.c[TEXT]); };
		else return null;
	}
	else {
		var whole = k != 'leader';
		test = function(x){ return x.v[k].some(function(s){ return likes(s, w, whole); }); };
	}
	return op == '!=' ? function(x){ return !test(x); } : test;
}
function parseQuery(q){
	var out = [], re = /(-?)(?:"([^"]*)"|((?:[^\s"]|"[^"]*")+))/g, m;
	q = String(q).replace(/[“”]/g, '"');
	while((m = re.exec(q))){
		var neg = m[1] == '-';
		if(m[2] != null){ var ph = norm(m[2]); if(ph) out.push({neg: neg, field: null, word: ph}); continue; }
		var tok = m[3];
		var sm = tok.match(/^([^\s:：=<>!]+)(>=|<=|!=|=|:|：|>|<)(.+)$/);
		if(sm){
			var op = sm[2] == '：' ? ':' : sm[2], val = sm[3].replace(/^"|"$/g, '');
			var test = buildSyntax(sm[1], op, val);
			if(test){ out.push({neg: neg, test: test}); continue; }
			var field = (op == ':') ? FIELD_ALIAS[norm(sm[1])] : null;
			if(field){ out.push({neg: neg, field: field, word: norm(val)}); continue; }
		}
		var word = norm(tok);
		if(word) out.push({neg: neg, field: null, word: word});
	}
	return out;
}
function plain(t){ return t.replace(/\n/g, ' '); }
function hay(x, field, comments){
	var c = x.c;
	if(field == 'name') return norm(c[NAME] + ' ' + c[KANA] + ' ' + ALT_ART[c[ID]].map(function(a){ return a[5]; }).join(' '));
	if(field == 'id') return norm(ALT_ART[c[ID]].map(function(a){ return a[0]; }).join(' '));
	if(field == 'art') return norm(ALT_ART[c[ID]].map(function(a){ return a[2]; }).join(' '));
	if(field == 'memo') return norm(comments[c[ID]] || '');
	if(field == 'text') return x.hay.t || (x.hay.t = norm(plain(c[TEXT])));
	if(!x.hay.a){
		x.hay.a = norm([c[NAME], c[KANA], c[TYPE], c[COLOR], kindOf(c), c[TT], ruleText(c), teamsOf(c).join(' '), plain(c[TEXT]), ALT_ART[c[ID]].map(function(a){ return a[0] + ' ' + a[2] + ' ' + a[5]; }).join(' ')].join('\u0001'));
	}
	return x.hay.a + '\u0001' + norm(comments[c[ID]] || '');
}
function textPass(x, terms, comments){
	for(var i = 0; i < terms.length; i++){
		var t = terms[i], hit;
		if(t.test) hit = t.test(x);
		else hit = hay(x, t.field, comments).indexOf(t.word) != -1;
		if(hit == t.neg) return false;
	}
	return true;
}

/* ===== 篩選（含各選項的張數） ===== */
function facetPass(f, x){
	if(f.range){
		var r = state.range[f.key], v = x[f.key];
		if(r[0] == null && r[1] == null) return true;
		if(v == null) return false;
		return (r[0] == null || v >= r[0]) && (r[1] == null || v <= r[1]);
	}
	var sel = state.sel[f.key];
	if(!sel.length) return true;
	var vals = x.v[f.key];
	if(f.modal && state.mode[f.key] == 'all') return sel.every(function(s){ return vals.indexOf(s) != -1; });
	if(f.modal && state.mode[f.key] == 'exact') return vals.length == sel.length && sel.every(function(s){ return vals.indexOf(s) != -1; });
	return sel.some(function(s){ return vals.indexOf(s) != -1; });
}
function isActive(f){
	if(!visible(f)) return false;
	if(f.range){ var r = state.range[f.key]; return r[0] != null || r[1] != null; }
	return state.sel[f.key].length > 0;
}
var counts = {};
function compute(){
	var terms = parseQuery(state.q), comments = {};
	if(terms.length){ for(var k = 0; k < localStorage.length; k++){ var key = localStorage.key(k); if(key && key.slice(-CMT.length) == CMT) comments[key.slice(0, -CMT.length)] = localStorage.getItem(key) || ''; } }
	var rows = rowDeck();
	CARDS.forEach(function(x){ x.v.use = isUsable(x.c, rows) ? ['1'] : []; });
	var act = FACETS.filter(isActive), out = [];
	counts = {}; FACETS.forEach(function(f){ counts[f.key] = {}; });
	function add(f, x){ if(f.range) return; x.v[f.key].forEach(function(v){ counts[f.key][v] = (counts[f.key][v] || 0) + 1; }); }
	CARDS.forEach(function(x){
		if(terms.length && !textPass(x, terms, comments)) return;
		var fails = [];
		for(var i = 0; i < act.length && fails.length < 2; i++) if(!facetPass(act[i], x)) fails.push(act[i]);
		if(!fails.length){ out.push(x); FACETS.forEach(function(f){ add(f, x); }); }
		else if(fails.length == 1) add(fails[0], x);
	});
	var s = state.sort, d = state.dir;
	if(s != 'id' || d < 0){
		var key = {id:function(x){ return x.idx; }, cost:function(x){ return x.costN; }, kana:function(x){ return x.c[KANA]; }, type:function(x){ return typeIdx(x.c) * 100 + colorIdx(x.c) * 10 + numOf(x.c, COST); }, color:function(x){ return colorIdx(x.c) * 100 + typeIdx(x.c) * 10 + numOf(x.c, COST); }}[s];
		out.sort(function(a, b){
			var va = key(a), vb = key(b);
			if(va == null && vb == null) return a.idx - b.idx;
			if(va == null) return 1; if(vb == null) return -1;
			var r = typeof va == 'string' ? va.localeCompare(vb, 'ja') : (va == vb ? 0 : va < vb ? -1 : 1);
			return r ? r * d : a.idx - b.idx;
		});
	}
	return expandRarity(out);
}

/* ===== 畫面 ===== */
function chipHtml(f, v){
	var on = state.sel[f.key].indexOf(v) != -1, n = counts[f.key][v] || 0;
	var label = f.labelHtml && f.labelHtml[v] ? f.labelHtml[v] : f.labelOf ? f.labelOf(v) : esc(v);
	var cls = 'chip' + (f.colorMode ? '' : '') + (!n && !on ? ' zero' : '');
	return '<label class="' + cls + '"><input type="checkbox" data-f="' + f.key + '" value="' + esc(v) + '"' + (on ? ' checked' : '') + '><span>' + label + ' <span class="n">' + n + '</span></span></label>';
}
function renderFacets(){
	var scrolls = {}; document.querySelectorAll('#facets .chips.scroll').forEach(function(e){ scrolls[e.dataset.f] = e.scrollTop; });
	var html = '<div class="helpbox">每一組：<b>沒選＝不限制</b>，選了＝只要這些。同組任一符合，不同組要同時符合。數字＝符合其他條件、且具有該選項的張數（0 的選項會變淡）。<br>' +
		'<details><summary><b>搜尋框語法</b>（可和下方條件一起用）</summary>' +
		'空格＝且，<code>-字</code>＝排除，<code>"…"</code>＝片語；<code>名:</code> <code>文:</code> <code>ID:</code> <code>註:</code> 指定欄位<br>' +
		'<code>c:</code>顏色　<code>t:</code>種類　<code>k:</code>構築分類　<code>l:</code>リーダー（本人＋專用卡）　<code>team:</code>所屬　<code>s:</code>商品代碼　<code>a:</code>繪師（顏色・種類也可用中文或英文）<br>' +
		'例：<code>c:紅 t:アタック cost<=1</code>　<code>l:Ras</code>　<code>is:ace 回復</code>　<code>t:リーダー hp:110</code><br>' +
		'<b>數值</b> <code>cost</code> <code>hp</code>：<code>= > >= < <= !=</code><br>' +
		'<b>標記</b> <code>is:ace</code> <code>is:exclusive</code>（リーダー専用）<code>is:neutral</code> <code>is:echo</code>（エコー）<code>is:ban</code>（前面加 <code>-</code> 為否定）</details></div>';
	FACETS.forEach(function(f){
		if(!visible(f)) return;
		var sub = f.ctx ? '<span class="sub">（' + f.ctx + '）</span>' : '';
		var clr = isActive(f) ? '<button data-clear="' + f.key + '">清除</button>' : '';
		html += '<div class="fgroup' + (f.ctx ? ' ctx' : '') + '"><div class="hd"><h3>' + f.label + sub + '</h3>' + clr + '</div>';
		if(f.range){
			var r = state.range[f.key];
			html += '<div class="range"><input type="number" inputmode="numeric" data-r="' + f.key + '" data-i="0" placeholder="最小" value="' + (r[0] != null ? r[0] : '') + '">〜' +
				'<input type="number" inputmode="numeric" data-r="' + f.key + '" data-i="1" placeholder="最大" value="' + (r[1] != null ? r[1] : '') + '"></div>';
		} else {
			html += '<div class="chips' + (f.scroll ? ' scroll' : '') + '" data-f="' + f.key + '">' + f.values.map(function(v){ return chipHtml(f, v); }).join('') + '</div>';
			if(f.modal){ var md = state.mode[f.key]; html += '<div class="coloropts"><div class="seg small"><span class="seglabel">比對</span><button data-mf="' + f.key + '" data-mode="any" class="' + (md == 'any' ? 'on' : '') + '">任一</button><button data-mf="' + f.key + '" data-mode="all" class="' + (md == 'all' ? 'on' : '') + '">全部</button><button data-mf="' + f.key + '" data-mode="exact" class="' + (md == 'exact' ? 'on' : '') + '">完全一致</button></div></div>' + '<div class="note">' + MODE_HINT[md] + '</div>'; }
		}
		html += '</div>';
	});
	el('facets').innerHTML = html;
	document.querySelectorAll('#facets .chips.scroll').forEach(function(e){ if(scrolls[e.dataset.f]) e.scrollTop = scrolls[e.dataset.f]; });
}
function renderActive(){
	var html = '', n = 0;
	FACETS.forEach(function(f){
		if(!isActive(f)) return;
		var txt;
		if(f.range){ var r = state.range[f.key]; txt = (r[0] != null ? r[0] : '') + '〜' + (r[1] != null ? r[1] : ''); }
		else { var md = f.modal ? state.mode[f.key] : 'any'; txt = f.text ? f.text : state.sel[f.key].map(esc).join(md == 'any' ? '／' : '＋') + (md == 'exact' ? ' のみ' : ''); }
		html += '<button class="achip" data-rm="' + f.key + '"><i>' + f.label + '</i><b>' + txt + '</b><span class="x">✕</span></button>'; n++;
	});
	if(n > 1) html += '<button class="achip clearall" id="chipClearAll">全部清除</button>';
	el('activeChips').innerHTML = html;
	var b = el('filterBadge'); b.hidden = !n; b.textContent = n;
}
function cardTile(x, i){
	var c = x.c, h = isHoriz(c) ? ' horiz' : '';
	var dn = deckCopies(c), ban = isBanned(c) ? ' banned' : (LIMIT[c[ID]] !== undefined ? ' restricted' : '');
	return '<button class="card" data-idx="' + i + '"><div class="imgwrap' + h + ban + '"><img loading="lazy" decoding="async" src="' + esc(thumb(c)) + '" alt="">' + (dn ? '<span class="inDeck">×' + dn + '</span>' : '') + '</div>' +
		'<div class="cap"><div class="cid">' + esc(deckCardId(c)) + '</div><div class="cname">' + esc(artRow(c)[5] || c[NAME]) + '</div></div></button>';
}
var RES = [];
function renderMore(){
	if(shown >= results.length) return;
	var end = Math.min(shown + PAGE_SIZE, results.length), html = '';
	for(var i = shown; i < end; i++) html += cardTile(RES[i], i);
	el('grid').insertAdjacentHTML('beforeend', html);
	shown = end;
}
function run(keepScroll){
	RES = compute();
	results = RES.map(function(x){ return x.c; });
	shown = 0;
	el('grid').innerHTML = results.length ? '' : '<div class="empty">沒有符合條件的卡片</div>';
	renderMore();
	el('count').textContent = results.length + ' / ' + CARDS.length + ' 張';
	el('count2').textContent = results.length;
	el('sort').value = state.sort; el('dir').textContent = state.dir > 0 ? '↑' : '↓';
	renderActive();
	if(el('filterSheet').classList.contains('open')) renderFacets();
	toURL();
	if(!keepScroll) window.scrollTo(0, 0);
}
var timer = null;
function runLater(){ clearTimeout(timer); timer = setTimeout(run, 200); }

function clearFacet(key){ var f = facet(key); if(f.range) state.range[key] = [null, null]; else state.sel[key] = []; if(f.modal) state.mode[key] = 'any'; }
function clearAll(){ FACETS.forEach(function(f){ clearFacet(f.key); }); }

/* ===== 事件 ===== */
el('facets').addEventListener('change', function(e){
	var t = e.target;
	if(t.dataset.f){
		var s = state.sel[t.dataset.f], i = s.indexOf(t.value);
		if(t.checked && i == -1) s.push(t.value);
		if(!t.checked && i != -1) s.splice(i, 1);
		var f = facet(t.dataset.f); s.sort(function(a, b){ return f.values.indexOf(a) - f.values.indexOf(b); });
		run(true);
	} else if(t.dataset.r){
		state.range[t.dataset.r][+t.dataset.i] = t.value === '' ? null : +t.value;
		run(true);
	}
});
el('facets').addEventListener('click', function(e){
	var m = e.target.closest('[data-mode]'), c = e.target.closest('[data-clear]');
	if(m){ state.mode[m.dataset.mf] = m.dataset.mode; run(true); }
	if(c){ clearFacet(c.dataset.clear); run(true); }
});
el('activeChips').addEventListener('click', function(e){
	var b = e.target.closest('.achip'); if(!b) return;
	if(b.id == 'chipClearAll') clearAll(); else clearFacet(b.dataset.rm);
	run();
});
el('clearAll').addEventListener('click', function(){ clearAll(); run(true); });
el('q').addEventListener('input', function(){ state.q = this.value; el('searchbox').classList.toggle('has', !!this.value); runLater(); });
el('q').addEventListener('keydown', function(e){ if(e.key == 'Enter'){ this.blur(); run(); } });
el('clearText').addEventListener('click', function(){ el('q').value = state.q = ''; el('searchbox').classList.remove('has'); run(); });
el('sort').addEventListener('change', function(){ state.sort = this.value; state.dir = 1; run(); });
el('dir').addEventListener('click', function(){ state.dir = -state.dir; run(); });
el('shareBtn').addEventListener('click', function(){
	var b = this;
	(navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(function(){ b.textContent = '✓'; }, function(){ prompt('網址', location.href); }).then(function(){ setTimeout(function(){ b.textContent = '🔗'; }, 1200); });
});
el('filterBtn').addEventListener('click', function(){ renderFacets(); openSheet('filterSheet'); });
new IntersectionObserver(function(en){ if(en[0].isIntersecting) renderMore(); }, {rootMargin: '800px'}).observe(el('sentinel'));

var openStack = [];
function openSheet(id){ var s = el(id); if(!s.classList.contains('open')){ s.classList.add('open'); openStack.push(id); history.pushState({sheet: id}, '', location.href); document.body.style.overflow = 'hidden'; } }
function closeTop(){ var id = openStack.pop(); if(id) el(id).classList.remove('open'); if(!openStack.length) document.body.style.overflow = ''; }
window.addEventListener('popstate', closeTop);
document.querySelectorAll('[data-close]').forEach(function(b){ b.addEventListener('click', function(){ if(openStack.length) history.back(); }); });

function applyTheme(){ var t = localStorage.getItem(THEME_KEY); if(t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
el('themeBtn').addEventListener('click', function(){
	var dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme == 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
	localStorage.setItem(THEME_KEY, dark ? 'light' : 'dark'); applyTheme();
});

/* ===== 詳情 ===== */
function infoTable(c){
	var rows = [];
	function r(label, val){ if(val !== '' && val != null) rows.push('<tr><th>' + label + '</th><td>' + val + '</td></tr>'); }
	function chip(hex, t){ return '<i class="color-chip" style="background:' + hex + '"></i>' + esc(t); }
	var art = artRow(c), lead = leaderOf(c);
	r('卡號', esc(art[0]) + '　' + art[1]);
	r('卡名', '<b>' + esc(art[5] || c[NAME]) + '</b><br><small>' + esc(c[KANA]) + '</small>');
	r('種類', esc(c[TYPE]) + (c[TT] ? '（' + c[TT] + '）' : '') + (c[ACE] ? '　<i class="tk" style="background:#b8860b">ACE</i>' : ''));
	if(c[COLOR] != '無') r('顏色', chip(COLOR_HEX[c[COLOR]], c[COLOR]));
	if(c[TYPE] == 'リーダー') r('所屬', esc(teamsOf(c).join('・')));
	r('コスト', esc(c[COST]));
	if(c[HP]) r('体力/攻撃力', c[HP] + ' / ' + c[ATK] + '　→　覚醒 ' + c[AHP] + ' / ' + c[AATK]);
	r('ビルドルール', esc(ruleText(c)));
	if(LIMIT[c[ID]] !== undefined) r('制限', LIMIT[c[ID]] ? 'Limited：最多 ' + LIMIT[c[ID]] + ' 張' : '<b style="color:#e53935">BAN：不能放入牌組</b>');
	if(pairsOf(c).length) r('BANペア', '不能和' + esc(pairText(c)) + '同時放入牌組');
	if(lead) r(c[TYPE] == 'リーダー' ? '專用卡' : 'リーダー', '<button class="btn" id="unitBtn">列出《' + esc(lead) + '》與專用卡 ›</button>');
	if(c[TEXT]) rows.push('<tr><td colspan="2">' + formatText(c[TEXT]) + '</td></tr>');
	return '<table class="info">' + rows.join('') + '</table>';
}
/* 同一張卡的各版本（再錄／異圖）：key = 版本卡號 */
function artsOf(c){
	return ALT_ART[c[ID]].map(function(a){ return {key: a[0], label: a[0] + ' ' + a[1], src: cardImgSrc(withArt(c, a[0]), 'm')}; });
}
var awake = false;   // 詳細頁目前顯示覚醒面
function fullSrc(c, key){ return cardImgSrc(withArt(c, key), 'l', awake); }
// idx = -1：卡片不在目前搜尋結果中 (從牌組開啟)
function showDetail(idx, card){
	currentIdx = idx; awake = false;
	var d = card || results[idx], arts = artsOf(d);
	detailCard = d;
	el('detailTitle').textContent = deckCardId(d);
	var cm = localStorage.getItem(d[ID] + CMT) || '';
	el('detailBody').innerHTML =
		'<div class="navrow"><button class="btn" id="prevCard"' + (idx <= 0 ? ' disabled' : '') + '>‹ 上一張</button>' +
		'<span class="note">' + (idx < 0 ? '不在搜尋結果中' : (idx + 1) + ' / ' + results.length) + '</span>' +
		'<button class="btn" id="nextCard"' + (idx < 0 || idx >= results.length - 1 ? ' disabled' : '') + '>下一張 ›</button></div>' +
		'<img class="detail-img" id="detailImg" src="' + esc(fullSrc(d, deckCardId(d))) + '" alt="' + esc(d[ID]) + '">' +
		(artRow(d)[4] ? '<button class="btn" id="awakeBtn" style="width:100%;margin:0 0 12px">↻ 看覚醒面</button>' : '') +
		altArtBlock(arts, deckCardId(d)) +
		deckRowHtml() +
		infoTable(d) +
		'<div class="comment"><h3>註解（與 deckeditor 共用，可被關鍵字搜尋）</h3><textarea id="comment">' + esc(cm) + '</textarea>' +
		'<button class="btn" id="saveComment">更新</button></div>';
	el('detailBody').scrollTop = 0;
	wireDetailDeck(d);
	wireAltArt(d, arts);
	el('prevCard').onclick = function(){ if(idx > 0) showDetail(idx - 1); };
	el('nextCard').onclick = function(){ if(idx < results.length - 1) showDetail(idx + 1); };
	if(el('awakeBtn')) el('awakeBtn').onclick = function(){
		awake = !awake;
		this.textContent = awake ? '↻ 看通常面' : '↻ 看覚醒面';
		el('detailImg').src = fullSrc(d, detailArt || deckCardId(d));
	};
	if(el('unitBtn')) el('unitBtn').onclick = function(){
		clearAll();
		state.q = ''; state.sel.leader = [leaderOf(d)]; state.sort = 'type'; state.dir = 1;
		el('q').value = ''; el('searchbox').classList.remove('has');
		if(openStack.length) history.back();
		run();
	};
	el('saveComment').onclick = function(){
		var v = el('comment').value;
		if(v != '') localStorage.setItem(d[ID] + CMT, v); else localStorage.removeItem(d[ID] + CMT);
		this.textContent = '已儲存 ✓'; var b = this; setTimeout(function(){ b.textContent = '更新'; }, 1200);
	};
	openSheet('detailSheet');
}
function altArtBlock(arts, curKey){
	if(arts.length <= 1) return '';
	return '<div class="altart"><button class="btn" id="altArtBtn">🖼 看所有版本（' + arts.length + ' 張）</button>' +
		'<div class="altart-grid" id="altArtGrid" hidden>' + arts.map(function(a, k){
			return '<button class="altart-item' + ((curKey ? a.key == curKey : k == 0) ? ' on' : '') + '" data-k="' + k + '"><img loading="lazy" src="' + esc(a.src) + '" alt=""><span>' + esc(a.label) + '</span></button>';
		}).join('') + '</div></div>';
}
function wireAltArt(c, arts){
	var btn = el('altArtBtn');
	if(!btn) return;
	var grid = el('altArtGrid');
	btn.onclick = function(){
		grid.hidden = !grid.hidden;
		btn.textContent = grid.hidden ? '🖼 看所有版本（' + arts.length + ' 張）' : '收起版本';
	};
	grid.onclick = function(e){
		var it = e.target.closest('.altart-item'); if(!it) return;
		detailArt = arts[+it.dataset.k].key;
		grid.querySelectorAll('.altart-item').forEach(function(x){ x.classList.toggle('on', x === it); });
		el('detailImg').src = fullSrc(c, detailArt);
		el('detailBody').scrollTo({top: 0, behavior: 'smooth'});
	};
}

/* ===== 組牌設定（牌組列 = common.js 的卡片列，版本記在 ART 欄） ===== */
function rowsOf(z){ return deck[z].map(function(e){ return e.c; }); }
// common.js 的構築規則用的牌組
function rowDeck(){ var d = {}; GAME.ZONES.forEach(function(z){ d[z] = rowsOf(z); }); return d; }
var GAME = {
	deckKey: 'xstarssearch_deck', ZONES: ZONE_LIST, ZLABEL: ZONE_LABEL,
	namesKey: 'XSTARSDeckNameList', codeKey: function(n){ return 'XSTARS_deck_' + n; },
	sort: function(z){ var d = rowDeck(); sortDeck(d); deck[z] = d[z].map(function(c){ return {c: c}; }); },
	artsOf: function(c){ return artsOf(c); },
	applyArt: function(e, key){ e.c = withArt(e.c, key); },
	same: function(e, c){ return e.c[ID] == c[ID]; }
};

/* ===== 組牌（與 ../index.html 共用 localStorage 的牌組清單與 Deck Code） ===== */
var DECK_KEY = GAME.deckKey, ZONES = GAME.ZONES, ZLABEL = GAME.ZLABEL;
var deck = {name: '', dirty: false};   // 各區 deck[z] = [{c: 卡片列}]
ZONES.forEach(function(z){ deck[z] = []; });
function codeId(e){ return deckCardId(e.c); }
function deckCount(){ return ZONES.reduce(function(t, z){ return t + deck[z].length; }, 0); }
function copiesIn(c, z){ return deck[z].filter(function(e){ return GAME.same(e, c); }).length; }
function deckCopies(c){ return ZONES.reduce(function(t, z){ return t + copiesIn(c, z); }, 0); }
// 回傳空字串＝成功，否則是失敗原因
function deckAdd(c, art){
	var row = withArt(c, art), r = limitReason(row, rowDeck()); if(r) return r;
	var z = zoneOf(c), why = fitReason(row, rowsOf('leader'));
	deck[z].push({c: row}); GAME.sort(z); deckChanged();
	return why ? '已加入，但' + why : '';
}
// 目前リーダー的專用卡各補到 4 張
function addLeaderCards(){
	if(!deck.leader.length) return '請先選リーダー';
	var d = rowDeck(), n = addExclusives(d);
	deck.main = d.main.map(function(c){ return {c: c}; }); GAME.sort('main'); deckChanged();
	return n ? '已加入 ' + n + ' 張專用卡' : '專用卡都已放滿（或デッキ已滿）';
}
function deckRemove(c){
	for(var k = ZONES.length - 1; k >= 0; k--) for(var a = deck[ZONES[k]], i = a.length - 1; i >= 0; i--) if(GAME.same(a[i], c)){ a.splice(i, 1); deckChanged(); return; }
}
function deckCode(){ return buildCode(rowDeck()); }
function loadCode(code){
	var r = parseCode(code);
	ZONES.forEach(function(z){ deck[z] = r[z].map(function(c){ return {c: c}; }); GAME.sort(z); });
	return r;
}

/* 與 index.html 共用的牌組清單 */
function readNames(){
	var raw = localStorage.getItem(GAME.namesKey); if(!raw) return [];
	try { var j = JSON.parse(raw); if(Array.isArray(j)) return j; } catch(e){}
	return raw.split(',').filter(Boolean);
}
function writeNames(a){ localStorage.setItem(GAME.namesKey, JSON.stringify(a)); }
function persistDeck(){ try { localStorage.setItem(DECK_KEY, JSON.stringify({name: deck.name, dirty: deck.dirty, code: deckCode()})); } catch(e){} }
function toast(msg){
	var t = el('toast'); t.textContent = msg; t.classList.add('show');
	clearTimeout(toast.t); toast.t = setTimeout(function(){ t.classList.remove('show'); }, 1600);
}
// リーダー變了才重新篩選，避免每加一張卡就跳回頂端
var lastCtx = '';
function ctxKey(){ return rowsOf('leader').map(function(c){ return c[ID]; }).sort().join('|'); }
function refilter(){ var k = ctxKey(); if(k == lastCtx) return; lastCtx = k; if(state.sel.use.length) run(true); }
function deckChanged(){ deck.dirty = true; persistDeck(); renderDock(); refreshBadges(); refreshDetailDeck(); refilter(); }
function refreshBadges(){
	document.querySelectorAll('#grid .card').forEach(function(t){
		var c = results[+t.dataset.idx]; if(!c) return;
		var n = deckCopies(c), b = t.querySelector('.inDeck');
		if(n){ if(!b){ b = document.createElement('span'); b.className = 'inDeck'; t.querySelector('.imgwrap').appendChild(b); } b.textContent = '×' + n; }
		else if(b) b.remove();
	});
}

function renderDock(){
	el('dockName').textContent = (deck.name || '（未命名）') + (deck.dirty ? ' *' : '');
	el('dockCounts').textContent = 'L' + deck.leader.length + '/' + LEADER_MAX + '　' + deck.main.length + '/' + MAIN_MAX + '　T' + deck.tactics.length + '/' + TACTICS_MAX;
	if(!el('dockPanel').classList.contains('open')) return;
	var names = readNames(), rows = rowDeck(), warns = deckWarnings(rows);
	el('deckSel').innerHTML = '<option value="">（目前工作中的牌組）</option>' + names.map(function(n){ return '<option value="' + esc(n) + '"' + (n == deck.name ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
	var html = '<div class="note" style="margin:0 0 4px">點上方卡庫的卡＝加入牌組，長按＝看詳細；長按（電腦：右鍵）牌組裡的卡圖可換版本</div>' +
		'<div class="note">ACE ' + aceCount(rows) + ' / ' + ACE_MAX + '　アタック ' + rows.main.filter(function(c){ return c[TYPE] == 'アタック'; }).length + '・メモリア ' + rows.main.filter(function(c){ return c[TYPE] == 'メモリア'; }).length + ' <button class="btn" id="dkEx" style="padding:3px 10px;font-size:12px">＋ 專用卡各 4 張</button></div>' +
		warns.slice(0, 6).map(function(w){ return '<div class="dwarn">⚠ ' + esc(w) + '</div>'; }).join('') + (warns.length > 6 ? '<div class="dwarn">…還有 ' + (warns.length - 6) + ' 項</div>' : '');
	ZONES.forEach(function(z){
		var groups = [];
		deck[z].forEach(function(e, i){ var k = codeId(e), g = groups[groups.length - 1]; if(g && g.k == k) g.n++; else groups.push({k: k, e: e, i: i, n: 1}); });
		html += '<div class="dzone"><h4>' + ZLABEL[z] + ' <span>' + deck[z].length + ' / ' + ZONE_MAX[z] + '</span></h4><div class="dgrid">' +
			(groups.length ? groups.map(function(g){
				return '<div class="dcard' + (isHoriz(g.e.c) ? ' horiz' : '') + (isBadInDeck(g.e.c, rows) ? ' bad' : '') + '"><img loading="lazy" src="' + esc(cardImgSrc(g.e.c)) + '" alt="" data-z="' + z + '" data-i="' + g.i + '" data-key="' + esc(g.k) + '">' +
					(g.n > 1 ? '<span class="inDeck">×' + g.n + '</span>' : '') +
					'<div class="dbtn"><button data-dm="' + z + ':' + g.i + '">−</button><button data-dp="' + z + ':' + g.i + '">＋</button></div></div>';
			}).join('') : '<div class="note">尚無卡片</div>') + '</div></div>';
	});
	el('dockBody').innerHTML = html;
}
function setDockOpen(open){
	el('dockPanel').classList.toggle('open', open);
	el('dockArrow').textContent = open ? '▼' : '▲';
	document.body.classList.toggle('dockOpen', open);
	if(open) renderDock();
}
function entryAt(s){ var p = s.split(':'); return {z: p[0], e: deck[p[0]][+p[1]]}; }
el('dockBar').addEventListener('click', function(){ setDockOpen(!el('dockPanel').classList.contains('open')); });
el('dockBody').addEventListener('click', function(e){
	if(e.target.id == 'dkEx'){ toast(addLeaderCards()); return; }
	var m = e.target.closest('[data-dm]'), p = e.target.closest('[data-dp]'), r;
	if(m){ r = entryAt(m.dataset.dm); if(r.e){ deck[r.z].splice(+m.dataset.dm.split(':')[1], 1); deckChanged(); } }
	else if(p){ r = entryAt(p.dataset.dp); if(r.e){ var msg = deckAdd(r.e.c, codeId(r.e)); if(msg) toast(msg); } }
	else if(e.target.tagName == 'IMG'){ r = entryAt(e.target.dataset.z + ':' + e.target.dataset.i); if(r.e) showDetail(results.indexOf(cardById[r.e.c[ID]]), cardById[r.e.c[ID]]); }
});
function confirmDiscard(){ return !deck.dirty || deckCount() == 0 || confirm('目前牌組有未儲存的變更，要放棄嗎？'); }
function afterLoad(){ persistDeck(); renderDock(); refreshBadges(); refreshDetailDeck(); refilter(); }
el('deckSel').addEventListener('change', function(){
	var n = this.value;
	if(!n || !confirmDiscard()){ renderDock(); return; }
	loadCode(localStorage.getItem(GAME.codeKey(n)) || ''); deck.name = n; deck.dirty = false; afterLoad();
});
function saveAs(name){
	if(!name){ toast('請輸入牌組名稱'); return; }
	var names = readNames(), exist = names.indexOf(name) != -1;
	if(exist && name != deck.name && !confirm('已有同名牌組，要覆蓋嗎？')) return;
	localStorage.setItem(GAME.codeKey(name), deckCode());
	if(!exist){ names.push(name); writeNames(names); }
	deck.name = name; deck.dirty = false; persistDeck(); renderDock(); toast('已儲存「' + name + '」（index.html 也看得到）');
}
el('deckSave').addEventListener('click', function(){ if(deck.name) saveAs(deck.name); else { var n = prompt('牌組名稱'); if(n) saveAs(n.trim()); } });
el('deckSaveAs').addEventListener('click', function(){ var n = prompt('另存為（牌組名稱）', deck.name); if(n) saveAs(n.trim()); });
el('deckClear').addEventListener('click', function(){ if(!confirm('清空目前牌組？（不會刪除已儲存的牌組）')) return; ZONES.forEach(function(z){ deck[z] = []; }); deck.name = ''; deck.dirty = false; afterLoad(); });
if(el('deckDelete')) el('deckDelete').addEventListener('click', function(){   // 刪除已儲存的牌組（與 deckeditor 主頁共用）
	var n = el('deckSel').value || deck.name, names = readNames();
	if(!n || names.indexOf(n) == -1){ toast('請先在上方選擇要刪除的已儲存牌組'); return; }
	if(!confirm('刪除已儲存的牌組「' + n + '」？\n（deckeditor 主頁也會一起刪除，無法復原）')) return;
	localStorage.removeItem((typeof GAME !== 'undefined' && GAME.codeKey) ? GAME.codeKey(n) : n);
	writeNames(names.filter(function(x){ return x != n; }));
	if(deck.name == n){ deck.name = ''; deck.dirty = ZONES.some(function(z){ return deck[z].length; }); persistDeck(); }
	renderDock(); toast('已刪除「' + n + '」');
});
function openCode(imp){
	el('codeTitle').textContent = imp ? '匯入牌組' : 'Deck Code';
	el('codeText').value = imp ? '' : deckCode();
	el('codeText').readOnly = !imp;
	el('codeText').placeholder = imp ? 'leader,BP01-001,...\nmain,BP01-033,BP01-033,...\ntactics,...\nticket,BP01-097\n\n或文字牌表：\nリーダー:\n1 Ras\nデッキ:\n4 カード名' : '';
	el('codeCopy').textContent = '複製';
	el('codeCopy').hidden = imp; el('codeLoad').hidden = !imp;
	openSheet('codeSheet');
}
el('deckCopy').addEventListener('click', function(){ openCode(false); });
el('codeCopy').addEventListener('click', function(){
	var t = el('codeText'), b = this; t.select();
	(navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(function(){ b.textContent = '已複製 ✓'; }, function(){ try { document.execCommand('copy'); b.textContent = '已複製 ✓'; } catch(e){ toast('請手動複製'); } });
});
el('deckImport').addEventListener('click', function(){ openCode(true); });
el('codeLoad').addEventListener('click', function(){
	var code = el('codeText').value; if(!code.trim()) return;
	if(!confirmDiscard()) return;
	var r = loadCode(code); deck.name = ''; deck.dirty = true; afterLoad();
	if(openStack.length) history.back();
	toast(r.unknown.length ? '找不到 ' + r.unknown.length + ' 筆：' + r.unknown.slice(0, 3).join('、') : '已匯入 ' + deckCount() + ' 張');
});
(function restoreDeck(){
	try { var s = JSON.parse(localStorage.getItem(DECK_KEY) || 'null'); if(s){ loadCode(s.code); deck.name = s.name || ''; deck.dirty = !!s.dirty; } } catch(e){}
	renderDock();
})();

/* 長按（或右鍵）牌組裡的卡 → 換卡圖 */
var artPick = null;
function openArtPick(c, key){
	var arts = GAME.artsOf(c);
	if(arts.length <= 1){ toast('這張卡沒有其他版本'); return; }
	artPick = {c: c, key: key};
	el('artPickTitle').textContent = c[NAME];
	var n = ZONES.reduce(function(t, z){ return t + deck[z].filter(function(e){ return codeId(e) == key; }).length; }, 0);
	el('artPickAll').parentNode.hidden = n < 2;
	el('artPickAll').checked = false;
	el('artPickGrid').innerHTML = arts.map(function(a){
		return '<button class="altart-item' + (a.key == key ? ' on' : '') + '" data-key="' + esc(a.key) + '"><img loading="lazy" src="' + esc(a.src) + '" alt="" onerror="this.style.opacity=.3"><span>' + esc(a.label) + '</span></button>';
	}).join('');
	openSheet('artSheet');
}
el('artPickGrid').addEventListener('click', function(e){
	var it = e.target.closest('.altart-item'); if(!it || !artPick) return;
	var key = artPick.key, all = el('artPickAll').checked, done = 0;
	ZONES.forEach(function(z){
		deck[z].forEach(function(en){
			if(codeId(en) != key) return;
			if(done && !all) return;
			GAME.applyArt(en, it.dataset.key); done++;
		});
	});
	if(done){ ZONES.forEach(GAME.sort); deckChanged(); }
	if(openStack.length) history.back();
	toast('已更換卡圖' + (done > 1 ? '（' + done + ' 張）' : ''));
});
(function(){
	var timer = null, fired = false;
	function clear(){ clearTimeout(timer); timer = null; }
	el('dockBody').addEventListener('pointerdown', function(e){
		var img = e.target.closest('.dcard img'); if(!img || e.button === 2) return;
		fired = false; clear();
		timer = setTimeout(function(){ fired = true; var r = entryAt(img.dataset.z + ':' + img.dataset.i); if(r.e) openArtPick(r.e.c, img.dataset.key); }, 1000);
	});
	['pointerup','pointerleave','pointercancel','pointermove'].forEach(function(ev){ el('dockBody').addEventListener(ev, clear); });
	el('dockBody').addEventListener('contextmenu', function(e){
		var img = e.target.closest('.dcard img'); if(!img) return;
		e.preventDefault(); clear(); fired = true; var r = entryAt(img.dataset.z + ':' + img.dataset.i); if(r.e) openArtPick(r.e.c, img.dataset.key);
	});
	el('dockBody').addEventListener('click', function(e){ if(fired && e.target.closest('.dcard img')){ e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
})();

/* 卡庫：牌組列收起＝點卡看詳細；展開＝點卡加入牌組、長按看詳細 */
(function(){
	var timer = null, fired = false;
	function dockOpen(){ return el('dockPanel').classList.contains('open'); }
	function clear(){ clearTimeout(timer); timer = null; }
	el('grid').addEventListener('pointerdown', function(e){
		var t = e.target.closest('.card'); if(!t || !dockOpen() || e.button === 2) return;
		fired = false; clear();
		timer = setTimeout(function(){ fired = true; showDetail(+t.dataset.idx); }, 1000);
	});
	['pointerup','pointerleave','pointercancel','pointermove'].forEach(function(ev){ el('grid').addEventListener(ev, clear); });
	el('grid').addEventListener('contextmenu', function(e){ if(dockOpen() && e.target.closest('.card')) e.preventDefault(); });
	el('grid').addEventListener('click', function(e){
		var t = e.target.closest('.card'); if(!t) return;
		if(fired){ fired = false; return; }
		if(dockOpen()){ var r = deckAdd(results[+t.dataset.idx], null); if(r) toast(r); return; }
		showDetail(+t.dataset.idx);
	});
})();

/* 詳情頁的加入／移除 */
var detailArt = null, detailCard = null;
function deckRowHtml(){ return zoneOf(detailCard) ? '<div class="deckrow"><button class="btn" id="dkMinus">－</button><span id="dkInfo"></span><button class="btn primary" id="dkPlus">＋ 加入牌組</button></div>' : ''; }
function refreshDetailDeck(){
	if(!detailCard || !el('dkInfo')) return;
	el('dkInfo').textContent = '牌組 ' + deckCopies(detailCard) + ' / ' + maxCopies(detailCard) + ' 張';
}
function wireDetailDeck(d){
	detailCard = d; detailArt = null;
	if(!el('dkPlus')) return;
	el('dkPlus').onclick = function(){ var r = deckAdd(d, detailArt); if(r) toast(r); };
	el('dkMinus').onclick = function(){ deckRemove(d); };
	refreshDetailDeck();
}

/* ===== 安裝 App / service worker ===== */
var deferredPrompt = null;
// 安裝 App：瀏覽器支援時直接跳出安裝視窗；不支援（iPhone Safari 等）或已被關過時，顯示手動安裝步驟
(function(){
  var btn = el('installBtn'); if(!btn) return;
  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  if(standalone){ btn.hidden = true; return; }
  window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); deferredPrompt = e; });
  window.addEventListener('appinstalled', function(){ deferredPrompt = null; btn.hidden = true; });
  btn.addEventListener('click', function(){
    if(deferredPrompt){
      var p = deferredPrompt; deferredPrompt = null; p.prompt();
      if(p.userChoice) p.userChoice.then(function(r){ if(r && r.outcome == 'accepted') btn.hidden = true; });
      return;
    }
    showInstallHelp();
  });
  function showInstallHelp(){
    var ua = navigator.userAgent;
    var ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var android = /Android/.test(ua);
    var steps, note = '';
    if(ios){
      steps = ['用 Safari 開啟這一頁', '點下方工具列的「分享」按鈕（方框加向上箭頭）', '往下找到「加入主畫面」，再點「新增」'];
      note = 'iOS 16.4 以上的 Chrome／Edge 也可從分享選單加入主畫面。';
    } else if(android){
      steps = ['用 Chrome 開啟這一頁', '點右上角的「⋮」選單', '選「安裝應用程式」或「加到主畫面」，再點「安裝」'];
      note = '若選單裡沒有這個選項，可能已經安裝過了，請到手機主畫面或應用程式列表找。';
    } else {
      steps = ['用 Chrome 或 Edge 開啟這一頁', '點網址列右側的「安裝」圖示', '或從右上角選單選「投放、儲存及分享」→「安裝網頁應用程式」（Edge：「應用程式」→「安裝此網站為應用程式」）'];
      note = 'macOS Safari 可用選單「檔案」→「加入 Dock」。';
    }
    var box = el('installHelp');
    if(!box){
      box = document.createElement('div'); box.id = 'installHelp';
      box.addEventListener('click', function(e){ if(e.target === box || e.target.className == 'close') box.hidden = true; });
      document.body.appendChild(box);
    }
    box.innerHTML = '<div class="box" role="dialog" aria-label="安裝 App"><h3>安裝 App</h3><ol>' +
      steps.map(function(s){ return '<li>' + s + '</li>'; }).join('') + '</ol>' +
      (note ? '<p>' + note + '</p>' : '') + '<button class="close" type="button">知道了</button></div>';
    box.hidden = false;
  }
})();
if('serviceWorker' in navigator) window.addEventListener('load', function(){ navigator.serviceWorker.register('sw.js'); });
window.__xstars = {state: state, compute: compute, run: run, parseQuery: parseQuery, deck: deck, deckAdd: deckAdd, deckRemove: deckRemove, addLeaderCards: addLeaderCards, deckCode: deckCode, loadCode: loadCode, saveAs: saveAs, readNames: readNames, showDetail: showDetail};
lastCtx = ctxKey(); fromURL(); el('q').value = state.q; el('searchbox').classList.toggle('has', !!state.q);
applyTheme(); run();
})();

/* ===== 卡片詳細：左右滑切換上一張／下一張（手機） ===== */
(function(){
	var body = document.getElementById('detailBody'); if(!body) return;
	var sx = 0, sy = 0, st = 0, track = false;
	function scrollsSideways(node){   // 從手指位置往上找：有可以左右捲動的區塊（例如異圖列）就交給它，不切換卡片
		for(; node && node !== body; node = node.parentElement){
			if(node.scrollWidth > node.clientWidth + 1){ var ox = getComputedStyle(node).overflowX; if(ox == 'auto' || ox == 'scroll') return true; }
		}
		return false;
	}
	body.addEventListener('touchstart', function(e){
		track = e.touches.length == 1 && !e.target.closest('input, textarea, select') && !scrollsSideways(e.target);
		if(!track) return;
		sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
	}, {passive: true});
	body.addEventListener('touchmove', function(e){ if(track && e.touches.length > 1) track = false; }, {passive: true});
	body.addEventListener('touchend', function(e){
		if(!track) return; track = false;
		var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
		if(Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - st > 800) return;   // 要夠長、夠水平、夠快
		var b = document.getElementById(dx < 0 ? 'nextCard' : 'prevCard');   // 往左滑＝下一張、往右滑＝上一張
		if(b && !b.disabled) b.click();
	}, {passive: true});
})();

/* ===== 卡圖讀取失敗自動重試（手機快速捲動時，官網圖片偶爾會載入失敗） =====
 * 只處理搜尋結果的卡圖與詳細頁大圖：失敗後隔 1.5／4／8 秒重試；仍失敗就等它下次捲回畫面時再試。 */
(function(){
	var DELAYS = [1500, 4000, 8000];
	function target(img){ return img && img.tagName === 'IMG' && img.closest && (img.closest('#grid') || img.id === 'detailImg'); }
	function withRetry(url, n){
		if(/^data:/.test(url)) return url;
		var base = url.replace(/([?&])_r=\d+(&|$)/, function(m, a, b){ return b ? a : ''; });
		return base + (base.indexOf('?') == -1 ? '?' : '&') + '_r=' + n;
	}
	var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function(en){
		en.forEach(function(e){
			if(!e.isIntersecting) return;
			io.unobserve(e.target);
			var img = e.target; img._retryN = 0;
			img.setAttribute('src', withRetry(img._retryOrig || img.getAttribute('src'), Date.now() % 100000));
		});
	}, {rootMargin: '200px'}) : null;
	document.addEventListener('error', function(e){
		var img = e.target;
		if(!target(img)) return;
		var failed = img.getAttribute('src') || '';
		if(!failed) return;   // 取消讀取（src 被拿掉）不算失敗
		setTimeout(function(){
			if(!img.isConnected || (img.getAttribute('src') || '') !== failed) return;   // 已換成別的圖（例如縮圖改原圖、切換到下一張）就不管
			var n = img._retryN || 0;
			if(!img._retryOrig) img._retryOrig = failed;
			if(n < DELAYS.length){
				img._retryN = n + 1;
				setTimeout(function(){
					if(img.isConnected && (img.getAttribute('src') || '') === failed) img.setAttribute('src', withRetry(img._retryOrig, n + 1));
				}, DELAYS[n]);
			} else if(io){ io.observe(img); }
		}, 0);
	}, true);
	document.addEventListener('load', function(e){ var img = e.target; if(target(img)){ img._retryN = 0; img._retryOrig = null; } }, true);
})();

/* ===== 卡圖依捲動位置優先讀取 =====
 * 搜尋結果的卡圖先不給 src，進入畫面（上下各預留 300px）才開始讀；
 * 快速捲過、還沒讀完就離開畫面的卡圖會取消讀取，讓頻寬留給目前看得到的卡。 */
(function(){
	var grid = document.getElementById('grid');
	if(!grid || !('IntersectionObserver' in window) || !('MutationObserver' in window)) return;
	var io = new IntersectionObserver(function(entries){
		entries.forEach(function(e){
			var img = e.target, want = img.getAttribute('data-src');
			if(e.isIntersecting){
				if(want){ img.setAttribute('src', want); img.removeAttribute('data-src'); }
			} else if(!img.complete && img.getAttribute('src')){   // 還沒讀完就捲走：取消，回到畫面時再讀
				img.setAttribute('data-src', img.getAttribute('src'));
				img.removeAttribute('src');
			}
		});
	}, {rootMargin: '300px 0px'});
	function adopt(img){
		if(img.__vis) return; img.__vis = true;
		var s = img.getAttribute('src');
		if(s){ img.setAttribute('data-src', s); img.removeAttribute('src'); }
		io.observe(img);
	}
	function scan(node){
		if(node.nodeType != 1) return;
		if(node.tagName == 'IMG') adopt(node);
		else node.querySelectorAll('img').forEach(adopt);
	}
	scan(grid);
	new MutationObserver(function(ms){
		ms.forEach(function(m){
			m.addedNodes.forEach(scan);
			m.removedNodes.forEach(function(n){ if(n.nodeType == 1) (n.tagName == 'IMG' ? [n] : n.querySelectorAll('img')).forEach(function(i){ io.unobserve(i); }); });
		});
	}).observe(grid, {childList: true, subtree: true});
})();
