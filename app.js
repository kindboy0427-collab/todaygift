(() => {
  "use strict";
  // 데이터 배열 순서: [id, 이름, 브랜드, 사진경로, 판매가, 정가, 할인율, 링크코드, 위시, 최근구매, 카테고리번호, 상황태그비트]
  const I = { id: 0, name: 1, brand: 2, img: 3, price: 4, basic: 5, disc: 6, link: 7, wish: 8, buy: 9, cat: 10, tags: 11 };
  const PAGE = 40;
  const $ = (id) => document.getElementById(id);
  const st = { q: "", tag: "", band: "", cat: "", sort: "score", sale: false, shown: 0 };
  let meta = null, all = [], restLoaded = false, filtered = [];

  const fmt = (n) => n.toLocaleString("ko-KR");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const imgUrl = (p) => {
    const full = p[I.img].startsWith("http") ? p[I.img] : meta.imgPrefix + p[I.img];
    return "https://img1.kakaocdn.net/thumb/C320x320.fwebp.q82/?fname=" + encodeURIComponent(full);
  };
  const linkUrl = (p) => {
    const l = p[I.link];
    if (!l) return "https://gift.kakao.com/product/" + p[I.id];
    return l.startsWith("http") ? l : meta.linkPrefix + l;
  };
  const score = (p) => p[I.buy] * 3000 + p[I.wish] + p[I.disc] * 50;

  function readUrl() {
    const u = new URLSearchParams(location.search);
    for (const k of ["q", "tag", "band", "cat", "sort"]) if (u.get(k)) st[k] = u.get(k);
    st.sale = u.get("sale") === "1";
  }
  function writeUrl() {
    const u = new URLSearchParams();
    for (const k of ["q", "tag", "band", "cat"]) if (st[k]) u.set(k, st[k]);
    if (st.sort !== "score") u.set("sort", st.sort);
    if (st.sale) u.set("sale", "1");
    const s = u.toString();
    history.replaceState(null, "", s ? "?" + s : location.pathname);
  }

  function chip(label, pressed, onClick) {
    const b = document.createElement("button");
    b.className = "chip"; b.type = "button"; b.textContent = label;
    b.setAttribute("aria-pressed", pressed ? "true" : "false");
    b.addEventListener("click", onClick);
    return b;
  }
  function drawChips() {
    const tc = $("tagChips"); tc.textContent = "";
    tc.append(chip("전체 상황", !st.tag, () => { st.tag = ""; update(); }));
    meta.tags.forEach(([k, n]) => tc.append(chip(n, st.tag === k, () => { st.tag = st.tag === k ? "" : k; update(); })));
    const bc = $("bandChips"); bc.textContent = "";
    bc.append(chip("모든 가격", !st.band, () => { st.band = ""; update(); }));
    meta.bands.forEach(([k, n]) => bc.append(chip(n, st.band === k, () => { st.band = st.band === k ? "" : k; update(); })));
  }

  function apply() {
    const q = st.q.trim().toLowerCase();
    const words = q ? q.split(/\s+/) : [];
    const tagBit = st.tag ? 1 << meta.tags.findIndex((t) => t[0] === st.tag) : 0;
    const band = st.band ? meta.bands.find((b) => b[0] === st.band) : null;
    const cat = st.cat === "" ? -1 : Number(st.cat);
    filtered = all.filter((p) => {
      if (tagBit && !(p[I.tags] & tagBit)) return false;
      if (band && !(p[I.price] >= band[2] && p[I.price] < band[3])) return false;
      if (cat >= 0 && p[I.cat] !== cat) return false;
      if (st.sale && !p[I.disc]) return false;
      if (words.length) {
        const hay = (p[I.name] + " " + p[I.brand]).toLowerCase();
        for (const w of words) if (!hay.includes(w)) return false;
      }
      return true;
    });
    const by = {
      score: (a, b) => score(b) - score(a),
      buy: (a, b) => b[I.buy] - a[I.buy] || b[I.wish] - a[I.wish],
      wish: (a, b) => b[I.wish] - a[I.wish],
      disc: (a, b) => b[I.disc] - a[I.disc] || score(b) - score(a),
      low: (a, b) => a[I.price] - b[I.price] || score(b) - score(a),
      high: (a, b) => b[I.price] - a[I.price] || score(b) - score(a),
    }[st.sort] || ((a, b) => score(b) - score(a));
    filtered.sort(by);
  }

  function card(p, rank) {
    const badges = [];
    if (p[I.buy]) badges.push(`<span class="b buy">최근 구매 ${fmt(p[I.buy])}명</span>`);
    if (p[I.wish]) badges.push(`<span class="b wish">위시 ${fmt(p[I.wish])}</span>`);
    const disc = p[I.disc] ? `<span class="disc">${p[I.disc]}%</span>` : "";
    const r = rank <= 100 ? `<span class="rank">${rank}</span>` : "";
    return `<a class="card" href="${esc(linkUrl(p))}" target="_blank" rel="sponsored noopener">` +
      `<div class="ph">${r}<img loading="lazy" src="${esc(imgUrl(p))}" alt="${esc(p[I.name])}"></div>` +
      `<div class="info"><div class="brand">${esc(p[I.brand])}</div><div class="name">${esc(p[I.name])}</div>` +
      `<div class="price">${disc}<b>${fmt(p[I.price])}원</b></div><div class="badges">${badges.join("")}</div></div></a>`;
  }

  function render(reset) {
    const g = $("grid");
    if (reset) { g.textContent = ""; st.shown = 0; }
    const next = filtered.slice(st.shown, st.shown + PAGE);
    if (reset && !next.length) {
      g.innerHTML = `<div class="empty">조건에 맞는 상품이 없어요.${restLoaded ? "" : " 전체 상품을 불러오는 중이니 잠시 후 다시 확인해 주세요."}</div>`;
    } else {
      g.insertAdjacentHTML("beforeend", next.map((p, i) => card(p, st.shown + i + 1)).join(""));
    }
    st.shown += next.length;
    $("moreBtn").hidden = st.shown >= filtered.length;
    $("count").textContent = `${fmt(filtered.length)}개 상품` + (restLoaded ? "" : ` · 인기 상품 먼저 보여드리는 중 (전체 ${fmt(meta.total)}개 불러오는 중)`);
  }

  function update() {
    drawChips(); writeUrl(); apply(); render(true);
  }

  async function loadRest() {
    for (const f of meta.rest) {
      const r = await fetch("data/" + f);
      all = all.concat(await r.json());
    }
    restLoaded = true;
    const keep = st.shown;
    apply(); render(true);
    while (st.shown < keep && st.shown < filtered.length) render(false);
  }

  async function init() {
    readUrl();
    meta = await (await fetch("data/meta.json")).json();
    $("heroNote").textContent = `카카오톡 선물하기 상품 ${fmt(meta.total)}개를 최근 구매·위시(찜)·할인율로 정리했어요. ${meta.collected} 수집 기준이며 가격과 수치는 바뀔 수 있어요.`;
    $("foot").textContent = `오늘의 선물 · 카카오톡 선물하기 상품 정보 기반 · ${meta.collected} 업데이트`;
    const sel = $("cat");
    meta.cats.forEach((c, i) => { const o = document.createElement("option"); o.value = String(i); o.textContent = c; sel.append(o); });
    $("q").value = st.q; sel.value = st.cat; $("sort").value = st.sort; $("sale").checked = st.sale;

    all = await (await fetch("data/hot.json")).json();
    update();

    let t;
    $("q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; update(); }, 200); });
    sel.addEventListener("change", (e) => { st.cat = e.target.value; update(); });
    $("sort").addEventListener("change", (e) => { st.sort = e.target.value; update(); });
    $("sale").addEventListener("change", (e) => { st.sale = e.target.checked; update(); });
    $("moreBtn").addEventListener("click", () => render(false));
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((es) => { if (es[0].isIntersecting && !$("moreBtn").hidden) render(false); }, { rootMargin: "600px" }).observe($("moreBtn"));
    }

    fetch("data/pages.json").then((r) => r.json()).then((pages) => {
      $("pageLinks").innerHTML = pages.map(([n, u]) => `<a href="${esc(u)}">${esc(n)}</a>`).join("");
    }).catch(() => {});

    (window.requestIdleCallback || ((f) => setTimeout(f, 800)))(() => loadRest().catch(() => {
      $("count").textContent += " · 전체 상품을 불러오지 못했어요. 새로고침해 주세요.";
    }));
  }

  init().catch(() => { $("heroNote").textContent = "상품 정보를 불러오지 못했어요. 새로고침해 주세요."; });
})();
