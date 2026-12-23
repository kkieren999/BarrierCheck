// Keep the question, answer and optional context in this inspection's memory only.
(function (w) {
  "use strict";

  const sections = { details: "Details", barrier: "Barrier", climbability: "NCZ", gate: "Gate", safety: "Safety", summary: "Summary" };
  let session;

  function measurementLabel(m) {
    return m.replace(/[A-Z]/g, c => " " + c.toLowerCase()).replace(/^./, c => c.toUpperCase());
  }

  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function link(text, url) {
    const el = node("a", text);
    // Only call with links from the bundled register, never with generated URLs.
    if (/^https:\/\//i.test(url)) {
      el.href = url;
      el.target = "_blank";
      el.rel = "noopener noreferrer";
    }
    return el;
  }

  function scope() {
    if (!w.inspectionStarted || !w.currentInspectionId || !w.firebaseUser?.uid) return "";
    return JSON.stringify([w.firebaseUser.uid, w.currentInspectionId]);
  }

  function reset() {
    leave();
    session = null;
    document.getElementById("ask")?.replaceChildren();
  }

  function leave() {
    if (!session) return;
    session.active = false;
    session.request++;
    session.measure.value = "";
    if (session.busy) {
      session.setBusy(false);
      session.notice.textContent = "You left before the reply arrived. Ask again to retry.";
    }
  }

  function enter(previousTab) {
    const root = document.getElementById("ask");
    if (!root) return;
    const key = scope();
    if (!key || session?.key !== key) reset();
    if (!key) return;
    if (!w.BarrierSources || !w.BarrierSearch) {
      root.textContent = "The reference library could not load. Reconnect and refresh BarrierCheck.";
      return;
    }
    if (!session) session = build(root, key);
    const s = session;
    s.active = true;
    if (sections[previousTab]) s.previous = previousTab;
    s.back.textContent = "← Return to " + sections[s.previous];
    s.measure.replaceChildren(new Option("No measurement", ""));
    for (const m of new Set(w.barrierMeasurements?.() || [])) {
      if (typeof m === "string") s.measure.add(new Option(measurementLabel(m), m));
    }
    s.connection();
  }

  function build(root, key) {
    const library = w.BarrierSources;
    const get = id => root.querySelector("#ask-" + id);
    const fieldCards = w.BarrierSearch.cards || library.cards;
    const byId = new Map(fieldCards.map(c => [c.id, c]));
    const sources = new Map(library.sources.map(c => [c.id, c]));
    // This template is static. Questions, model output, and sources use textContent.
    root.innerHTML = `
      <div class="ask-top">
        <h2>Ask BarrierAI</h2>
        <button id="ask-reset" type="button" hidden>Clear chat</button>
      </div>
      <p class="ask-sub">Queensland pool safety · <span id="ask-status"></span></p>
      <div id="ask-thread" role="log" aria-label="Questions and references"></div>
      <form id="ask-form" autocomplete="off">
        <label for="ask-question" id="ask-label">What would you like to check?</label>
        <textarea id="ask-question" rows="3" maxlength="500" required autocomplete="off"
          placeholder="Does the CPR sign have to be attached to the fence?" aria-describedby="ask-privacy"></textarea>
        <label class="ask-measure" hidden>Include one measurement
          <select id="ask-measure" autocomplete="off"></select>
        </label>
        <div class="ask-tools">
          <label><input id="ask-local" type="checkbox" autocomplete="off"> Search only</label>
          <button id="ask-send" type="submit">Ask</button>
        </div>
        <div id="ask-notice" role="status"></div>
        <p id="ask-privacy"></p>
      </form>
      <button id="ask-back" type="button"></button>
      <div id="ask-suggestions">
        <h3>Try a question</h3>
      </div>
      <details id="ask-library">
        <summary>References and field notes</summary>
        <p class="ask-sub" id="ask-version"></p>
        <div id="ask-cards"></div>
        <h3>Source documents</h3>
        <p class="ask-sub">Links need a connection. Link-only material is excluded from AI answers.</p>
        <div id="ask-docs"></div>
      </details>
      <p class="ask-disclaimer">Check the original clause before deciding. Replies do not change your findings or customer report.</p>`;
    const form = get("form"), question = get("question"), send = get("send");
    const local = get("local"), thread = get("thread"), clear = get("reset");
    const s = {
      key, active: false, previous: "details", topic: "", request: 0, busy: false,
      back: get("back"), measure: get("measure"), notice: get("notice"),
      connection, setBusy
    };
    const connected = () => navigator.onLine !== false && w.barrierAIAvailable?.() === true;
    const localOnly = () => !connected() || local.checked || local.parentElement.hidden;

    function connection() {
      const offline = navigator.onLine === false;
      // Do not send an offline draft automatically when reception returns.
      if (connected() && local.parentElement.hidden && question.value.trim()) local.checked = true;
      local.disabled = !connected() || s.busy;
      local.parentElement.hidden = !connected();
      get("status").textContent = offline ? "Offline references" : localOnly() ? "On-device reference search" : "Inspection assistant";
      s.measure.parentElement.hidden = s.measure.options.length < 2;
      s.measure.disabled = s.busy;

      get("privacy").textContent = localOnly()
        ? (connected() ? "" : offline ? "You're offline. " : "AI answers aren’t connected. ") +
          "Search uses field notes on this device. No question or measurement is sent."
        : "Your question, follow-up topic and any selected measurement may go to OpenAI. Leave out client details, addresses and restricted text.";
      send.textContent = s.busy ? "Checking…" : localOnly() ? "Search" : "Ask";
    }

    function setBusy(value) {
      s.busy = value;
      question.readOnly = value;
      send.disabled = value;
      form.setAttribute("aria-busy", String(value));
      connection();
    }

    function evidence(el, cards) {
      const refs = node("div", "", "ask-refs");
      for (const card of cards) {
        const source = sources.get(card.source);
        refs.append(link(source.title + " · " + card.section + " ↗", card.url || source.url));
      }
      el.append(refs);
    }

    function answer(parent, title, text, check, cards) {
      const panel = node("div", "", "ask-answer");
      panel.append(node("h3", title), node("p", text));
      if (check) {
        const next = node("p");
        next.append(node("strong", "Check next  "), document.createTextNode(check));
        panel.append(next);
      }
      if (cards.length) evidence(panel, cards);
      parent.append(panel);
    }

    get("version").textContent = "Reference set " + library.version + " · Check current editions and effective dates.";
    get("version").append(" Legislative summaries adapted from the State of Queensland under ",
      link("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"), ".");
    for (const card of fieldCards) {
      const detail = node("details");
      detail.append(node("summary", card.title));
      answer(detail, sources.get(card.source)?.type === "link" ? "Source locator" : "Field note", card.answer, card.check, [card]);
      get("cards").append(detail);
    }
    for (const source of library.sources) {
      const item = node("div");
      item.append(link(source.title + " ↗", source.url),
        node("p", [source.publisher, source.edition, source.type === "link" ? "Link only" : "Selected sections"].filter(Boolean).join(" · ")),
        node("p", source.rights));
      get("docs").append(item);
    }

    function valid() {
      return session === s && s.active && scope() === key;
    }

    function renderReply(turn, response, fallback, reason) {
      const ids = Array.isArray(response?.ids) ? response.ids : [];
      const cards = ids.map(id => byId.get(id));
      const known = cards.length > 0 && cards.every(card => card && sources.get(card.source)?.type === "legislation");
      const ai = response?.mode === "ai" && known && typeof response.answer === "string" && response.answer.trim();
      const prompt = response?.clarification || (!ai && !known && fallback.clarification);
      s.topic = "";
      if (prompt) {
        if (known && response?.mode === "ai") s.topic = cards[0].id;
        answer(turn, /\?/.test(prompt) ? "More detail needed" : "Check the original source", prompt, "", []);
      } else if (ai) {
        answer(turn, "AI-selected guidance · Verify the source", response.answer, response.check, cards);
        s.topic = cards[0].id;
      } else {
        const matches = known ? cards : fallback.cards;
        if (matches.length) {
          turn.append(node("p", reason || "Related reference notes", "ask-caption"));
          for (const c of matches.slice(0, 3)) answer(turn, c.title, c.answer, c.check, [c]);
          if (sources.get(matches[0].source)?.type === "legislation") s.topic = matches[0].id;
        } else {
          answer(turn, "No verified answer", reason || "I couldn’t verify this from the available notes.",
            "Try a more specific topic or open the source documents below.", []);
        }
      }
      get("label").textContent = s.topic ? "Follow up on “" + byId.get(s.topic).title + "” or ask a new question" : "What would you like to check?";
    }

    async function submit(event) {
      event.preventDefault();
      if (!valid() || s.busy) return;
      const text = question.value.trim();
      if (!text) { question.focus(); return; }
      const offline = localOnly();
      const measurement = s.measure.value;
      const payload = {question: text, topic: s.topic, measurement};
      const fallback = w.BarrierSearch.lookup(text, s.topic, measurement);
      const id = ++s.request;
      setBusy(true);
      s.notice.textContent = "Checking Queensland references…";
      clear.hidden = false;
      get("suggestions").hidden = true;
      let response, timer, reason = offline ? "On-device reference search" : "";
      // Link-only referrals and local clarification prompts have no AI evidence.
      const localReferral = fallback.cards.length && fallback.cards.every(card => sources.get(card.source)?.type === "link");
      if (localReferral) reason = "Source locator · Check the original document";
      if (!offline && !localReferral && !fallback.clarification) {
        try {
          response = await Promise.race([
            w.callFirebaseFunction("askBarrierAI", payload),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Timeout")), 22000); })
          ]);
          if (response?.mode !== "ai") reason = "Reference search · No AI answer";
        } catch (error) {
          reason = error?.code === "functions/resource-exhausted" ? "AI limit reached. Showing on-device search."
            : error?.code === "functions/invalid-argument" ? "Check your wording and remove personal details. Showing on-device search."
            : "AI unavailable. Showing on-device search.";
        } finally {
          clearTimeout(timer);
        }
      }
      if (!valid() || s.request !== id) return;
      setBusy(false);
      s.notice.textContent = "";
      s.measure.value = "";
      question.value = "";
      question.blur();
      const turn = node("article", "", "ask-turn");
      const bubble = node("p", text, "ask-bubble");
      if (measurement) bubble.append(node("small", measurementLabel(measurement)));
      turn.append(bubble);
      renderReply(turn, response, fallback, reason);
      thread.append(turn);
      // Bound memory on long jobs. Never sync conversation text to inspection storage.
      if (thread.childElementCount > 8) thread.firstElementChild.remove();
      turn.scrollIntoView({block: "start", behavior: "instant"});
    }

    form.onsubmit = submit;
    local.onchange = connection;
    for (const sample of [
      "Where can I put the CPR sign?",
      "How long is a shared pool certificate valid?"
    ]) {
      const button = node("button", sample);
      button.type = "button";
      button.onclick = function () {
        if (!valid() || s.busy) return;
        question.value = sample;
        if (localOnly()) form.requestSubmit();
        else question.focus();
      };
      get("suggestions").append(button);
    }
    clear.onclick = function () {
      if (!valid()) return;
      const previous = s.previous, searchOnly = local.checked;
      reset();
      enter(previous);
      get("local").checked = searchOnly;
      session.connection();
      get("question").focus();
    };
    s.back.onclick = function () { if (valid()) w.returnFromBarrierAI(); };
    return s;
  }

  w.addEventListener("online", () => session?.connection());
  w.addEventListener("offline", () => session?.connection());
  w.BarrierAI = { enter, leave, reset };
})(window);
