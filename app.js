// 태태하 노래방 — RD-26-003 (2026-12-26)
"use strict";
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KIDS = [{ k: "taeo", n: "태오" }, { k: "taei", n: "태이" }, { k: "hajun", n: "하준" }];

// ---------- 저장 ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem("tth_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("tth_" + k, JSON.stringify(v)); } catch (e) {} }
};
const clone = o => JSON.parse(JSON.stringify(o));
let favs = store.get("favs", null) || clone(window.DEFAULT_FAVS);
let settings = Object.assign({ cheer: true, clap: true, carol: true }, store.get("settings", {}));
let recent = store.get("recent", []);
let apiKey = store.get("apikey", "");
let cache = store.get("cache2", {});   // 12.26 검색 방식 바꿈 — 예전 기억(cache)은 쓰지 않는다
try { localStorage.removeItem("tth_cache"); } catch (e) {}
const saveFavs = () => store.set("favs", favs);
const saveSettings = () => store.set("settings", settings);

function toast(msg, ms = 2200) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), ms);
}

// ---------- 화면 이동 ----------
let cur = "splash";
const PARENT = { photos: "settings", favedit: "settings", addlink: "settings", apikey: "settings" };
function show(id, push = true) {
  $$(".screen").forEach(s => s.classList.toggle("on", s.id === id));
  const prev = cur; cur = id;
  if (push && id !== "home" && id !== "splash" && id !== prev) history.pushState({ s: id }, "");
  if (id === "home") renderHome();
  if (id === "settings") renderSettings();
  if (id === "favedit") renderEdit();
  if (id === "photos") applyPhotos();
}
window.addEventListener("popstate", () => {
  if (cur === "player" || cur === "cheer") { finishSong(false); return; }
  if (cur === "score" || cur === "home" || cur === "splash") { show("home", false); return; }
  show(PARENT[cur] || "home", false);
});
document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]"); if (!g) return;
  const id = g.dataset.go;
  if (id === "search") openSearch(); else show(id);
});

// ---------- 사진 (기본 캐리커처 / 바꾼 사진은 이 폰 IndexedDB) ----------
let photoURL = {};
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("taetaeha", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("photos");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbAll() {
  try {
    const db = await idb();
    return await new Promise(res => {
      const out = {}; const tx = db.transaction("photos"); const st = tx.objectStore("photos");
      const rq = st.openCursor();
      rq.onsuccess = () => { const c = rq.result; if (c) { out[c.key] = c.value; c.continue(); } else res(out); };
      rq.onerror = () => res(out);
    });
  } catch (e) { return {}; }
}
async function idbPut(k, blob) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction("photos", "readwrite"); tx.objectStore("photos").put(blob, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function idbClear() { const db = await idb(); return new Promise(res => { const tx = db.transaction("photos", "readwrite"); tx.objectStore("photos").clear(); tx.oncomplete = res; tx.onerror = res; }); }

async function loadPhotos() {
  Object.values(photoURL).forEach(u => u.startsWith("blob:") && URL.revokeObjectURL(u));
  photoURL = {};
  const mine = await idbAll();
  ["taeo", "taei", "hajun", "family", "three"].forEach(k => {
    photoURL[k] = mine[k] ? URL.createObjectURL(mine[k]) : "img/" + k + ".jpg";
  });
  applyPhotos();
}
function applyPhotos() {
  $$(".ph[data-slot]").forEach(el => {
    const k = el.dataset.slot, u = photoURL[k]; if (!u) return;
    el.style.backgroundImage = `url("${u}")`;
    const def = !u.startsWith("blob:"), kid = KIDS.some(x => x.k === k);
    el.classList.toggle("def", def);
    el.classList.toggle("kidslot", kid);
  });
  $$(".pick button").forEach(b => b.classList.toggle("mine", (photoURL[b.dataset.pick] || "").startsWith("blob:")));
}
let pickSlot = null;
$$(".pick button").forEach(b => b.addEventListener("click", () => { pickSlot = b.dataset.pick; $("#fileIn").value = ""; $("#fileIn").click(); }));
$("#fileIn").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f || !pickSlot) return;
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); });
    const kid = KIDS.some(x => x.k === pickSlot);
    let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0, W, H;
    if (kid) { const s = Math.min(sw, sh); sx = (sw - s) / 2; sy = (sh - s) / 2.6; sw = sh = s; W = H = Math.min(700, s); }
    else { const m = 1600, r = Math.min(1, m / Math.max(sw, sh)); W = Math.round(sw * r); H = Math.round(sh * r); }
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    c.getContext("2d").drawImage(img, sx, Math.max(0, sy), sw, sh, 0, 0, W, H);
    URL.revokeObjectURL(img.src);
    const blob = await new Promise(res => c.toBlob(res, "image/jpeg", 0.88));
    await idbPut(pickSlot, blob);
    await loadPhotos();
    toast("사진을 바꿨어요");
  } catch (err) { toast("사진을 읽지 못했어요. 다른 사진으로 해 보세요."); }
});
$("#photoReset").addEventListener("click", async () => {
  if (!confirm("바꾼 사진을 모두 지우고 처음 그림(캐리커처)으로 되돌릴까요?")) return;
  await idbClear(); await loadPhotos(); toast("처음 그림으로 되돌렸어요");
});

// ---------- 시작 화면 ----------
const now = new Date();
const isBday = now.getMonth() === 11 && now.getDate() === 30;
if (isBday) {
  $("#splashChip").textContent = "오늘은 할머니 생신!";
  $("#bannerText").innerHTML = "할머니,<br>생신 축하드려요!";
}
let splashT = setTimeout(() => cur === "splash" && show("home"), 3000);
$("#splashGo").addEventListener("click", () => { clearTimeout(splashT); show("home"); });

// ---------- 첫 화면 ----------
function songRow(s, i) {
  return `<button class="song" data-play="${i}"><div class="no">${i + 1}</div><div><div class="t">${esc(s.t)}</div><div class="a">${esc(s.a)}</div></div><div class="go">▶</div></button>`;
}
function renderHome() {
  $("#favList").innerHTML = favs.length ? favs.map(songRow).join("") : `<div class="empty">애창곡이 비어 있어요. 검색해서 ☆를 눌러 넣어 보세요.</div>`;
  $("#carolBox").hidden = !settings.carol;
  $("#carolList").innerHTML = window.CAROLS.map((s, i) => `<button class="chip" data-carol="${i}">${esc(s.t)}</button>`).join("");
  const r = recent.slice(0, 6);
  $("#recentBox").hidden = !r.length;
  $("#recentList").innerHTML = r.map((s, i) => `<button class="chip" data-recent="${i}">${esc(s.t)}</button>`).join("");
}
$("#home").addEventListener("click", e => {
  const p = e.target.closest("[data-play]"); if (p) return play(favs[+p.dataset.play]);
  const c = e.target.closest("[data-carol]"); if (c) return play(window.CAROLS[+c.dataset.carol]);
  const r = e.target.closest("[data-recent]"); if (r) return play(recent[+r.dataset.recent]);
});
$("#openSearch").addEventListener("click", openSearch);

// 설정은 ⚙ 길게 누르기(800ms)
(() => {
  const g = $("#gear"); let t = null, done = false;
  const start = e => { e.preventDefault(); done = false; t = setTimeout(() => { done = true; show("settings"); }, 800); };
  const end = () => { if (t) { clearTimeout(t); t = null; if (!done) toast("설정은 ⚙를 길게 누르세요"); } };
  g.addEventListener("pointerdown", start);
  g.addEventListener("pointerup", end);
  g.addEventListener("pointerleave", () => { if (t) { clearTimeout(t); t = null; } });
  g.addEventListener("contextmenu", e => e.preventDefault());
})();

// ---------- 검색 · 자동 완성 ----------
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const isCons = c => CHO.includes(c) || /[ㄱ-ㅎ]/.test(c);
const cho = c => { const n = c.charCodeAt(0) - 0xAC00; return n >= 0 && n <= 11171 ? CHO[Math.floor(n / 588)] : c.toLowerCase(); };
function findMatch(text, q) {
  // text 안에서 q가 맞는 위치(원래 글자 index 배열). 초성·일반 글자 섞어도 됨. 띄어쓰기 무시.
  const idx = [], chars = [];
  for (let i = 0; i < text.length; i++) if (text[i] !== " ") { idx.push(i); chars.push(text[i].toLowerCase()); }
  for (let s = 0; s + q.length <= chars.length; s++) {
    let ok = true;
    for (let j = 0; j < q.length; j++) {
      const qc = q[j], c = chars[s + j];
      if (!(qc === c || (isCons(qc) && cho(c) === qc))) { ok = false; break; }
    }
    if (ok) return { start: s, pos: idx.slice(s, s + q.length) };
  }
  return null;
}
function hl(text, pos) {
  if (!pos) return esc(text);
  const set = new Set(pos); let out = "";
  for (let i = 0; i < text.length; i++) out += set.has(i) ? `<span class="mark">${esc(text[i])}</span>` : esc(text[i]);
  return out;
}
function pool() {
  const seen = new Set(), out = [];
  const add = (s, tag, w) => { const key = s.t.replace(/\s/g, "") + "|" + s.a; if (seen.has(key)) return; seen.add(key); out.push({ s, tag, w }); };
  recent.forEach(s => add(s, "최근", 3));
  favs.forEach(s => add(s, "애창곡", 3));
  window.CAROLS.forEach(s => add(s, "캐롤", 1));
  window.SONG_DB.forEach(s => add(s, "", 0));
  return out;
}
let sugItems = [];
function renderSug() {
  const raw = $("#q").value.trim();
  const q = raw.replace(/\s/g, "").toLowerCase();
  $("#results").innerHTML = "";
  if (!q) {
    const quick = recent.slice(0, 5).map(s => ({ s, tag: "최근" }));
    sugItems = quick;
    $("#sug").innerHTML = quick.map((it, i) => sugRow(it, i, null)).join("") +
      `<button class="hint" disabled>제목·가수·초성(예: ㅁㄴ)으로 찾아요</button>`;
    return;
  }
  const found = [];
  for (const it of pool()) {
    const mt = findMatch(it.s.t, q), ma = mt ? null : findMatch(it.s.a, q);
    if (!mt && !ma) continue;
    let sc = it.w * 10;
    if (mt) sc += 20 - Math.min(mt.start, 10) + (mt.start === 0 ? 10 : 0);
    else sc += 5;
    found.push({ ...it, mt, ma, sc });
  }
  found.sort((a, b) => b.sc - a.sc);
  sugItems = found.slice(0, 8);
  let html = sugItems.map((it, i) => sugRow(it, i, it.mt && it.mt.pos, it.ma && it.ma.pos)).join("");
  html += `<button data-free="1">🔍 '${esc(raw)}' 노래방 영상 찾기</button>`;
  $("#sug").innerHTML = html;
}
function sugRow(it, i, posT, posA) {
  const tag = it.tag ? `<span class="k${it.tag === "최근" ? " r" : ""}">${it.tag}</span>` : "";
  return `<button data-sug="${i}">${tag}<span>${hl(it.s.t, posT)}</span><small>${hl(it.s.a, posA)}</small></button>`;
}
function openSearch() {
  show("search");
  $("#q").value = ""; renderSug();
  setTimeout(() => $("#q").focus(), 50);
}
$("#q").addEventListener("input", renderSug);
$("#q").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const v = $("#q").value.trim(); if (v) { $("#q").blur(); ytSearch(v, null); } } });
$("#qClear").addEventListener("click", () => { $("#q").value = ""; renderSug(); $("#q").focus(); });
$("#sug").addEventListener("click", e => {
  const b = e.target.closest("[data-sug]");
  if (b) { const it = sugItems[+b.dataset.sug]; $("#q").blur(); if (it.s.v) return play(it.s); return ytSearch(`${it.s.t} ${it.s.a}`, it.s); }
  if (e.target.closest("[data-free]")) { $("#q").blur(); ytSearch($("#q").value.trim(), null); }
});

let lastResults = [], lastMeta = null;
function decode(s) { const t = document.createElement("textarea"); t.innerHTML = s; return t.value; }
async function ytSearch(query, meta) {
  lastMeta = meta;
  $("#sug").innerHTML = "";
  if (meta) $("#q").value = `${meta.t} · ${meta.a}`;
  const box = $("#results");
  const ckey = query.replace(/\s+/g, " ").trim().toLowerCase();
  if (cache[ckey]) return renderResults(cache[ckey]);
  if (!apiKey) {
    box.innerHTML = `<div class="empty">앱 안에서 바로 찾으려면 검색 키가 필요해요.<br>(대표님이 설정에서 넣어 두시면 돼요)
      <button class="btn2" id="openYT" style="width:100%">유튜브에서 '${esc(query)} 노래방' 찾기</button>
      <button class="btn2" id="toLink" style="width:100%">링크로 곡 넣기</button></div>`;
    $("#openYT").onclick = () => window.open("https://www.youtube.com/results?search_query=" + encodeURIComponent(query + " 노래방"), "_blank");
    $("#toLink").onclick = () => { show("addlink"); if (meta) { $("#linkTitle").value = meta.t; $("#linkArtist").value = meta.a; } };
    return;
  }
  box.innerHTML = `<div class="empty">노래방 영상을 찾는 중…</div>`;
  try {
    // TJ노래방 공식 채널·금영 'KY ENTERTAINMENT' 판은 다른 앱에서 재생이 막혀 있어(오류 150)
    // 앱 안 목록에서는 빼고, 아래쪽에 '유튜브 앱에서 열려요'로 따로 보여 준다
    const BLOCK = /TJ노래방|TJ Karaoke|TJ KARAOKE|KY ENTERTAINMENT/i;
    const seen = new Set(), list = [], ext = [];
    const ask = async q => {
      const u = "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=25&regionCode=KR&q="
        + encodeURIComponent(q) + "&key=" + encodeURIComponent(apiKey);
      const r = await fetch(u); const j = await r.json();
      if (j.error) throw new Error(j.error.message || "검색 오류");
      (j.items || []).forEach(x => {
        if (!x.id || !x.id.videoId || seen.has(x.id.videoId)) return;
        seen.add(x.id.videoId);
        const item = { id: x.id.videoId, title: decode(x.snippet.title), ch: decode(x.snippet.channelTitle),
          th: (x.snippet.thumbnails.medium || x.snippet.thumbnails.default || {}).url || "" };
        if (BLOCK.test(x.snippet.channelTitle + " " + x.snippet.title)) { item.ext = true; ext.push(item); }
        else list.push(item);
      });
    };
    await ask(query + " 노래방");
    if (list.length < 3) await ask(query + " 금영 노래방");
    if (list.length < 3) await ask(query + " MR 가사");
    const all = list.slice(0, 12).concat(ext.slice(0, 4));
    if (all.length) {   // 빈 결과는 기억하지 않는다
      cache[ckey] = all;
      const keys = Object.keys(cache); if (keys.length > 150) delete cache[keys[0]];
      store.set("cache2", cache);
    }
    renderResults(all);
  } catch (err) {
    box.innerHTML = `<div class="empty">지금은 찾지 못했어요.<br><small>${esc(err.message)}</small>
      <button class="btn2" id="openYT" style="width:100%">유튜브에서 찾기</button></div>`;
    $("#openYT").onclick = () => window.open("https://www.youtube.com/results?search_query=" + encodeURIComponent(query + " 노래방"), "_blank");
  }
}
function renderResults(list) {
  lastResults = list;
  const box = $("#results");
  if (!list.length) { box.innerHTML = `<div class="empty">찾은 노래방 영상이 없어요. 다른 말로 찾아 보세요.</div>`; return; }
  const row = (x, i) => `<div class="res${x.ext ? " ext" : ""}" data-res="${i}"><div class="th" style="background-image:url('${esc(x.th)}')"></div>
      <div class="m"><div class="t">${esc(x.title)}</div><div class="a">${esc(x.ch)}</div>${x.ext ? `<span class="ext-tag">유튜브 앱에서 열려요</span>` : ""}</div>
      <button class="star" data-star="${i}" aria-label="애창곡에 넣기">${favs.some(f => f.v === x.id) ? "★" : "☆"}</button></div>`;
  const inApp = list.map((x, i) => [x, i]).filter(([x]) => !x.ext), out = list.map((x, i) => [x, i]).filter(([x]) => x.ext);
  box.innerHTML = (inApp.length ? `<div class="res-h">노래방 영상 · 누르면 앱에서 바로 시작</div>` + inApp.map(([x, i]) => row(x, i)).join("") : "") +
    (out.length ? `<div class="res-h" style="margin-top:12px">TJ 노래방 등 · 누르면 유튜브 앱에서 열려요</div>` + out.map(([x, i]) => row(x, i)).join("") : "");
}
// 앱 안에서 못 트는 영상 → 유튜브 앱(안드로이드는 유튜브 앱으로 바로, 없으면 웹)
function openYouTube(id) {
  const web = "https://www.youtube.com/watch?v=" + id;
  if (/Android/i.test(navigator.userAgent))
    location.href = `intent://www.youtube.com/watch?v=${id}#Intent;package=com.google.android.youtube;scheme=https;S.browser_fallback_url=${encodeURIComponent(web)};end`;
  else window.open(web, "_blank");
}
let blockedId = null;
function showBlocked(s, id) {
  blockedId = id; $("#blockedSong").textContent = s ? `‘${s.t}’ ${s.a ? "· " + s.a : ""}` : "";
  $("#blocked").hidden = false;
}
$("#blockedOpen").addEventListener("click", () => { $("#blocked").hidden = true; if (blockedId) openYouTube(blockedId); });
$("#blockedClose").addEventListener("click", () => { $("#blocked").hidden = true; });
function resSong(x) {
  // 이 영상이 막히면 같은 검색의 다음 영상으로 넘어가게 예비로 붙인다(앱 안에서 되는 것만)
  const alt = lastResults.filter(y => y.id !== x.id && !y.ext).slice(0, 3).map(y => y.id);
  return lastMeta ? { t: lastMeta.t, a: lastMeta.a, v: x.id, alt } : { t: x.title.replace(/\[[^\]]*\]|\([^)]*\)|노래방|TJ|KY|Karaoke|MR/gi, "").replace(/\s+/g, " ").trim().slice(0, 30) || x.title, a: x.ch, v: x.id, alt };
}
$("#results").addEventListener("click", e => {
  const st = e.target.closest("[data-star]");
  if (st) {
    const x = lastResults[+st.dataset.star];
    if (favs.some(f => f.v === x.id)) { toast("이미 애창곡에 있어요"); return; }
    favs.push(resSong(x)); saveFavs(); st.textContent = "★"; toast("애창곡에 넣었어요 ❀");
    return;
  }
  const r = e.target.closest("[data-res]"); if (!r) return;
  const x = lastResults[+r.dataset.res];
  if (x.ext) { openYouTube(x.id); return; }
  play(resSong(x));
});

// ---------- 노래 부르기 ----------
let yt = null, ytReady = false, ytPlayerOK = false, wantId = null, song = null, altQ = [], startedAt = 0, finishing = false, tapT = null, cheerT = null;
// 플레이어는 앱을 켤 때 미리 만들어 둔다(첫 곡이 빨리 시작되게)
window.onYouTubeIframeAPIReady = () => {
  ytReady = true;
  yt = new YT.Player("yt", {
    width: "100%", height: "100%",
    // 유튜브 자체 조작 막대는 숨기고(controls 0) 앱 버튼(간주 점프·잠깐·노래 끝)으로 조작한다
    playerVars: { playsinline: 1, rel: 0, fs: 0, modestbranding: 1, iv_load_policy: 3, controls: 0, disablekb: 1 },
    events: {
      onReady: () => { ytPlayerOK = true; if (wantId) { const v = wantId; wantId = null; if (cur === "player") yt.loadVideoById(v); } },
      onStateChange: onState,
      onError: onErr
    }
  });
};
(() => { const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s); })();

function goFull() {
  const el = document.documentElement;
  try {
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : null;
    if (p && p.then) p.then(lockLand).catch(lockLand); else lockLand();
  } catch (e) { lockLand(); }
}
function lockLand() { try { screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape").catch(() => {}); } catch (e) {} }
function leaveFull() {
  try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (e) {}
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

function play(s) {
  if (!s || !s.v) return;
  unlockAudio();
  song = s; altQ = (s.alt || []).slice(); startedAt = 0; finishing = false;
  goFull();
  if (settings.cheer) {
    const k = KIDS[Math.floor(Math.random() * 3)];
    const msgs = ["할머니 화이팅!", "할머니 최고!", "할머니 사랑해요!", "멋지게 불러 주세요!", "할머니 노래 좋아요!"];
    $("#cheerFace").dataset.slot = k.k; applyPhotos();
    $("#cheerWho").textContent = k.n + " 응원";
    $("#cheerMsg").textContent = msgs[Math.floor(Math.random() * msgs.length)];
    show("cheer");
    cheerT = setTimeout(startVideo, 2000);
  } else startVideo();
}
$("#cheer").addEventListener("click", e => {
  if (cur !== "cheer") return;
  if (e.target.closest("#cheerExit")) { finishSong(false); return; }
  clearTimeout(cheerT); startVideo();
});

function startVideo() {
  clearTimeout(cheerT);
  if (finishing) return;
  show("player", cur !== "cheer");
  $("#tapPlay").hidden = true;
  $("#pTitle").textContent = song.t; $("#pArtist").textContent = song.a || "";
  $("#pFace").dataset.slot = KIDS[Math.floor(Math.random() * 3)].k; applyPhotos();
  $("#pauseBtn").textContent = "❚❚ 잠깐";
  sawLoading = false;
  if (ytPlayerOK) yt.loadVideoById(song.v); else wantId = song.v;
  clearTimeout(tapT);
  tapT = setTimeout(() => {
    if (cur !== "player" || startedAt) return;
    if (!ytPlayerOK) { toast("인터넷 연결을 확인해 주세요", 3000); finishSong(false, true); return; }
    // 자동 재생이 막혀 아무 움직임이 없을 때만(광고가 도는 중이면 띄우지 않음)
    if (!sawLoading) $("#tapPlay").hidden = false;
  }, ytPlayerOK ? 5000 : 15000);
  // 광고가 끝난 뒤 노래가 멈춘 채(시작 전) 있으면 재생을 눌러 준다(유튜브 조작 막대를 숨기면 저절로 안 이어질 때가 있음)
  clearInterval(nudgeT);
  nudgeT = setInterval(() => {
    if (cur !== "player" || startedAt || finishing) { clearInterval(nudgeT); return; }
    try { const s = yt.getPlayerState(); if (sawLoading && (s === -1 || s === 5)) yt.playVideo(); } catch (e) {}
  }, 3000);
}
let nudgeT = null;
window.tthLog = [];
let sawLoading = false;   // 불러오는 중(3)이 한 번이라도 오면 광고·영상이 도는 중 → [눌러서 시작]을 띄우지 않는다
function onState(ev) {
  tthLog.push("state " + ev.data);
  if (ev.data === 3) { sawLoading = true; $("#tapPlay").hidden = true; }
  if (ev.data === 1) { if (!startedAt) startedAt = Date.now(); $("#tapPlay").hidden = true; $("#pauseBtn").textContent = "❚❚ 잠깐"; }
  if (ev.data === 2) $("#pauseBtn").textContent = "▶ 계속";
  if (ev.data === 0 && cur === "player") finishSong(true);
}
function onErr(ev) {
  tthLog.push("error " + ev.data + " " + (yt.getVideoData ? yt.getVideoData().video_id : ""));
  if (altQ.length) { yt.loadVideoById(altQ.shift()); return; }
  const s = song;
  finishSong(false, true);
  showBlocked(s, s && s.v);   // 유튜브 앱으로 열기 / 다른 곡 고르기
}
$("#tapPlay").addEventListener("click", () => { $("#tapPlay").hidden = true; if (yt && yt.playVideo) yt.playVideo(); });
$("#stopBtn").addEventListener("click", () => finishSong(false));
$("#exitBtn").addEventListener("click", () => finishSong(false));
// 간주 점프: 간주 위치 정보가 없어 누를 때마다 10초씩 앞으로(지나치면 ⏪ 10초)
function seekBy(sec, btn) {
  if (!yt || !yt.getCurrentTime || !startedAt) return;
  const d = yt.getDuration() || 0, t = Math.max(0, yt.getCurrentTime() + sec);
  if (d && t > d - 3) return;
  yt.seekTo(t, true);
  btn.classList.add("done"); clearTimeout(btn._t); btn._t = setTimeout(() => btn.classList.remove("done"), 400);
}
$("#jumpBtn").addEventListener("click", e => seekBy(10, e.currentTarget));
$("#backBtn").addEventListener("click", e => seekBy(-10, e.currentTarget));
$("#pauseBtn").addEventListener("click", () => {
  if (!yt || !yt.getPlayerState) return;
  if (yt.getPlayerState() === 1) yt.pauseVideo(); else yt.playVideo();
});
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && cur === "player" && !finishing) finishSong(false);
});

function finishSong(ended, failed) {
  if (finishing) return; finishing = true;
  clearTimeout(cheerT); clearTimeout(tapT); wantId = null;
  let ratio = ended ? 1 : 0;
  try { if (!ended && startedAt && yt.getDuration && yt.getDuration() > 0) ratio = Math.min(1, yt.getCurrentTime() / yt.getDuration()); } catch (e) {}
  playRatio = ratio;
  try { yt && yt.stopVideo && yt.stopVideo(); } catch (e) {}
  leaveFull();
  const played = startedAt ? (Date.now() - startedAt) / 1000 : 0;
  if (song && played > 5) {
    recent = [song].concat(recent.filter(r => r.v !== song.v)).slice(0, 20);
    store.set("recent", recent);
  }
  if (!failed && (ended || played >= 20)) showScore(); else show("home");
}

// ---------- 점수: 손주 셋이 각각 주고 평균 ----------
// 마이크를 쓰지 않아 노래를 불렀는지는 알 수 없다. 끝까지 부른 정도로 기준을 잡고, 손주마다 조금씩 다르게 준다.
let playRatio = 1;
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function showScore() {
  show("score");
  $("#scoreSong").textContent = song ? `‘${song.t}’` : "";
  const rows = $$("#scoreRows .sc");
  const base = playRatio >= 0.9 ? rnd(76, 90) : playRatio >= 0.5 ? rnd(68, 80) : rnd(58, 70);
  const vals = KIDS.map(() => Math.min(99, Math.max(50, base + rnd(-6, 7))));
  rows.forEach(r => { r.classList.remove("show"); r.querySelector(".v").textContent = ""; });
  $("#avg").textContent = ""; $("#scoreMsg").textContent = "";
  rows.forEach((r, i) => setTimeout(() => {
    if (cur !== "score") return;
    r.querySelector(".v").textContent = vals[i]; r.classList.add("show");
  }, 500 + i * 800));
  setTimeout(() => {
    if (cur !== "score") return;
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / 3);
    let n = 0; const iv = setInterval(() => { n += 4; if (n >= avg) { n = avg; clearInterval(iv); } $("#avg").textContent = n; }, 30);
    const top = ["할머니, 가수 데뷔하셔도<br>되겠어요!", "와! 우리 할머니가<br>최고 가수예요!", "할머니 노래에<br>마음이 따뜻해져요!"];
    const mid = ["할머니 노래<br>또 듣고 싶어요!", "멋진 노래<br>고마워요, 할머니!", "한 곡 더 불러 주세요!"];
    const low = ["할머니, 끝까지<br>한 번 더 불러 주세요!", "다음 곡은 더 신나게<br>불러 주세요!"];
    const pickM = avg >= 88 ? top : avg >= 75 ? mid : low;
    $("#scoreMsg").innerHTML = pickM[Math.floor(Math.random() * pickM.length)];
    if (settings.clap) clap();
  }, 500 + 3 * 800);
}

// 박수 소리 (WebAudio, 마이크는 쓰지 않음)
let actx = null;
function unlockAudio() {
  try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) {}
}
function clap() {
  if (!actx) return;
  const len = Math.floor(actx.sampleRate * 0.03);
  const buf = actx.createBuffer(1, len, actx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const t0 = actx.currentTime + 0.05, dur = 2.6;
  for (let i = 0; i < 70; i++) {
    const t = t0 + Math.random() * dur;
    const src = actx.createBufferSource(); src.buffer = buf;
    const f = actx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 900 + Math.random() * 1600; f.Q.value = 0.9;
    const g = actx.createGain(); const fade = 1 - Math.max(0, (t - t0 - dur * 0.6) / (dur * 0.4));
    g.gain.value = (0.35 + Math.random() * 0.4) * fade;
    src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t);
  }
}
document.addEventListener("pointerdown", unlockAudio, { once: true });

// ---------- 설정 ----------
function renderSettings() {
  $("#setCheer").checked = settings.cheer; $("#setClap").checked = settings.clap; $("#setCarol").checked = settings.carol;
  const ks = $("#keyState"); ks.textContent = apiKey ? "연결됨" : "없음 ›"; ks.classList.toggle("ok", !!apiKey);
}
[["#setCheer", "cheer"], ["#setClap", "clap"], ["#setCarol", "carol"]].forEach(([sel, k]) =>
  $(sel).addEventListener("change", e => { settings[k] = e.target.checked; saveSettings(); }));

function renderEdit() {
  $("#editList").innerHTML = favs.map((s, i) => `<div class="ed"><div class="m"><div class="t">${esc(s.t)}</div><div class="a">${esc(s.a)}</div></div>
    <button data-up="${i}" ${i === 0 ? "disabled" : ""}>▲</button><button data-down="${i}" ${i === favs.length - 1 ? "disabled" : ""}>▼</button>
    <button class="del" data-del="${i}">빼기</button></div>`).join("") || `<div class="empty">애창곡이 비어 있어요.</div>`;
}
$("#editList").addEventListener("click", e => {
  const u = e.target.closest("[data-up]"), d = e.target.closest("[data-down]"), x = e.target.closest("[data-del]");
  if (u) { const i = +u.dataset.up; [favs[i - 1], favs[i]] = [favs[i], favs[i - 1]]; }
  else if (d) { const i = +d.dataset.down; [favs[i + 1], favs[i]] = [favs[i], favs[i + 1]]; }
  else if (x) { const i = +x.dataset.del; if (!confirm(`‘${favs[i].t}’을(를) 애창곡에서 뺄까요?`)) return; favs.splice(i, 1); }
  else return;
  saveFavs(); renderEdit();
});
$("#favReset").addEventListener("click", () => {
  if (!confirm("애창곡을 처음 목록으로 되돌릴까요?")) return;
  favs = clone(window.DEFAULT_FAVS); saveFavs(); renderEdit(); toast("처음 목록으로 되돌렸어요");
});

function ytId(u) {
  u = (u || "").trim();
  if (/^[\w-]{11}$/.test(u)) return u;
  const m = u.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}
$("#linkAdd").addEventListener("click", () => {
  const id = ytId($("#linkUrl").value), t = $("#linkTitle").value.trim(), a = $("#linkArtist").value.trim();
  const msg = $("#linkMsg");
  if (!id) { msg.textContent = "유튜브 링크를 알아보지 못했어요. 링크를 다시 붙여 넣어 주세요."; return; }
  if (!t) { msg.textContent = "노래 제목을 적어 주세요."; return; }
  if (favs.some(f => f.v === id)) { msg.textContent = "이미 애창곡에 있는 영상이에요."; return; }
  favs.push({ t, a: a || "", v: id, alt: [] }); saveFavs();
  $("#linkUrl").value = $("#linkTitle").value = $("#linkArtist").value = ""; msg.textContent = "";
  toast(`‘${t}’을(를) 애창곡에 넣었어요 ❀`); show("settings");
});

$("#keySave").addEventListener("click", async () => {
  const k = $("#keyIn").value.trim(), msg = $("#keyMsg");
  if (!k) { msg.textContent = "키를 붙여 넣어 주세요."; return; }
  msg.textContent = "시험하는 중…";
  try {
    const r = await fetch("https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=1&q=" + encodeURIComponent("만남 노래방") + "&key=" + encodeURIComponent(k));
    const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    apiKey = k; store.set("apikey", k); $("#keyIn").value = "";
    msg.textContent = "연결됐어요. 이제 앱 안에서 노래방 영상을 찾습니다.";
  } catch (err) { msg.textContent = "키가 동작하지 않아요: " + err.message; }
});
$("#keyDel").addEventListener("click", () => {
  if (!apiKey || !confirm("검색 키를 지울까요?")) return;
  apiKey = ""; store.set("apikey", ""); $("#keyMsg").textContent = "키를 지웠어요.";
});

// ---------- 시작 ----------
loadPhotos();
renderHome();
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
