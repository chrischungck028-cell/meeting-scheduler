(() => {
  const TZ_C = "Australia/Sydney";
  const TZ_N = "Asia/Hong_Kong";
  const HK_OFFSET_MIN = 8 * 60; // Hong Kong has no DST

  // Defaults used when the page is opened without a shared link.
  // Slots chosen from Chris's calendar (3–11 Dec 2026): free of timed events.
  const DEFAULT_STATE = {
    t: "BFA × Chris AI 補習班",
    d: "60",
    ec: "chrischungck028@gmail.com",
    en: "NigelAI@barefoot.asia",
    n: "會議文件：https://docs.google.com/document/d/1UEtlTDVPht_R0kVcp5mwc7OGquMl3ITXhobLOCmr9TU/edit?usp=sharing",
    s: [
      // Chris is in Sydney 4–9 Dec (CSAA 8–10 Dec). Flight HX018 leaves SYD 10 Dec 12:35 and lands HKG 19:35,
      // so no slot on 10 Dec. Return date still to be verified (11 Dec per dictation); 11 Dec slots are only valid if he is in HK.
      { id: "s1", date: "2026-12-04", time: "15:00", c: true, n: false }, // Fri, after landing 11:05 SYD; 18:00 SYD
      { id: "s2", date: "2026-12-06", time: "10:00", c: true, n: false }, // Sun, no timed events
      { id: "s3", date: "2026-12-11", time: "11:00", c: true, n: false }, // Fri, before 17:30 HK commitment
      { id: "s4", date: "2026-12-11", time: "15:00", c: true, n: false }, // Fri, ends 16:00 HK
    ],
  };

  const $ = (id) => document.getElementById(id);
  let state = null;

  // ---------- state in URL hash (both people open the same link and see the same data) ----------
  function encodeState(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodeState(str) {
    try {
      const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      return obj && Array.isArray(obj.s) ? obj : null;
    } catch {
      return null;
    }
  }
  function loadState() {
    const h = location.hash.replace(/^#/, "");
    const obj = h ? decodeState(h) : null;
    state = obj ? { ...DEFAULT_STATE, ...obj } : JSON.parse(JSON.stringify(DEFAULT_STATE));
  }
  function saveToHash() {
    history.replaceState(null, "", "#" + encodeState(state));
  }

  // ---------- time helpers ----------
  function hkToUtcMs(dateStr, timeStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const [hh, mm] = timeStr.split(":").map(Number);
    return Date.UTC(y, m - 1, d, hh, mm) - HK_OFFSET_MIN * 60 * 1000;
  }
  const fmtOpts = (tz) => ({
    timeZone: tz, year: "numeric", month: "numeric", day: "numeric",
    weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false,
  });
  function fmt(ms, tz) {
    return new Intl.DateTimeFormat("zh-HK", fmtOpts(tz)).format(new Date(ms));
  }
  function isoWithOffset(ms, tz) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
        timeZoneName: "longOffset",
      }).formatToParts(new Date(ms)).map((p) => [p.type, p.value])
    );
    const offset = (parts.timeZoneName || "GMT").replace("GMT", "") || "+00:00";
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
  }
  const sortKey = (s) => hkToUtcMs(s.date, s.time);
  const slotHK = (s) => fmt(sortKey(s), TZ_N);
  const slotSYD = (s) => fmt(sortKey(s), TZ_C);

  // ---------- clocks ----------
  function tickClocks() {
    const f = (tz) => new Intl.DateTimeFormat("zh-HK", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false, month: "numeric", day: "numeric", weekday: "short" }).format(new Date());
    $("clockSyd").textContent = f(TZ_C);
    $("clockHk").textContent = f(TZ_N);
  }

  // ---------- rendering ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function renderSlots() {
    const list = $("slotList");
    const sorted = [...state.s].sort((a, b) => sortKey(a) - sortKey(b));
    $("emptyHint").style.display = sorted.length ? "none" : "block";
    list.innerHTML = sorted.map((s) => `
      <div class="slot">
        <div class="times">
          <span class="hk">香港 ${esc(slotHK(s))}</span>
          <span class="syd">悉尼 ${esc(slotSYD(s))}</span>
        </div>
        <button class="del" type="button" data-del="${esc(s.id)}" aria-label="刪除此時段">刪除</button>
        <div class="switches">
          <label class="switch"><input type="checkbox" data-id="${esc(s.id)}" data-who="c" ${s.c ? "checked" : ""}><span class="track"></span>Chris 有空</label>
          <label class="switch"><input type="checkbox" data-id="${esc(s.id)}" data-who="n" ${s.n ? "checked" : ""}><span class="track"></span>Nigel 有空</label>
        </div>
      </div>`).join("");
  }

  function matches() {
    return state.s.filter((s) => s.c && s.n).sort((a, b) => sortKey(a) - sortKey(b));
  }

  function renderResult() {
    const both = matches();
    const oneSide = state.s.filter((s) => s.c !== s.n);
    const box = $("result");
    if (!state.s.length) {
      box.innerHTML = `<p class="headline wait">尚未加入時段</p>`;
    } else if (both.length) {
      box.innerHTML = `<p class="headline ok">兩人共同有空：${both.length} 個時段</p>
        <ul>${both.map((s) => `<li>香港 ${esc(slotHK(s))}　·　悉尼 ${esc(slotSYD(s))}</li>`).join("")}</ul>` +
        (oneSide.length ? `<p class="note">另有 ${oneSide.length} 個時段只有一方勾選。</p>` : "");
    } else {
      box.innerHTML = `<p class="headline wait">暫時未有共同時段</p>` +
        (oneSide.length ? `<p class="note">${oneSide.length} 個時段只有一方勾選，請雙方再確認。</p>` : "");
    }
    const sel = $("pickSlot");
    const prev = sel.value;
    sel.innerHTML = both.map((s) => `<option value="${esc(s.id)}">香港 ${esc(slotHK(s))}（悉尼 ${esc(slotSYD(s))}）</option>`).join("");
    if (prev && both.some((s) => s.id === prev)) sel.value = prev;
  }

  function renderInputs() {
    $("title").value = state.t || "";
    $("duration").value = state.d || "60";
    $("emailC").value = state.ec || "";
    $("emailN").value = state.en || "";
    $("notes").value = state.n || "";
  }

  function renderAll() {
    renderSlots();
    renderResult();
  }

  function readInputs() {
    state.t = $("title").value.trim();
    state.d = $("duration").value.trim() || "60";
    state.ec = $("emailC").value.trim();
    state.en = $("emailN").value.trim();
    state.n = $("notes").value.trim();
  }

  function setStatus(msg, bad) {
    const el = $("status");
    el.textContent = msg;
    el.classList.toggle("bad", !!bad);
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    setStatus(okMsg);
  }

  // ---------- events ----------
  ["title", "duration", "emailC", "emailN", "notes"].forEach((id) =>
    $(id).addEventListener("input", () => { readInputs(); saveToHash(); })
  );

  $("addSlot").addEventListener("click", () => {
    const date = $("newDate").value;
    const time = $("newTime").value;
    if (!date || !time) { setStatus("請先選擇日期及時間。", true); return; }
    state.s.push({ id: Math.random().toString(36).slice(2, 9), date, time, c: false, n: false });
    saveToHash(); renderAll(); setStatus("已加入時段。");
  });

  $("slotList").addEventListener("change", (e) => {
    const cb = e.target;
    if (cb.matches("input[type=checkbox][data-id]")) {
      const s = state.s.find((x) => x.id === cb.dataset.id);
      if (s) s[cb.dataset.who] = cb.checked;
      saveToHash(); renderAll();
    }
  });

  $("slotList").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-del]");
    if (!btn) return;
    state.s = state.s.filter((x) => x.id !== btn.dataset.del);
    saveToHash(); renderAll();
  });

  $("copyLink").addEventListener("click", () => {
    readInputs(); saveToHash();
    copyText(location.href, "已複製分享連結，傳俾對方即可。");
  });

  function buildPrompt() {
    readInputs();
    const chosen = state.s.find((s) => s.id === $("pickSlot").value);
    if (!chosen) return null;
    const ms = sortKey(chosen);
    const durMin = parseInt(state.d, 10) || 60;
    const endMs = ms + durMin * 60 * 1000;
    const attendees = [state.ec, state.en].filter(Boolean);
    const lines = [
      "請幫我用 Google Calendar 外掛建立一個會議，並自動加入 Google Meet 連結。",
      "",
      `會議主題：${state.t || "（未填）"}`,
      `開始（香港時間 Asia/Hong_Kong）：${isoWithOffset(ms, TZ_N)}`,
      `結束（香港時間 Asia/Hong_Kong）：${isoWithOffset(endMs, TZ_N)}`,
      `對應悉尼時間（Australia/Sydney）：${isoWithOffset(ms, TZ_C)} 至 ${isoWithOffset(endMs, TZ_C)}`,
      `會議長度：${durMin} 分鐘`,
      attendees.length ? `參加者電郵：${attendees.join(", ")}` : "參加者電郵：（未填，請先向我確認）",
    ];
    if (state.n) lines.push(`備註 / 議程：${state.n}`);
    lines.push(
      "",
      "要求：",
      "1. 建立 Google Calendar 活動，時區設為 Asia/Hong_Kong，並附上 Google Meet 會議連結。",
      "2. 邀請以上參加者，並發送邀請電郵。",
      "3. 完成後回覆：會議連結（Meet URL）、活動連結、以及兩地時間。",
      "4. 如以上資料有缺漏或衝突，請先問我，不要自行猜測。"
    );
    return lines.join("\n");
  }

  $("makePrompt").addEventListener("click", () => {
    const p = buildPrompt();
    if (!p) {
      $("promptOut").textContent = "（請先加入並勾選兩人都有空的時段）";
      $("copyPrompt").disabled = true;
      setStatus("未有共同時段可產生指令。", true);
      return;
    }
    $("promptOut").textContent = p;
    $("copyPrompt").disabled = false;
    setStatus("已產生指令。");
  });

  $("copyPrompt").addEventListener("click", () => copyText($("promptOut").textContent, "已複製指令，可貼去 ChatGPT。"));

  $("clearAll").addEventListener("click", () => {
    if (!confirm("確定清空所有時段及資料？")) return;
    state = { t: "", d: "60", ec: "", en: "", n: "", s: [] };
    saveToHash(); renderInputs(); renderAll();
    $("promptOut").textContent = "（未產生）";
    $("copyPrompt").disabled = true;
    setStatus("已清空。");
  });

  // ---------- init ----------
  loadState();
  renderInputs();
  renderAll();
  saveToHash();
  const tomorrow = new Date(Date.now() + 8 * 3600e3 + 24 * 3600e3).toISOString().slice(0, 10);
  $("newDate").value = tomorrow;
  tickClocks();
  setInterval(tickClocks, 30000);
})();
