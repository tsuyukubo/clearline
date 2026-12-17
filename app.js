/* ClearLine app — accessible reading studio. No server, no uploads:
   pasted text is processed locally and never sent anywhere. */
(function () {
  "use strict";
  var E = window.ClearLineEngine;
  var MAX_CHARS = 120000;

  var SAMPLES = {
    notice:
      "IMPORTANT NOTICE FOR ALL STUDENTS AND GUARDIANS. In accordance with the revised administrative procedures communicated previously, students who wish to utilise the library facilities during the examination preparation period are required to submit the appropriate authorisation documentation to the administrative office, and they must do so no later than three business days prior to the intended date of utilisation.\n\n" +
      "Please note that failure to comply with the aforementioned requirements may result in the suspension of borrowing privileges. Students experiencing difficulties with this process should contact the office. We are happy to help. Short forms are also available at the front desk.",
    medicine:
      "Sample leaflet (fictional — not medical advice). Take one tablet twice a day, with food. Do not take more than four tablets in twenty-four hours. If you forget a dose, take it as soon as you remember, unless it is nearly time for the next one. Never take a double dose to make up for a forgotten tablet.\n\n" +
      "Possible side effects include dizziness, nausea, and an unusually persistent sensation of fatigue. Contact your doctor immediately if you notice swelling, difficulty breathing, or a severe rash. Keep this medicine out of the sight and reach of children.",
    story:
      "The lighthouse keeper climbed the stairs slowly, one hand on the cold rail. Outside, the sea was calm for the first time in a week. She lit the lamp, watched the beam sweep across the water, and smiled.\n\n" +
      "\"You kept us safe again,\" she whispered to the light. Then she made tea, opened her notebook, and wrote down the names of every ship that had passed in the night."
  };

  var THEMES = {
    paper:    { bg: "#fffdf8", ink: "#1c2420", hl: "#fef3c7", hlInk: "#1c2420" },
    cream:    { bg: "#fdf3d8", ink: "#3d2f16", hl: "#fde68a", hlInk: "#3d2f16" },
    dark:     { bg: "#17201c", ink: "#e8f2ec", hl: "#14532d", hlInk: "#ecfdf5" },
    contrast: { bg: "#000000", ink: "#ffffff", hl: "#ffe600", hlInk: "#000000" }
  };

  var PRESETS = {
    default:   { fontSize: 20, lineHeight: 1.7, letterSpacing: 0.01, lineWidth: 62, theme: "paper",    bionic: false, ruler: false, focus: false },
    dyslexia:  { fontSize: 21, lineHeight: 1.9, letterSpacing: 0.08, lineWidth: 56, theme: "cream",    bionic: true,  ruler: true,  focus: false },
    lowvision: { fontSize: 32, lineHeight: 1.8, letterSpacing: 0.04, lineWidth: 44, theme: "contrast", bionic: false, ruler: false, focus: false },
    focus:     { fontSize: 22, lineHeight: 1.9, letterSpacing: 0.02, lineWidth: 54, theme: "paper",    bionic: false, ruler: false, focus: true }
  };

  var state = {
    preset: "default",
    fontSize: 20, lineHeight: 1.7, letterSpacing: 0.01, lineWidth: 62,
    theme: "paper", bionic: false, ruler: false, focus: false, rate: 1,
    current: 0, speaking: false, paused: false
  };
  var analysis = null;
  var sentenceNodes = [];
  var speechGeneration = 0;
  var truncated = false;
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    input: $("input-text"), reader: $("reader"), scroll: $("reader-scroll"),
    ruler: $("ruler"), stats: $("stats-bar"), scan: $("scan-results"),
    stepperStatus: $("stepper-status"), announcer: $("announcer"),
    listenBtn: $("listen-btn"), listenLabel: $("listen-label"),
    pauseBtn: $("pause-btn"), stopBtn: $("stop-btn"),
    rate: $("rate"), rateValue: $("rate-value"), voice: $("voice")
  };

  function announce(msg) { els.announcer.textContent = msg; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- rendering ---------- */
  function sentenceHTML(text) {
    if (!state.bionic) return esc(text);
    return text.split(/(\s+)/).map(function (token) {
      if (!token.trim()) return token;
      var parts = E.bionicSplit(token);
      if (!parts.bold) return esc(token);
      return '<span class="bionic">' + esc(parts.bold) + "</span>" + esc(parts.rest);
    }).join("");
  }

  function renderReader(keepScroll) {
    var scrollTop = els.scroll.scrollTop;
    if (!analysis || analysis.sentenceCount === 0) {
      els.reader.innerHTML = '<p class="reader-empty">Paste some text in the Text panel, or pick a sample, and it will appear here — big, calm, and easy to follow.</p>';
      sentenceNodes = [];
      updateStepper();
      return;
    }
    var html = "";
    var idx = 0;
    analysis.paragraphs.forEach(function (p) {
      html += "<p>";
      E.splitSentences(p).forEach(function (s) {
        html += '<span class="sentence' + (idx === state.current ? " active" : "") +
          '" data-idx="' + idx + '" tabindex="-1">' + sentenceHTML(s) + "</span> ";
        idx += 1;
      });
      html += "</p>";
    });
    els.reader.innerHTML = html;
    sentenceNodes = Array.prototype.slice.call(els.reader.querySelectorAll(".sentence"));
    els.reader.classList.toggle("focus-mode", state.focus);
    if (keepScroll) els.scroll.scrollTop = scrollTop;
    updateStepper();
  }

  function renderStats() {
    if (!analysis || analysis.sentenceCount === 0) {
      els.stats.innerHTML = truncated
        ? "<span><strong>Note:</strong> very long text — showing the first part</span>" : "";
      return;
    }
    var html =
      "<span><strong>" + analysis.wordCount + "</strong> words</span>" +
      "<span><strong>" + analysis.sentenceCount + "</strong> sentences</span>" +
      "<span>about <strong>" + analysis.readingMinutes + " min</strong> to read</span>";
    if (analysis.englishLike) {
      html += "<span>reading ease <strong>" + analysis.flesch + "/100</strong> (" +
        analysis.level.toLowerCase() + ")</span>";
    }
    if (truncated) html += "<span><strong>Note:</strong> very long text — showing the first part</span>";
    els.stats.innerHTML = html;
  }

  function renderScan() {
    if (!analysis || analysis.sentenceCount === 0) {
      els.scan.innerHTML = '<p class="scan-sub">Add some text and the scan will appear here.</p>';
      return;
    }
    if (!analysis.englishLike) {
      els.scan.innerHTML = '<div class="scan-note">The barrier scan currently understands English text. ' +
        "Your text is fully readable above — presets, ruler, focus mode and read-aloud all still work — " +
        "but sentence-length and word-difficulty scoring is English-only for now.</div>";
      return;
    }
    var score = analysis.barrierScore;
    var band = score >= 65 ? "" : score >= 45 ? " band-mid" : " band-low";
    var circumference = 2 * Math.PI * 36;
    var offset = circumference * (1 - score / 100);
    var verdict = score >= 80 ? "Welcoming text" : score >= 60 ? "Mostly readable" :
                  score >= 40 ? "Some barriers found" : "Hard going — many barriers";
    var html =
      '<div class="scan-head">' +
        '<div class="score-ring' + band + '" role="img" aria-label="Barrier score ' + score +
          ' out of 100. Higher is easier to read.">' +
          '<svg width="86" height="86" viewBox="0 0 86 86" aria-hidden="true">' +
            '<circle class="ring-bg" cx="43" cy="43" r="36" fill="none" stroke-width="9"/>' +
            '<circle class="ring-fg" cx="43" cy="43" r="36" fill="none" stroke-width="9" stroke-linecap="round" ' +
              'stroke-dasharray="' + circumference.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"/>' +
          "</svg>" +
          '<span class="score-num" aria-hidden="true">' + score + "<small>/100</small></span>" +
        "</div>" +
        "<div><p class=\"scan-verdict\">" + verdict + "</p>" +
        '<p class="scan-sub">Average sentence: ' + analysis.avgSentenceWords + " words. " +
        "Short sentences (under 15 words) help almost every reader.</p></div>" +
      "</div>" +
      '<p class="score-how">Higher score = easier to read. Unlike reading ease above, ' +
      "this also counts sentence length and ALL-CAPS shouting.</p>";

    var findings = 0;
    analysis.longSentences.slice(0, 4).forEach(function (s) {
      findings += 1;
      html += '<button type="button" class="finding finding-long" data-jump="' + s.index + '">' +
        '<i data-lucide="move-horizontal" aria-hidden="true"></i><span>' +
        '<span class="finding-title">Long sentence — ' + s.words + " words</span>" +
        '<span class="finding-body">“' + esc(s.text.slice(0, 110)) + (s.text.length > 110 ? "…" : "") + "”</span>";
      if (s.split) {
        html += '<span class="split-suggestion"><strong>Try splitting it:</strong> “' +
          esc(s.split[0]) + " " + esc(s.split[1]) + "”</span>";
      }
      html += "</span></button>";
    });
    if (analysis.longSentences.length > 4) {
      html += '<p class="scan-sub">…and ' + (analysis.longSentences.length - 4) +
        " more long sentence" + (analysis.longSentences.length - 4 > 1 ? "s" : "") + ".</p>";
    }
    if (analysis.complexWords.length) {
      findings += 1;
      html += '<div class="finding finding-static finding-words"><i data-lucide="book-marked" aria-hidden="true"></i><span>' +
        '<span class="finding-title">Complex words to explain or replace</span>' +
        '<span class="complex-words">' +
        analysis.complexWords.map(function (w) {
          return "<span>" + esc(w.word) + (w.count > 1 ? " ×" + w.count : "") + "</span>";
        }).join("") +
        (analysis.complexWordTotal > analysis.complexWords.length
          ? '<span>+' + (analysis.complexWordTotal - analysis.complexWords.length) + " more</span>" : "") +
        "</span></span></div>";
    }
    if (analysis.capsCount > 0) {
      findings += 1;
      html += '<div class="finding finding-static finding-caps"><i data-lucide="volume-2" aria-hidden="true"></i><span>' +
        '<span class="finding-title">' + analysis.capsCount + " word" + (analysis.capsCount > 1 ? "s" : "") +
        " in ALL CAPS</span>" +
        '<span class="finding-body">Capital letters hide word shapes and can feel like shouting. ' +
        "Sentence case is easier for dyslexic and low-vision readers.</span></span></div>";
    }
    if (!findings) {
      html += '<div class="scan-good"><i data-lucide="badge-check" aria-hidden="true"></i>' +
        "<span>No major barriers found. Short sentences, plain words — this text welcomes its readers.</span></div>";
    }
    els.scan.innerHTML = html;
    refreshIcons();
    els.scan.querySelectorAll("[data-jump]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setCurrent(parseInt(btn.getAttribute("data-jump"), 10), true);
        announce("Jumped to the long sentence in the reading pane.");
      });
    });
  }

  function refreshIcons() {
    if (window.lucide) window.lucide.createIcons();
  }

  /* ---------- settings (validated: share links are untrusted input) ---------- */
  function clampNum(value, min, max, fallback) {
    var n = parseFloat(value);
    if (!isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function snap(value, step) { return Math.round(value / step) * step; }

  function sanitizeSettings(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var has = function (obj, key) {
      return typeof key === "string" && Object.prototype.hasOwnProperty.call(obj, key);
    };
    return {
      preset: has(PRESETS, raw.preset) || raw.preset === "custom" ? raw.preset : "custom",
      fontSize: Math.round(clampNum(raw.fontSize, 16, 40, 20)),
      lineHeight: snap(clampNum(raw.lineHeight, 1.3, 2.4, 1.7), 0.1),
      letterSpacing: snap(clampNum(raw.letterSpacing, 0, 0.3, 0.01), 0.01),
      lineWidth: snap(clampNum(raw.lineWidth, 34, 80, 62), 2),
      theme: has(THEMES, raw.theme) ? raw.theme : "paper",
      bionic: raw.bionic === true,
      ruler: raw.ruler === true,
      focus: raw.focus === true,
      rate: snap(clampNum(raw.rate, 0.6, 1.6, 1), 0.1)
    };
  }

  function settingsPayload() {
    return {
      preset: state.preset, fontSize: state.fontSize, lineHeight: state.lineHeight,
      letterSpacing: state.letterSpacing, lineWidth: state.lineWidth,
      theme: state.theme, bionic: state.bionic, ruler: state.ruler,
      focus: state.focus, rate: state.rate
    };
  }

  function applySettings(save) {
    var root = document.documentElement.style;
    root.setProperty("--reader-font-size", state.fontSize + "px");
    root.setProperty("--reader-line-height", state.lineHeight);
    root.setProperty("--reader-letter-spacing", state.letterSpacing + "em");
    root.setProperty("--reader-width", state.lineWidth + "ch");
    var t = THEMES[state.theme];
    root.setProperty("--reader-bg", t.bg);
    root.setProperty("--reader-ink", t.ink);
    root.setProperty("--reader-highlight", t.hl);
    root.setProperty("--reader-highlight-ink", t.hlInk);
    document.body.classList.toggle("large-ui", state.preset === "lowvision");

    $("font-size").value = state.fontSize;
    $("line-height").value = state.lineHeight;
    $("letter-spacing").value = state.letterSpacing;
    $("line-width").value = state.lineWidth;
    $("font-size-value").textContent = state.fontSize + "px";
    $("line-height-value").textContent = Number(state.lineHeight).toFixed(1) + "×";
    $("letter-spacing-value").textContent = Math.round(state.letterSpacing * 100) + "%";
    $("line-width-value").textContent = state.lineWidth + " chars";
    $("aid-bionic").checked = state.bionic;
    $("aid-ruler").checked = state.ruler;
    $("aid-focus").checked = state.focus;
    els.rate.value = state.rate;
    els.rateValue.textContent = Number(state.rate).toFixed(1) + "×";
    els.ruler.hidden = !state.ruler;
    sizeRuler();

    document.querySelectorAll("[data-preset]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-preset") === state.preset));
    });
    document.querySelectorAll("[data-theme]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-theme") === state.theme));
    });
    els.reader.classList.toggle("focus-mode", state.focus);
    if (save !== false) {
      try {
        localStorage.setItem("clearline-settings", JSON.stringify(settingsPayload()));
      } catch (e) { /* private mode — settings simply won't persist */ }
    }
  }

  var settingsFromHash = false;
  function loadSettings() {
    var source = null;
    if (location.hash.length > 1) {
      try {
        source = sanitizeSettings(
          JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(1))))));
      } catch (e) { source = null; }
      // Consume the hash so later tweaks are not reverted on reload.
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* file:// */ }
      if (source) settingsFromHash = true;
    }
    if (!source) {
      try { source = sanitizeSettings(JSON.parse(localStorage.getItem("clearline-settings") || "null")); }
      catch (e) { source = null; }
    }
    if (source) Object.assign(state, source);
  }

  function markCustom() { state.preset = "custom"; }

  /* ---------- sentence navigation ---------- */
  function updateStepper() {
    var has = analysis && analysis.sentenceCount > 0;
    els.stepperStatus.textContent = has
      ? "Sentence " + (state.current + 1) + " of " + analysis.sentenceCount
      : "No sentences yet";
    $("prev-sentence").disabled = !has || state.current <= 0;
    $("next-sentence").disabled = !has || state.current >= analysis.sentenceCount - 1;
    els.listenBtn.disabled = !has || state.speaking;
  }

  function setCurrent(idx, scroll, fromSpeech) {
    if (!analysis || !analysis.sentenceCount) return;
    state.current = Math.max(0, Math.min(analysis.sentenceCount - 1, idx));
    sentenceNodes.forEach(function (el, i) {
      el.classList.toggle("active", i === state.current);
    });
    updateStepper();
    if (scroll && sentenceNodes[state.current]) {
      sentenceNodes[state.current].scrollIntoView({
        block: "center",
        behavior: reducedMotion.matches ? "auto" : "smooth"
      });
    }
    if (state.speaking && !fromSpeech) {
      speechGeneration += 1;
      if (speechSupported()) window.speechSynthesis.cancel();
      state.paused = false;
      setSpeakingUI();
      speakFrom(state.current, speechGeneration);
    }
  }

  /* ---------- text pipeline ---------- */
  var debounce = null;
  function onTextChanged() {
    stopSpeaking(true);
    var text = els.input.value;
    truncated = text.length > MAX_CHARS;
    if (truncated) {
      text = text.slice(0, MAX_CHARS);
      var lastCode = text.charCodeAt(text.length - 1);
      if (lastCode >= 0xd800 && lastCode <= 0xdbff) text = text.slice(0, -1);
    }
    analysis = E.analyzeText(text);
    state.current = 0;
    renderReader(false);
    els.scroll.scrollTop = 0;
    renderStats();
    renderScan();
    updateStepper();
  }

  function setText(text, message) {
    els.input.value = text;
    onTextChanged();
    if (message) announce(message);
  }

  /* ---------- read aloud ---------- */
  function speechSupported() { return "speechSynthesis" in window; }

  function populateVoices() {
    if (!speechSupported()) {
      els.voice.innerHTML = '<option value="">Not supported here</option>';
      els.voice.disabled = true;
      return;
    }
    var voices = window.speechSynthesis.getVoices();
    if (!voices.length) {
      els.voice.innerHTML = '<option value="">Default voice</option>';
      els.voice._voices = [];
      return;
    }
    var previousVoice = els.voice._voices && els.voice._voices[parseInt(els.voice.value, 10)];
    var previousKey = previousVoice ? previousVoice.name + "|" + previousVoice.lang + "|" + previousVoice.localService + "|" + (previousVoice.voiceURI || "") : null;
    // On-device voices first: private, and they work offline.
    voices = voices.slice().sort(function (a, b) {
      return (b.localService ? 1 : 0) - (a.localService ? 1 : 0) ||
        a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name);
    });
    els.voice.innerHTML = voices.map(function (v, i) {
      return '<option value="' + i + '">' + esc(v.name) + " (" + esc(v.lang) + ")" +
        (v.localService ? " · on-device" : " · network") + "</option>";
    }).join("");
    els.voice._voices = voices;
    var pick = function (pred) { return voices.findIndex(pred); };
    var preferred = pick(function (v) { return v.localService && /^en/i.test(v.lang); });
    if (preferred < 0) preferred = pick(function (v) { return /^en/i.test(v.lang); });
    if (preferred < 0) preferred = pick(function (v) { return v.localService; });
    var kept = previousKey ? voices.findIndex(function (v) {
      return v.name + "|" + v.lang + "|" + v.localService + "|" + (v.voiceURI || "") === previousKey;
    }) : -1;
    els.voice.value = String(kept >= 0 ? kept : Math.max(0, preferred));
  }

  function chosenVoice() {
    var voices = els.voice._voices || [];
    return voices[parseInt(els.voice.value, 10)] || null;
  }

  function setSpeakingUI() {
    els.listenLabel.textContent = state.speaking ? "Listening…" : "Listen from here";
    els.pauseBtn.disabled = !state.speaking;
    els.pauseBtn.innerHTML = state.paused
      ? '<i data-lucide="play" aria-hidden="true"></i> Resume'
      : '<i data-lucide="pause" aria-hidden="true"></i> Pause';
    els.stopBtn.disabled = !state.speaking;
    refreshIcons();
    updateStepper();
  }

  /* Chrome stalls on very long utterances, so long sentences are spoken in
     clause-sized chunks while the sentence highlight stays put. */
  function chunkSentence(text) {
    if (text.length <= 180) return [text];
    var chunks = [];
    var rest = text;
    while (rest.length > 180) {
      var cut = Math.max(rest.lastIndexOf(", ", 180), rest.lastIndexOf("; ", 180),
        rest.lastIndexOf(" ", 180));
      if (cut < 60) cut = 180;
      chunks.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) chunks.push(rest);
    return chunks;
  }

  function speakFrom(idx, generation) {
    if (generation !== speechGeneration || !state.speaking) return;
    if (!analysis || idx >= analysis.sentenceCount) {
      state.speaking = false; state.paused = false;
      setSpeakingUI();
      announce("Finished reading.");
      return;
    }
    setCurrent(idx, true, true);
    var chunks = chunkSentence(analysis.sentences[idx].text);
    var voice = chosenVoice();
    var ci = 0;
    (function speakChunk() {
      if (generation !== speechGeneration || !state.speaking) return;
      if (ci >= chunks.length) { speakFrom(idx + 1, generation); return; }
      var utter = new SpeechSynthesisUtterance(chunks[ci]);
      ci += 1;
      utter.rate = state.rate;
      if (voice) { utter.voice = voice; utter.lang = voice.lang; }
      utter.onend = speakChunk;
      utter.onerror = function (ev) {
        if (generation !== speechGeneration) return;
        if (ev.error === "canceled" || ev.error === "interrupted") return;
        stopSpeaking();
      };
      window.speechSynthesis.speak(utter);
    })();
  }

  var networkVoiceWarned = false;
  var watchdog = null;
  function armWatchdog() {
    clearInterval(watchdog);
    watchdog = setInterval(function () {
      if (!state.speaking || state.paused || !speechSupported()) return;
      // If the browser silently dropped the utterance, move on instead of
      // leaving the UI stuck on "Listening…".
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        speakFrom(state.current + 1, speechGeneration);
      }
    }, 6000);
  }

  function startSpeaking() {
    if (!speechSupported()) {
      announce("Sorry — this browser does not support read-aloud.");
      return;
    }
    if (!analysis || !analysis.sentenceCount) return;
    speechGeneration += 1;
    state.speaking = true; state.paused = false;
    window.speechSynthesis.cancel();
    setSpeakingUI();
    armWatchdog();
    var voice = chosenVoice();
    if (voice && !voice.localService && !networkVoiceWarned) {
      networkVoiceWarned = true;
      announce("Reading aloud from sentence " + (state.current + 1) +
        ". Note: this is a network voice, so spoken text goes to your browser provider. " +
        "Pick an on-device voice to keep it local.");
    } else {
      announce("Reading aloud from sentence " + (state.current + 1) + ".");
    }
    speakFrom(state.current, speechGeneration);
  }

  function stopSpeaking(silent) {
    speechGeneration += 1;
    clearInterval(watchdog);
    if (speechSupported()) window.speechSynthesis.cancel();
    if (state.speaking && !silent) announce("Reading stopped.");
    state.speaking = false; state.paused = false;
    setSpeakingUI();
  }

  /* ---------- ruler ---------- */
  var lastPointerY = null;
  function sizeRuler() {
    els.ruler.style.height = Math.round(state.fontSize * state.lineHeight * 1.15) + "px";
    var readerWidth = els.reader.clientWidth;
    if (readerWidth) els.ruler.style.width = Math.max(0, readerWidth - 60) + "px";
  }
  function centreRulerIfNeeded() {
    if (state.ruler && lastPointerY === null) {
      var rect = els.scroll.getBoundingClientRect();
      positionRuler(rect.top + rect.height / 2);
    }
  }
  window.addEventListener("resize", function () { sizeRuler(); centreRulerIfNeeded(); });
  function positionRuler(clientY) {
    var rect = els.scroll.getBoundingClientRect();
    var y = clientY - rect.top + els.scroll.scrollTop;
    els.ruler.style.top = Math.max(0, y - els.ruler.offsetHeight / 2) + "px";
  }
  function onPointer(ev) {
    lastPointerY = ev.clientY;
    if (state.ruler) positionRuler(ev.clientY);
  }
  els.scroll.addEventListener("pointermove", onPointer);
  els.scroll.addEventListener("pointerdown", onPointer);
  els.scroll.addEventListener("scroll", function () {
    if (state.ruler && lastPointerY !== null) positionRuler(lastPointerY);
  });

  /* ---------- events ---------- */
  els.input.addEventListener("input", function () {
    clearTimeout(debounce);
    debounce = setTimeout(onTextChanged, 250);
  });

  document.querySelectorAll("[data-sample]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      setText(SAMPLES[btn.getAttribute("data-sample")],
        "Sample text loaded: " + btn.textContent + ".");
    });
  });

  $("paste-btn").addEventListener("click", function () {
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (text) {
        if (text && text.trim()) setText(text, "Pasted from your clipboard.");
        else announce("Your clipboard is empty — copy some text first, or paste into the box.");
      }, function () {
        els.input.focus();
        announce("Clipboard access was blocked. Paste into the text box instead.");
      });
    } else {
      els.input.focus();
      announce("Paste into the text box with Ctrl+V or Cmd+V.");
    }
  });

  ["dragover", "drop"].forEach(function (type) {
    document.addEventListener(type, function (ev) { ev.preventDefault(); });
  });
  document.addEventListener("drop", function (ev) {
    var file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      announce("That file is larger than 2 MB — please drop a smaller text file.");
      return;
    }
    if (!/\.txt$|^text\//.test(file.name) && file.type.indexOf("text") !== 0) {
      announce("Only plain text (.txt) files can be dropped here.");
      return;
    }
    file.text().then(function (text) {
      setText(text, "Loaded " + file.name + ".");
    }, function () {
      announce("Sorry — that file could not be read.");
    });
  });

  document.querySelectorAll("[data-preset]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var name = btn.getAttribute("data-preset");
      Object.assign(state, PRESETS[name]);
      state.preset = name;
      applySettings();
      renderReader(true);
      centreRulerIfNeeded();
      announce(btn.querySelector(".preset-name").textContent + " preset applied.");
    });
  });

  [["font-size", "fontSize"], ["line-height", "lineHeight"],
   ["letter-spacing", "letterSpacing"], ["line-width", "lineWidth"]
  ].forEach(function (cfg) {
    $(cfg[0]).addEventListener("input", function (ev) {
      state[cfg[1]] = parseFloat(ev.target.value);
      markCustom(); applySettings();
    });
  });

  document.querySelectorAll("[data-theme]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.theme = btn.getAttribute("data-theme");
      markCustom(); applySettings();
      announce(btn.textContent.trim() + " page colours applied.");
    });
  });

  [["aid-bionic", "bionic"], ["aid-ruler", "ruler"], ["aid-focus", "focus"]].forEach(function (cfg) {
    $(cfg[0]).addEventListener("change", function (ev) {
      state[cfg[1]] = ev.target.checked;
      markCustom(); applySettings();
      if (cfg[1] === "bionic") renderReader(true);
      if (cfg[1] === "ruler") centreRulerIfNeeded();
    });
  });

  $("reset-btn").addEventListener("click", function () {
    try { localStorage.removeItem("clearline-settings"); } catch (e) { /* ignore */ }
    Object.assign(state, PRESETS.default);
    state.preset = "default"; state.rate = 1;
    applySettings(false);
    renderReader(true);
    announce("Settings reset to the Everyday preset.");
  });

  els.reader.addEventListener("click", function (ev) {
    var s = ev.target.closest(".sentence");
    if (s) setCurrent(parseInt(s.getAttribute("data-idx"), 10), false);
  });
  $("prev-sentence").addEventListener("click", function () { setCurrent(state.current - 1, true); });
  $("next-sentence").addEventListener("click", function () { setCurrent(state.current + 1, true); });

  els.listenBtn.addEventListener("click", startSpeaking);
  els.pauseBtn.addEventListener("click", function () {
    if (!state.speaking || !speechSupported()) return;
    if (state.paused) { window.speechSynthesis.resume(); state.paused = false; }
    else { window.speechSynthesis.pause(); state.paused = true; }
    setSpeakingUI();
  });
  els.stopBtn.addEventListener("click", function () { stopSpeaking(false); });
  var rateRestart = null;
  els.rate.addEventListener("input", function () {
    state.rate = parseFloat(els.rate.value);
    els.rateValue.textContent = state.rate.toFixed(1) + "×";
    applySettings();
    if (state.speaking) {
      clearTimeout(rateRestart);
      rateRestart = setTimeout(function () { if (state.speaking) startSpeaking(); }, 500);
    }
  });
  els.voice.addEventListener("change", function () {
    if (state.speaking) startSpeaking();
  });

  $("share-btn").addEventListener("click", function () {
    var payload = btoa(unescape(encodeURIComponent(JSON.stringify(settingsPayload()))));
    var url = location.href.split("#")[0] + "#" + payload;
    function done() {
      announce("Setup link copied. It contains your reading settings — share it only with people you trust.");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { prompt("Copy your setup link:", url); });
    } else {
      prompt("Copy your setup link:", url);
    }
  });

  var dialog = $("shortcuts-dialog");
  $("shortcuts-btn").addEventListener("click", function () {
    if (!dialog.open) dialog.showModal();
  });

  document.addEventListener("keydown", function (ev) {
    if (dialog.open || ev.repeat) return;
    var tag = (ev.target.tagName || "").toLowerCase();
    if (tag === "textarea" || tag === "input" || tag === "select" ||
        ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var key = ev.key.toLowerCase();
    if (key === "j" || ev.key === "ArrowDown") { ev.preventDefault(); setCurrent(state.current + 1, true); }
    else if (key === "k" || ev.key === "ArrowUp") { ev.preventDefault(); setCurrent(state.current - 1, true); }
    else if (key === "l") { state.speaking ? stopSpeaking(false) : startSpeaking(); }
    else if (key === "f") { state.focus = !state.focus; markCustom(); applySettings(); }
    else if (key === "r") { state.ruler = !state.ruler; markCustom(); applySettings(); centreRulerIfNeeded(); }
    else if (key === "?") { dialog.showModal(); }
  });

  /* ---------- init ---------- */
  loadSettings();
  els.input.value = SAMPLES.notice;
  // A shared setup link applies for this visit without overwriting the
  // recipient's own saved settings; their first change saves as usual.
  applySettings(!settingsFromHash);
  onTextChanged();
  centreRulerIfNeeded();
  populateVoices();
  if (speechSupported() && window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = populateVoices;
  }
  refreshIcons();
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* offline is a bonus */ });
  }
})();
