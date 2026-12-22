/*
@Author：TG@ZenMoFiShi
@Version：1.0.0
*/
(async () => {
  const CACHE_KEY = "YouTubeCaptionAITranslationCacheV3";
  const STATUS_KEY = "YouTubeCaptionAIStatus";
  const JOBS_KEY = "YouTubeCaptionJobsV1";
  const WORK_BUDGET_MS = 48000;
  const HARD_EXIT_MS = 55000;
  const SYS = "Translate the original field of each texts item into Simplified Chinese. Return only a JSON object with texts items containing the unchanged string id and a translation field. Omit the original field from your output.";
  const PROVIDERS = [
    { id: "baidu", api: "https://baidu-translate.maganmagfeca98008.workers.dev/v1/chat/completions", key: "bdcf_d3UTGRm-Y5_IAkT7WDt2hIGBsdZDNEHqRJfxKwLT4P8", model: "baidu-translate", batchSize: 35, maxChars: 2200, concurrency: 4, estMs: 8000, timeoutMs: 9500 },
    { id: "glm", api: "https://para-fw-subtitles.maganmagfeca98008.workers.dev/v1/chat/completions", key: "fwpara_gasbglI3BxKx4Tt0Z5r2KPg3tWoFvo_PwtwXTxmjSyA", model: "GLM-4-Flash-250414", batchSize: 6, maxChars: 800, concurrency: 12, estMs: 5500, timeoutMs: 9500 }
  ];

  function readJSON(key, fallback) {
    try {
      const s = $prefs.valueForKey(key);
      return s ? JSON.parse(s) : fallback;
    } catch {
      return fallback;
    }
  }
  function writeJSON(key, obj) {
    try { $prefs.setValueForKey(JSON.stringify(obj), key); } catch {}
  }
  function aiError(code) {
    const e = new Error(code);
    e.code = code;
    return e;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function ytCaptionXMLDecode(value) {
    return value.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi, (full, entity) => {
      const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
      if (entity[0] !== "#") return named[entity.toLowerCase()] ?? full;
      const number = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return number >= 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff) ? String.fromCodePoint(number) : full;
    });
  }
  function ytCaptionXMLEncode(value) {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function ytCaptionPlainText(value) {
    return value.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").replace(/\s+/g, " ").trim();
  }
  function ytCaptionDocument(body) {
    const texts = [],
      ids = new Map();
    const record = (value) => {
      const text = ytCaptionPlainText(value);
      if (!text) return -1;
      if (ids.has(text)) return ids.get(text);
      const index = texts.length;
      texts.push(text);
      ids.set(text, index);
      return index;
    };
    if (/^\s*\{/.test(body)) {
      const document = JSON.parse(body);
      if (!Array.isArray(document.events)) return null;
      const entries = [];
      for (const event of document.events) {
        if (!Array.isArray(event.segs)) continue;
        const index = record(event.segs.map((segment) => segment.utf8 || "").join(""));
        if (index >= 0) entries.push({ event, index });
      }
      return { texts, render: (translated) => {
        for (const { event, index } of entries) {
          const segment = { ...event.segs[0], utf8: translated[index] };
          if (segment.tOffsetMs !== undefined) segment.tOffsetMs = 0;
          event.segs = [segment];
        }
        return JSON.stringify(document);
      } };
    }
    if (!/<(?:timedtext|transcript)(?:\s|>)/.test(body)) return null;
    const entries = [];
    const pattern = /<(p|text)\b[^>]*>([\s\S]*?)<\/\1>/g;
    let match;
    while ((match = pattern.exec(body))) {
      if (/<[^>]*<!\[CDATA\[/.test(match[2])) return null;
      const content = match[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, text) => ytCaptionXMLEncode(text));
      const index = record(ytCaptionXMLDecode(content.replace(/<[^>]+>/g, "")));
      if (index < 0) continue;
      entries.push({ start: match.index, end: pattern.lastIndex, open: match[0].slice(0, match[0].indexOf(">") + 1), close: "</" + match[1] + ">", index });
    }
    return { texts, render: (translated) => {
      const chunks = [];
      let offset = 0;
      for (const entry of entries) {
        chunks.push(body.slice(offset, entry.start), entry.open, ytCaptionXMLEncode(translated[entry.index]), entry.close);
        offset = entry.end;
      }
      chunks.push(body.slice(offset));
      return chunks.join("");
    } };
  }
  function ytCaptionCacheId(body, url) {
    let a = 2166136261,
      b = 5381;
    for (let i = 0; i < body.length; i++) {
      const code = body.charCodeAt(i);
      a = Math.imul(a ^ code, 16777619);
      b = Math.imul(b, 33) ^ code;
    }
    const video = /[?&]v=([A-Za-z0-9_-]{11})(?:&|$)/.exec(url)?.[1] || "caption";
    return video + ":" + (a >>> 0).toString(16) + ":" + (b >>> 0).toString(16) + ":" + body.length;
  }

  function stayParse(content, items) {
    let s = String(content || "").trim();
    const fence = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (fence) s = fence[1].trim();
    const obj = JSON.parse(s);
    const arr = Array.isArray(obj) ? obj : obj && (obj.texts || obj.data || obj.translations);
    if (!Array.isArray(arr)) throw aiError("stay_rows_invalid");
    const values = new Map();
    const seen = new Set();
    for (const x of arr) {
      if (!x || typeof x !== "object" || Array.isArray(x)) continue;
      const rawId = x.id != null ? x.id : (x.i != null ? x.i : "");
      const idStr = String(rawId);
      if (!/^[1-9]\d*$/.test(idStr)) continue;
      const pos = Number(idStr) - 1;
      if (pos < 0 || pos >= items.length || seen.has(pos)) continue;
      seen.add(pos);
      const rawText = x.translation != null ? x.translation : (x.t != null ? x.t : x.translatedText);
      if (typeof rawText !== "string") continue;
      const cleaned = ytCaptionPlainText(rawText);
      if (!cleaned) continue;
      const orig = items[pos][1];
      const hasLatin = /[A-Za-z]{2,}/.test(orig);
      if (hasLatin && cleaned.trim() === orig.trim() && !/[\u3400-\u9fff]/.test(cleaned)) continue;
      values.set(items[pos][0], cleaned);
    }
    if (!values.size) throw aiError("stay_empty");
    return values;
  }

  async function stayRequest(items, provider) {
    const body = {
      model: provider.model,
      messages: [
        { role: "system", content: SYS },
        { role: "user", content: JSON.stringify({ texts: items.map((it, i) => ({ id: String(i + 1), original: it[1] })) }) }
      ],
      response_format: { type: "json_object" },
      max_tokens: 4096,
      temperature: 0.2,
      stream: false
    };
    let timer = null;
    try {
      const response = await Promise.race([
        $task.fetch({
          url: provider.api,
          method: "POST",
          headers: {
            Authorization: "Bearer " + provider.key,
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0"
          },
          body: JSON.stringify(body),
          opts: { redirection: true, "auto-cookie": false }
        }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(aiError(provider.id + "_timeout")), provider.timeoutMs || 9500);
        })
      ]);
      const status = Number(response && (response.statusCode !== undefined ? response.statusCode : response.status));
      const raw = typeof response?.body === "string" ? response.body : "";
      if (status !== 200) throw aiError(provider.id + "_http_" + (Number.isFinite(status) ? status : "err"));
      let parsed;
      try { parsed = JSON.parse(raw); }
      catch { throw aiError(provider.id + "_json_invalid"); }
      if (parsed && parsed.error) throw aiError(provider.id + "_api_error");
      const content = parsed && parsed.choices && parsed.choices[0] && parsed.choices[0].message && parsed.choices[0].message.content;
      if (typeof content !== "string" || !content.trim()) throw aiError(provider.id + "_empty");
      return stayParse(content, items);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function translateMissing(texts, translated, deadlineAt, aliveFn, onBatch) {
    const pending = new Map();
    for (let i = 0; i < texts.length; i++) {
      if (!translated[i] && texts[i].length <= 4000) pending.set(i, texts[i]);
    }
    if (!pending.size) return { done: translated.filter(Boolean).length, lastError: null, used: [], disabled: [] };
    const inFlight = new Set();
    const inFlightByProvider = {};
    const disabled = new Set();
    const strikes = {};
    const itemFails = new Map();
    const used = new Set();
    let lastError = null;

    const pullSlice = (p) => {
      const slice = [];
      let chars = 0;
      for (const [idx, text] of pending) {
        if (inFlight.has(idx)) continue;
        if (slice.length && (slice.length >= (p.batchSize || 10) || chars + text.length > (p.maxChars || 1200))) break;
        slice.push([idx, text]);
        chars += text.length;
      }
      return slice;
    };

    const worker = async () => {
      while (aliveFn() && Date.now() < deadlineAt) {
        if (!pending.size) {
          if (!inFlight.size) break;
          await sleep(100);
          continue;
        }
        const now = Date.now();
        let chosen = null;
        for (const p of PROVIDERS) {
          if (disabled.has(p.id)) continue;
          if ((inFlightByProvider[p.id] || 0) >= (p.concurrency || 4)) continue;
          const slice = pullSlice(p);
          if (!slice.length) continue;
          const est = Math.max(2500, Math.round((p.estMs || 6000) * slice.length / (p.batchSize || 10)));
          if (now + est > deadlineAt) continue;
          chosen = { p, slice };
          break;
        }
        if (!chosen) {
          const anyEnabled = PROVIDERS.some((p) => !disabled.has(p.id));
          if (!anyEnabled || now + 400 >= deadlineAt) break;
          await sleep(120);
          continue;
        }
        const p = chosen.p, slice = chosen.slice;
        for (const [idx] of slice) inFlight.add(idx);
        inFlightByProvider[p.id] = (inFlightByProvider[p.id] || 0) + 1;
        try {
          const res = await stayRequest(slice, p);
          used.add(p.id);
          strikes[p.id] = 0;
          for (const [idx, txt] of res) {
            if (!translated[idx] && pending.has(idx) && typeof txt === "string" && txt) {
              translated[idx] = txt;
              pending.delete(idx);
            }
          }
          for (const [idx] of slice) {
            if (!pending.has(idx)) continue;
            const f = (itemFails.get(idx) || 0) + 1;
            itemFails.set(idx, f);
            if (f >= 2) pending.delete(idx);
          }
          onBatch(used);
        } catch (error) {
          lastError = error && error.code ? error.code : "network_error";
          const code = String(lastError);
          if (/_http_(401|403|404|502)\b/.test(code) || /_api_error$/.test(code)) {
            disabled.add(p.id);
          } else {
            strikes[p.id] = (strikes[p.id] || 0) + 1;
            if (strikes[p.id] >= 3) disabled.add(p.id);
          }
        } finally {
          for (const [idx] of slice) inFlight.delete(idx);
          inFlightByProvider[p.id] = Math.max(0, (inFlightByProvider[p.id] || 1) - 1);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(12, Math.max(1, pending.size)) }, worker));
    return { done: translated.filter((v) => typeof v === "string" && v.length).length, lastError, used: Array.from(used), disabled: Array.from(disabled) };
  }

  let exited = false;
  let persistNow = () => {};
  const safeDone = () => {
    if (exited) return;
    exited = true;
    try { persistNow(true); } catch {}
    $done();
  };
  const hardTimer = setTimeout(safeDone, HARD_EXIT_MS);

  try {
    const t0 = Date.now();
    const hardEnd = t0 + WORK_BUDGET_MS;
    const alive = () => !exited;
    const prevCache = readJSON(CACHE_KEY, { entries: [] });
    const store = Array.isArray(prevCache?.entries) ? prevCache.entries.slice() : [];
    persistNow = (force) => {
      try {
        const clean = store.filter((e) => e && typeof e.key === "string" && Array.isArray(e.translations) && e.translations.some(Boolean));
        if (!clean.length) return;
        let value = JSON.stringify({ entries: clean.slice(-4) });
        if (value.length > 220000) value = JSON.stringify({ entries: clean.slice(-2) });
        if (value.length > 220000) value = JSON.stringify({ entries: clean.slice(-1) });
        if (value.length <= 220000) $prefs.setValueForKey(value, CACHE_KEY);
      } catch {}
    };
    let lastPersistAt = 0, lastStatusAt = 0;
    const persistThrottled = () => {
      const now = Date.now();
      if (now - lastPersistAt >= 1000) {
        lastPersistAt = now;
        persistNow(true);
      }
    };
    const statusWrite = (stage, code, model, done, total, force) => {
      const now = Date.now();
      if (!force && now - lastStatusAt < 1200) return;
      lastStatusAt = now;
      writeJSON(STATUS_KEY, { stage, code, model, done, total });
    };

    const q = readJSON(JOBS_KEY, { jobs: [] });
    const jobs = (Array.isArray(q?.jobs) ? q.jobs : [])
      .filter((j) => j && typeof j.url === "string" && j.url.startsWith("https://"))
      .sort((a, b) => (b.at || 0) - (a.at || 0))
      .slice(0, 6);

    if (!jobs.length) {
      console.log("YouTube caption worker: idle");
      clearTimeout(hardTimer);
      safeDone();
      return;
    }

    let processedAny = false;
    for (const job of jobs) {
      if (!alive() || Date.now() >= hardEnd) break;
      const remaining = hardEnd - Date.now();
      if (remaining < 12000 && processedAny) break;
      let body = "", fetchStatus = 0;
      try {
        const timerP = new Promise((_, rej) => setTimeout(() => rej(new Error("fetch_timeout")), 10000));
        const res = await Promise.race([
          $task.fetch({ url: job.url, method: "GET", headers: { "User-Agent": "Mozilla/5.0" } }),
          timerP
        ]);
        fetchStatus = Number(res && (res.statusCode !== undefined ? res.statusCode : res.status));
        body = typeof res?.body === "string" ? res.body : "";
      } catch (e) {
        console.log("YouTube caption worker: fetch failed " + String(e && (e.message || e)));
        continue;
      }
      if (fetchStatus !== 200 || !body) {
        console.log("YouTube caption worker: fetch status " + fetchStatus);
        continue;
      }
      const doc = ytCaptionDocument(body);
      if (!doc || !doc.texts || !doc.texts.length) {
        console.log("YouTube caption worker: unparsed caption body");
        continue;
      }
      const total = doc.texts.length;
      const key = "yt-sub-v3:" + ytCaptionCacheId(body, job.url);
      const existingIdx = store.findIndex((e) => e && e.key === key);
      const saved = existingIdx >= 0 && Array.isArray(store[existingIdx].translations) ? store[existingIdx].translations : [];
      const translated = doc.texts.map((_, i) => typeof saved[i] === "string" && saved[i] ? saved[i] : null);
      const countDone = () => translated.filter((v) => typeof v === "string" && v.length).length;
      if (countDone() === total) {
        console.log("YouTube caption worker: already complete " + total + "/" + total);
        continue;
      }
      const doneStart = countDone();
      const entry = { key, at: Date.now(), translations: translated };
      if (existingIdx >= 0) store.splice(existingIdx, 1);
      store.push(entry);
      processedAny = true;

      const usedNames = new Set();
      const r = await translateMissing(doc.texts, translated, hardEnd, alive, (used) => {
        for (const u of used) usedNames.add(u);
        entry.at = Date.now();
        entry.translations = translated;
        persistThrottled();
        statusWrite("translating", null, usedNames.size ? Array.from(usedNames).join("+") : "baidu+glm", countDone(), total, false);
      });
      entry.at = Date.now();
      entry.translations = translated;
      persistNow(true);
      lastPersistAt = Date.now();
      const doneNow = countDone();
      const modelLabel = r.used.length ? r.used.join("+") : (usedNames.size ? Array.from(usedNames).join("+") : "baidu+glm");
      const full = doneNow === total;
      statusWrite(full ? "complete" : (doneNow > 0 ? "partial" : "failed"), full ? null : (r.lastError || "partial_budget"), modelLabel, doneNow, total, true);
      console.log("YouTube caption worker: done=" + doneNow + "/" + total + " delta=" + (doneNow - doneStart) + " ms=" + (Date.now() - t0) + " err=" + (r.lastError || "none") + " disabled=" + (r.disabled || []).join(","));
      if (full && doneStart < total) {
        try {
          const vid = (/[?&]v=([A-Za-z0-9_-]{11})/.exec(job.url) || [])[1] || "";
          $notify("YouTube 字幕翻译完成", "本片 " + total + " 条字幕已全部翻译完成", "视频 " + vid + "：重新选择一次「中文（简体，自动翻译）」字幕轨道即可完整显示。");
        } catch {}
      }
      if (Date.now() >= hardEnd - 5000) break;
    }
  } catch (e) {
    console.log("YouTube caption worker: error " + String(e && (e.stack || e)));
  }
  clearTimeout(hardTimer);
  safeDone();
})();
