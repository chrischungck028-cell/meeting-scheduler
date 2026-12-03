(() => {
  const TZ_C = "Australia/Sydney";
  const TZ_N = "Asia/Hong_Kong";
  const HK_OFFSET_MIN = 8 * 60; // Hong Kong has no DST

  const $ = (id) => document.getElementById(id);
  let state = { t: "", d: "60", ec: "", en: "", n: "", s: [] };

  // ---------- encoding helpers (state lives in the URL hash so both people see the same data) ----------
  function encodeState(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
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
  function loadFromHash() {
    const h = location.hash.replace(/^#/, "");
    if (!h) return;
    const obj = decodeState(h);
    if (obj) state = { ...state, ...obj };
  }
  function saveToHash() {
    history.replaceState(null, "", "#" + encodeState(state));
  }

  // ---------- time helpers ----------
  // Convert a Hong Kong local date+time to a real instant (UTC ms).
  function hkToUtcMs(dateStr, timeStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const [hh, mm] = timeStr.split(":").map(Number);
    return Date.UTC(y, m - 1, d, hh, mm) - HK_OFFSET_MIN * 60 * 1000;
  }
  function fmt(ms, tz) {
    return new Intl.DateTimeFormat("zh-HK", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false,
    }).format(new Date(ms));
  }
  // ISO-like string with the correct offset for the given zone at that instant.
  function isoWithOffset(ms, tz) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
        timeZoneName: "longOffset",
      }).formatToParts(new Date(ms)).map((p) => [p.type, p.value])
    );
    const off = (parts.timeZoneName || "GMT+00:00").replace("GMT", "") || "+00:00";
    const offset = off === "" ? "+00:00" : off;
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
  }
  function slotLabelHK(s) { return fmt(hkToUtcMs(s.date, s.time), TZ_N); }
  function slotLabelSYD(s) { return fmt(hkToUtcMs(s.date, s.time), TZ_C); }

  // ---------- rendering ----------
  function renderTable() {
    const tbody = $("slotTable").querySelector("tbody");
    tbody.innerHTML = "";
    const sorted = [...state.s].sort((a, b) => hkToUtcMs(a.date, a.time) - hkToUtcMs(b.date, b.time));
    $("emptyHint").style.display = sorted.length ? "none" : "block";
    sorted.forEach((s) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${slotLabelHK(s)}</td>
        <td>${slotLabelSYD(s)}</td>
        <td><label class="toggle ${s.c ? "on-c" : ""}"><input type="checkbox" data-id="${s.id}" data-who="c" ${s.c ? "checked" : ""}> Chris</label></td>
        <td><label class="toggle ${s.n ? "on-n" : ""}"><input type="checkbox" data-id="${s.id}" data-who="n" ${s.n ? "checked" : ""}> Nigel</label></td>
        <td><button class="danger" data-del="${s.id}">刪除</button></td>`;
      tbody.appendChild(tr);
    });
  }

  function matches() {
    return state.s
      .filter((s) => s.c && s.n)
      .sort((a, b) => hkToUtcMs(a.date, a.time) - hkToUtcMs(b.date, b.time));
  }

  function renderResult() {
    const both = matches();
    const oneSide = state.s.filter((s) => s.c !== s.n);
    const box = $("result");
    if (!state.s.length) {
      box.className = "hint";
      box.textContent = "尚未加入時段。";
    } else if (both.length) {
      box.className = "";
      box.innerHTML = `<p class="match">兩人共同有空的時段：${both.length} 個</p>` +
        both.map((s) => `<div>• 香港 ${slotLabelHK(s)}　｜　悉尼 ${slotLabelSYD(s)}</div>`).join("");
    } else {
      box.className = "hint";
      box.textContent = "暫時未有共同時段。" + (oneSide.length ? "（部分時段只有一方勾選）" : "");
    }
    if (oneSide.length && both.length) {
      box.innerHTML += `<p class="hint">尚有 ${oneSide.length} 個時段只有一方勾選。</p>`;
    }
    // dropdown for the chosen slot
    const sel = $("pickSlot");
    const prev = sel.value;
    sel.innerHTML = "";
    both.forEach((s) => {
      const o = document.createElement("option");
      o.value = s.id;
      o.textContent = `香港 ${slotLabelHK(s)}（悉尼 ${slotLabelSYD(s)}）`;
      sel.appendChild(o);
    });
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
    renderTable();
    renderResult();
  }

  // ---------- events ----------
  function readInputs() {
    state.t = $("title").value.trim();
    state.d = $("duration").value.trim() || "60";
    state.ec = $("emailC").value.trim();
    state.en = $("emailN").value.trim();
    state.n = $("notes").value.trim();
  }

  ["title", "duration", "emailC", "emailN", "notes"].forEach((id) =>
    $(id).addEventListener("input", () => { readInputs(); saveToHash(); })
  );

  $("addSlot").addEventListener("click", () => {
    const date = $("newDate").value;
    const time = $("newTime").value;
    if (!date || !time) { setStatus("請先選擇日期及時間。", true); return; }
    const id = Math.random().toString(36).slice(2, 9);
    state.s.push({ id, date, time, c: false, n: false });
    saveToHash(); renderAll(); setStatus("已加入時段。");
  });

  $("slotTable").addEventListener("change", (e) => {
    const cb = e.target;
    if (cb.matches("input[type=checkbox][data-id]")) {
      const s = state.s.find((x) => x.id === cb.dataset.id);
      if (s) s[cb.dataset.who] = cb.checked;
      saveToHash(); renderAll();
    }
  });

  $("slotTable").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-del]");
    if (!btn) return;
    state.s = state.s.filter((x) => x.id !== btn.dataset.del);
    saveToHash(); renderAll();
  });

  function setStatus(msg, bad) {
    const el = $("status");
    el.textContent = msg;
    el.style.color = bad ? "var(--bad)" : "var(--ok)";
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(okMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
      setStatus(okMsg);
    }
  }

  $("copyLink").addEventListener("click", () => {
    readInputs(); saveToHash();
    copyText(location.href.split("#")[0] + "#" + encodeState(state), "已複製分享連結（將此連結傳俾對方）。");
  });

  function buildPrompt() {
    readInputs();
    const sel = $("pickSlot");
    const chosen = state.s.find((s) => s.id === sel.value);
    if (!chosen) return null;
    const ms = hkToUtcMs(chosen.date, chosen.time);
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
      state.n ? `備註 / 議程：${state.n}` : "",
      "",
      "要求：",
      "1. 建立 Google Calendar 活動，時區設為 Asia/Hong_Kong，並附上 Google Meet 會議連結。",
      "2. 邀請以上參加者，並發送邀請電郵。",
      "3. 完成後回覆：會議連結（Meet URL）、活動連結、以及兩地時間。",
      "4. 如以上資料有缺漏或衝突，請先問我，不要自行猜測。",
    ].filter((l) => l !== null);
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
    if (!confirm("確定清空所有資料？")) return;
    state = { t: "", d: "60", ec: "", en: "", n: "", s: [] };
    saveToHash(); renderInputs(); renderAll();
    $("promptOut").textContent = "（未產生）";
    $("copyPrompt").disabled = true;
    setStatus("已清空。");
  });

  // ---------- init ----------
  loadFromHash();
  renderInputs();
  renderAll();
  // default date input = tomorrow (HK)
  const tomorrow = new Date(Date.now() + 8 * 3600e3 + 24 * 3600e3).toISOString().slice(0, 10);
  $("newDate").value = tomorrow;
})();
