/*
	更新 js/card_info.js 用。
	用法：開啟 https://xross-stars.com/card → F12 → Console → 貼上本檔全文 → Enter，
	會下載新的 card_info.js，覆蓋 js/card_info.js 即可（公式 API 不允許從其他網域讀取，所以要在官網頁面上執行）。
*/
(function(root) {
	const API = "https://api.xross-stars.com/v1/cards";
	const IMG = "https://assets.xross-stars.com/card/";
	const TICKET_FAMILY = 97;	// PPチケット：API 歸在 tactics，但不能放進タクティクスデッキ
	const TYPE_NAME = { leader: "リーダー", attack: "アタック", memoria: "メモリア", tactics: "タクティクス", pp: "PPカード" };
	const s = v => v === undefined || v === null ? "" : String(v);
	const uniqueBy = (a, f) => [...new Map(a.map(x => [f(x), x])).values()];

	function build(cards, products, restrictions, teams, date) {
		const no = c => c.card_product.code + "-" + c.card_number;
		const path = u => {
			if(!u) return "";
			if(u.indexOf(IMG) != 0) throw new Error("卡圖網址格式改變: " + u);
			return u.slice(IMG.length);
		};
		// 商品：新 → 舊；プロモ放最後
		const first = {};
		cards.forEach(c => { const p = c.card_product.code; if(!first[p] || c.release_date < first[p]) first[p] = c.release_date; });
		const promo = p => p == "PR" || p == "LO" ? 1 : 0;
		const sets = uniqueBy(products, p => p.code).filter(p => first[p.code])
			.sort((a, b) => promo(a.code) - promo(b.code) || (first[a.code].slice(0, 10) < first[b.code].slice(0, 10) ? 1 : first[a.code].slice(0, 10) > first[b.code].slice(0, 10) ? -1 : a.code < b.code ? -1 : 1));
		const setIdx = {};
		sets.forEach((p, i) => { setIdx[p.code] = i; });

		// 同一張卡 (同名) 的各版本 = 相同 family_id
		const fam = {};
		cards.forEach(c => { (fam[c.family_id] = fam[c.family_id] || []).push(c); });
		const leaderName = {};
		cards.forEach(c => { if(c.card_type.internal_id == "leader") leaderName[c.family_id] = c.name; });

		const list = Object.keys(fam).map(f => {
			const v = fam[f].sort((a, b) => a.is_parallel - b.is_parallel || (a.release_date < b.release_date ? -1 : a.release_date > b.release_date ? 1 : 0) || a.id - b.id);
			const c = v[0], r = c.build_rule;
			let rule = "";
			if(r && r.type == "require_leader") {
				if(!leaderName[r.family_id]) throw new Error("找不到ビルドルール的リーダー: " + no(c));
				rule = "L|" + leaderName[r.family_id];
			}
			else if(r) {
				const m = r.description.match(/^(.)のリーダー(\d)体以上$/);
				if(!m) throw new Error("未知的ビルドルール: " + r.description);
				rule = "C|" + m[1] + "|" + m[2];
			}
			return {
				f: +f, set: setIdx[c.card_product.code], n: c.card_number,
				row: [no(c), c.name, s(c.name_kana), +f == TICKET_FAMILY ? "PPチケット" : TYPE_NAME[c.card_type.internal_id], c.card_color.name, s(c.cost), c.is_ace ? "1" : "",
					rule, s(c.hp), s(c.atk), s(c.awaken_hp), s(c.awaken_atk), { equipment: "装備", consumption: "消費" }[c.card_type.internal_id == "tactics" ? c.tactics_type : ""] || "",
					s(c.effect).replace(/\r/g, "").replace(/\n{2,}/g, "\n").trim(), (teams[f] || []).join("|")],
				art: v.map(x => [no(x), x.card_rarity.display_name, s(x.illustrator_name), path(x.image_url), path(x.awaken_image_url), x.name != c.name ? x.name : ""])
			};
		}).sort((a, b) => a.set - b.set || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0));

		const idOf = {};
		list.forEach(x => { idOf[x.f] = x.row[0]; });
		const limit = {};
		restrictions.forEach(r => { if(idOf[r.card_family_id]) limit[idOf[r.card_family_id]] = r.max_copies; });
		const j = JSON.stringify;
		return "/*\n\tXross Stars（クロススターズ／クロスタ） card data\n\tsource: https://xross-stars.com/card (公式カードリスト)\n" +
			"\tbuilt: " + date + " (" + list.length + " cards / " + cards.length + " printings)\n" +
			"\tregenerate: tools/export_card_info_console.js (勿手改)\n\t© Game & Co.\n*/\n\n" +
			"const ID = 0;\t// 卡號 (最早的一般版)\nconst NAME = 1;\nconst KANA = 2;\nconst TYPE = 3;\t// リーダー / アタック / メモリア / タクティクス / PPチケット / PPカード\nconst COLOR = 4;\t// 赤 青 黄 緑 無\nconst COST = 5;\nconst ACE = 6;\t// 1 = ACE\n" +
			"const RULE = 7;\t// ビルドルール：L|リーダー名、C|色|體數\nconst HP = 8;\nconst ATK = 9;\nconst AHP = 10;\t// 覚醒後\nconst AATK = 11;\nconst TT = 12;\t// タクティクス：装備 / 消費\nconst TEXT = 13;\nconst TEAM = 14;\t// リーダー的所屬 (| 區隔)\n\n" +
			"const DATA_DATE = " + j(date) + ";\nconst IMG_BASE = " + j(IMG) + ";\n\n" +
			"// [代碼, 商品名] 新 → 舊\nconst SET_LIST = [\n" + sets.map(p => "\t" + j([p.code, p.name])).join(",\n") + "\n];\n\n" +
			"// リーダー的所屬\nconst TEAM_LIST = " + j([...new Set(Object.values(teams).flat())].sort()) + ";\n\n" +
			"// Limited・BAN：卡號 → 可放張數 (0 = BAN)\nconst LIMIT = " + j(limit) + ";\n\n" +
			"const cardData = [\n" + list.map(x => j(x.row)).join(",\n") + "\n];\n\n" +
			"// 卡號 → 各版本 [版本卡號, 稀有度, 繪師, 卡圖, 覚醒面, 版本名稱(和卡名不同時)]\nconst ALT_ART = {\n" + list.map(x => j(x.row[0]) + ":" + j(x.art)).join(",\n") + "\n};\n";
	}

	if(typeof module !== "undefined" && module.exports) { module.exports = build; return; }

	(async function() {
		const get = async u => { const r = await fetch(u); if(!r.ok) throw new Error(u + " → " + r.status); return r.json(); };
		const all = async (u, key, query) => {	// limit 上限 1000，一頁一頁取完
			let out = [], products = [], tags = [];
			for(let page = 1; ; page++) {
				const j = await get(u + "?limit=500&page=" + page + (query || ""));
				out = out.concat(j[key]); products = j.products || products; tags = j.tags || tags;
				if(!j.page_info.has_next_page) return { out, products, tags };
			}
		};
		const a = await all(API, "cards"), b = await all(API + "/restrictions", "restrictions");
		// 卡片資料裡沒有所屬欄位，要用 tag 篩選反查；tag 只有搭配 type=leader 才有作用
		const teams = {};
		for(const t of a.tags) {
			const r = await all(API, "cards", "&type=leader&tag=" + encodeURIComponent(t.internal_id));
			new Set(r.out.map(c => c.family_id)).forEach(f => { (teams[f] = teams[f] || []).push(t.name); });
		}
		const text = build(a.out, a.products, b.out, teams, new Date().toISOString().slice(0, 10));
		root.__cardInfo = text;
		if(root.__noDownload) return;
		const link = document.createElement("a");
		link.href = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
		link.download = "card_info.js";
		link.click();
		console.log(a.out.length + " 個版本，已下載 card_info.js");
	})().catch(e => console.error("更新失敗", e));
})(typeof window !== "undefined" ? window : globalThis);
