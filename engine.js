/* ClearLine engine — pure text analysis, no DOM. Works in browser and Node. */
(function (global) {
  "use strict";

  // Abbreviations that are followed by a name/number and never end a sentence.
  var TITLE_ABBREVIATIONS = ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Sr.", "Jr.", "St.",
    "No.", "Fig.", "Jan.", "Feb.", "Mar.", "Apr.", "Jun.", "Jul.", "Aug.", "Sep.", "Sept.",
    "Oct.", "Nov.", "Dec.", "approx.", "dept.", "est.",
    "Dept.", "Univ.", "Assn.", "Bros.", "Inc.", "Ltd.", "Co."];
  // Abbreviations that only continue a sentence when a lowercase word follows.
  var SOFT_ABBREVIATIONS = ["etc.", "e.g.", "i.e.", "vs.", "U.S.", "U.K.", "U.S.A.",
    "a.m.", "p.m.", "Ph.D.", "M.D.", "et al."];

  // Common long words that are not really barriers.
  var COMMON_WORDS = {};
  ("available facilities facility information important different following remember " +
   "available business community education available possible probably necessary " +
   "available general several special available available").split(" ")
    .forEach(function (w) { COMMON_WORDS[w] = true; });

  // Acronyms that are not "shouting".
  var ACRONYMS = {};
  "NASA SDG SDGS WCAG HTML CSS USA UK UN EU AI IT ID OK AM PM".split(" ")
    .forEach(function (w) { ACRONYMS[w] = true; });

  function splitParagraphs(text) {
    var blocks = String(text || "").replace(/\r\n?/g, "\n").split(/\n\s*\n/);
    var out = [];
    blocks.forEach(function (block) {
      var blockStart = out.length;
      var rawLines = block.split("\n").filter(function (l) { return l.trim(); });
      var lines = rawLines.map(function (l) { return l.trim(); });
      var current = "";
      var lastWasList = false;
      function flush() { if (current.trim()) out.push(current.trim()); current = ""; }
      lines.forEach(function (line, i) {
        if (out.length > blockStart && !current && lastWasList &&
            (/^(?:\s{2,}|\t)\S/.test(rawLines[i]) || /^[a-z]/.test(line))) {
          out[out.length - 1] += " " + line;
          return;
        }
        var listMatch = line.match(/^(?:[-*•·]|\d+[.)])\s+(.*)$/);
        var lineWords = line.split(/\s+/);
        var capWords = lineWords.filter(function (w) { return /^[A-Z0-9]/.test(w); }).length;
        var nextLine = lines[i + 1] || "";
        var hasAux = /\b(?:is|are|was|were|will|would|can|could|must|should|has|have|had)\b/i.test(line);
        var explicitMarker = /[:?]$/.test(line);
        var dangling = /\b(?:and|or|the|a|an|to|of|with|for|its|their|his|her|our|your|my)$/i.test(line);
        var hasEdVerb = lineWords.length > 3 && /\b\w+ed\b/i.test(line);
        var isHeading = !/[.!…;,]$/.test(line) && !dangling &&
          lines.length > 1 && i < lines.length - 1 && !current &&
          ((explicitMarker && line.length <= 120) ||
            (line.length <= 70 && !hasAux && !hasEdVerb &&
              ((/^[A-Z]/.test(nextLine) &&
                (capWords / Math.max(1, lineWords.length) >= 0.6 ||
                  (lineWords.length <= 7 && /^[A-Z]/.test(line) &&
                   nextLine.length > line.length))) ||
               (capWords / Math.max(1, lineWords.length) >= 0.75 &&
                lineWords.length <= 6 && nextLine.length > line.length))));
        if (listMatch) {
          flush();
          out.push(listMatch[1].trim());
          lastWasList = true;
        } else if (isHeading && (line.split(/\s+/).length <= 12 || /[:?]$/.test(line))) {
          flush();
          out.push(line);
          lastWasList = false;
        } else {
          lastWasList = false;
          current = current ? current + " " + line : line;
        }
      });
      flush();
    });
    return out.filter(Boolean);
  }

  function splitSentences(paragraph) {
    var text = String(paragraph || "").replace(/[\uE000\uE001]/g, "").trim();
    if (!text) return [];
    var placeholders = [];
    function protect(pattern, replacer) {
      text = text.replace(pattern, function (match) {
        var token = "\uE000" + placeholders.length + "\uE001";
        placeholders.push([token, typeof replacer === "function" ? replacer(match) : match]);
        return token;
      });
    }
    // Email addresses and mid-sentence ellipses
    protect(/[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,4}/g);
    protect(/\.\.\.(?=["'”’]?\s*[a-z])/g);
    protect(/…(?=["'”’]?\s*[a-z])/g);
    // Decimals, prices, versions: 3.14, $3.50, 1.2.3
    protect(/\d+\.\d+(?:\.\d+)*/g);
    // Domains and file names: www.example.com, example.co.jp, report.docx
    protect(/\bwww\.[\w-]{1,63}(?:\.[\w-]{1,63}){1,4}\b/gi);
    protect(/\b[\w-]{1,63}(?:\.[\w-]{1,63}){0,4}\.(?:com|org|net|io|co|jp|gov|edu|uk|us|de|fr|info|biz|me|dev|app|html?|pdf|txt|md|docx?|xlsx?|pptx?|gz|zip|png|jpe?g)\b/gi);
    SOFT_ABBREVIATIONS.forEach(function (abbr) {
      // Protect only when the sentence clearly continues (lowercase/comma/digit next).
      protect(new RegExp("\\b" + abbr.replace(/\./g, "\\.") + "(?=\\s*[a-z0-9,])", "g"));
    });
    // a.m. / Ph.D. at a sentence end: protect the stem, keep the final stop.
    protect(/\b(?:a\.m|p\.m|Ph\.D|M\.D|U\.S\.A|U\.S|U\.K)(?=\.)/g);
    TITLE_ABBREVIATIONS.forEach(function (abbr) {
      protect(new RegExp("\\b" + abbr.replace(/\./g, "\\.") + "(?=\\s)", "gi"));
    });
    // Initials: J. R. R. Tolkien (after abbreviations so U.S. is handled first)
    protect(/(?:\b[A-Z]\.\s*){1,3}(?=[A-Z])/g);

    var rawParts = text.match(/[^.!?…。！？]+[.!?…。！？]+["'”’)]*\s*|[^.!?…。！？]+$/g) || [text];
    var parts = [];
    rawParts.forEach(function (part) {
      var trimmed = part.trim();
      if (!trimmed) return;
      // Merge dialogue tags: '"Ready?" she asked.' is one sentence — but only
      // after a question/exclamation, never after a plain full stop.
      var prev = parts[parts.length - 1];
      if (prev && /^[a-zà-öø-ÿ]/.test(trimmed) && /[?!]["'”’)]*$/.test(prev)) {
        parts[parts.length - 1] = prev + " " + trimmed;
      } else {
        parts.push(trimmed);
      }
    });
    var restore = {};
    placeholders.forEach(function (pair) { restore[pair[0]] = pair[1]; });
    return parts
      .map(function (s) {
        return s.replace(/\uE000\d+\uE001/g, function (tok) {
          return restore[tok] !== undefined ? restore[tok] : tok;
        }).trim();
      })
      .filter(function (s) { return /[\p{L}\p{N}]/u.test(s); });
  }

  var segmenter = null;
  try {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
    }
  } catch (e) { segmenter = null; }

  function wordsOf(text) {
    var str = String(text || "");
    if (segmenter) {
      var out = [];
      var segments = segmenter.segment(str);
      for (var seg of segments) {
        if (seg.isWordLike) out.push(seg.segment);
      }
      return out;
    }
    return str.match(/[\p{L}]+(?:['’-][\p{L}]+)?|\d+(?:[.,]\d+)?/gu) || [];
  }

  var SYLLABLE_EXCEPTIONS = { beautiful: 3, queue: 1, business: 2, every: 2,
    family: 3, evening: 2, different: 3, interesting: 4, science: 2,
    poem: 2, being: 2, create: 2, quiet: 2, area: 3 };
  function countSyllables(word) {
    var raw = String(word || "").toLowerCase().replace(/[^a-z]/g, "");
    if (SYLLABLE_EXCEPTIONS[raw]) return SYLLABLE_EXCEPTIONS[raw];
    var w = raw;
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]e|ed|es)$/, "").replace(/^y/, "");
    var groups = w.match(/[aeiouy]{1,2}/g);
    return Math.max(1, groups ? groups.length : 1);
  }

  function fleschReadingEase(words, sentences, syllables) {
    if (!words || !sentences) return 0;
    var score = 206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words);
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  function readingLevel(score) {
    if (score >= 90) return "Very easy";
    if (score >= 80) return "Easy";
    if (score >= 70) return "Fairly easy";
    if (score >= 60) return "Standard";
    if (score >= 50) return "Fairly difficult";
    if (score >= 30) return "Difficult";
    return "Very difficult";
  }

  function latinRatio(text) {
    var letters = String(text || "").match(/\p{L}/gu) || [];
    if (!letters.length) return 1;
    var latin = letters.filter(function (c) { return /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(c); }).length;
    return latin / letters.length;
  }

  /* Suggest splitting a long sentence at the clause boundary nearest its
     middle. Returns [first, second] or null when no good split exists. */
  function suggestSplit(sentence) {
    var text = String(sentence || "").trim();
    var words = text.split(/\s+/);
    if (words.length < 18) return null;
    var mid = text.length / 2;
    var best = null;
    // Only clause joins that reliably produce two complete sentences.
    // A missing suggestion is better than a broken rewrite.
    var pattern = /,\s+(?:and|but|so)\s+|;\s+/g;
    var aux = /\b(?:is|are|was|were|has|have|had|must|should|will|would|can|could|may|might|do|does|did)\b/i;
    var subjectStart = /^(?:I|you|he|she|they|we|it|this|that|these|those|the|a|an)\b/i;
    var m;
    while ((m = pattern.exec(text)) !== null) {
      var cut = m.index + m[0].length;
      if (cut < text.length * 0.25 || cut > text.length * 0.8) continue;
      var before = text.slice(0, m.index);
      var quoteCount = (before.match(/["“]/g) || []).length +
        (before.match(/(?:^|\s)['‘]/g) || []).length;
      if (quoteCount % 2 === 1) continue;
      var firstHalf = text.slice(0, m.index);
      var secondHalf = text.slice(cut);
      if (!aux.test(firstHalf)) continue;
      if (!subjectStart.test(secondHalf)) continue;
      var pronounSubject = /^(?:I|you|he|she|they|we|it)\b/i.test(secondHalf);
      if (!aux.test(secondHalf) &&
          !(pronounSubject && /\b\w+(?:ed|es|s)\b/i.test(secondHalf))) continue;
      // Reject subordinate openers whose main clause is in the second half.
      if (/^(?:after|before|when|if|although|because|while|since|unless)\b/i.test(firstHalf) &&
          !/,/.test(firstHalf)) continue;
      var score = Math.abs(cut - mid);
      if (!best || score < best.score) best = { cut: cut, joiner: m[0], score: score };
    }
    if (!best) return null;
    var first = text.slice(0, best.cut - best.joiner.length).trim();
    var second = text.slice(best.cut).trim();
    if (!first || !second) return null;
    if (!/[.!?]$/.test(first)) first += ".";
    second = second.charAt(0).toUpperCase() + second.slice(1);
    return [first, second];
  }

  /* Analyse a whole text. Returns stats plus "barriers": concrete,
     clickable findings (long sentences, complex words, shouting caps). */
  function analyzeText(text) {
    var paragraphs = splitParagraphs(text);
    var sentences = [];
    paragraphs.forEach(function (p, pi) {
      splitSentences(p).forEach(function (s) {
        sentences.push({ text: s, paragraph: pi, words: wordsOf(s).length });
      });
    });
    var allWords = wordsOf(text);
    var syllables = allWords.reduce(function (sum, w) { return sum + countSyllables(w); }, 0);
    var flesch = fleschReadingEase(allWords.length, sentences.length, syllables);
    var stopwords = { the: 1, and: 1, of: 1, to: 1, in: 1, is: 1, you: 1, that: 1,
      it: 1, for: 1, on: 1, are: 1, with: 1, as: 1, this: 1, be: 1, or: 1, an: 1 };
    var stopHits = allWords.filter(function (w) { return stopwords[w.toLowerCase()]; }).length;
    var distinctStops = {};
    allWords.forEach(function (w) {
      var k = w.toLowerCase();
      if (stopwords[k]) distinctStops[k] = true;
    });
    var foreignStops = { die: 1, und: 1, ist: 1, der: 1, das: 1, den: 1, von: 1,
      les: 1, des: 1, une: 1, est: 1, dans: 1, pour: 1, los: 1, las: 1, una: 1,
      het: 1, een: 1, van: 1, gli: 1, della: 1, não: 1,
      bleibt: 1, geschlossen: 1, heute: 1, demain: 1, matin: 1, fermeture: 1,
      mañana: 1, cerrado: 1, aperto: 1, chiuso: 1, amanhã: 1, fechado: 1 };
    var foreignHits = allWords.filter(function (w) {
      return foreignStops[w.toLowerCase()];
    }).length;
    var englishSuffixes = allWords.filter(function (w) {
      return /(?:tion|sion|ing|ly|ness|ment|able|ible)$/i.test(w) && w.length >= 6;
    }).length;
    var englishLike = latinRatio(text) > 0.7 && foreignHits === 0 &&
      (allWords.length < 12 || Object.keys(distinctStops).length >= 1 ||
       englishSuffixes >= 2);

    var longSentences = sentences
      .map(function (s, i) {
        return { index: i, words: s.words, text: s.text, split: suggestSplit(s.text) };
      })
      .filter(function (s) { return s.words > 25; });

    var complexCounts = {};
    allWords.forEach(function (w) {
      var key = w.toLowerCase();
      if (countSyllables(w) >= 4 && w.length >= 9 && !COMMON_WORDS[key]) {
        complexCounts[key] = (complexCounts[key] || 0) + 1;
      }
    });
    var complexWords = Object.keys(complexCounts)
      .sort(function (a, b) { return complexCounts[b] - complexCounts[a] || a.localeCompare(b); })
      .slice(0, 12)
      .map(function (w) { return { word: w, count: complexCounts[w] }; });

    var capsWords = allWords.filter(function (w) {
      return w.length >= 3 && w === w.toUpperCase() && /[A-Z]/.test(w) && !ACRONYMS[w];
    });

    var avgSentence = sentences.length ? allWords.length / sentences.length : 0;
    var barrierScore = !allWords.length ? 0
      : allWords.length < 30
        ? Math.max(0, Math.min(100, 88 - Math.min(30, capsWords.length * 6) -
            Math.min(28, Object.keys(complexCounts).length * 7) -
            (avgSentence > 25 ? 25 : avgSentence > 18 ? 10 : 0) -
            (flesch < 30 && allWords.length >= 10 ? 15 : 0)))
        : Math.round(Math.max(0, Math.min(100,
      flesch * 0.7 +
      (avgSentence <= 15 ? 30 : avgSentence <= 20 ? 22 : avgSentence <= 25 ? 14 : 6) -
      Math.min(10, capsWords.length * 2)
    )));

    return {
      paragraphs: paragraphs,
      sentences: sentences,
      wordCount: allWords.length,
      sentenceCount: sentences.length,
      syllableCount: syllables,
      avgSentenceWords: Math.round(avgSentence * 10) / 10,
      readingMinutes: allWords.length ? Math.max(1, Math.round(allWords.length / 180)) : 0,
      flesch: flesch,
      level: readingLevel(flesch),
      barrierScore: barrierScore,
      englishLike: englishLike,
      longSentences: longSentences,
      complexWords: complexWords,
      complexWordTotal: Object.keys(complexCounts).length,
      capsCount: capsWords.length
    };
  }

  /* Bold word-start split: bold the first part of each word to anchor the eye.
     Leading punctuation/quotes stay with the bold part. */
  function bionicSplit(word) {
    var match = String(word).match(/^([^A-Za-zÀ-ÖØ-öø-ÿ]*)([A-Za-zÀ-ÖØ-öø-ÿ]+)(.*)$/);
    if (!match) return { bold: "", rest: String(word) };
    var lead = match[1], core = match[2], tail = match[3];
    var n = core.length <= 3 ? 1 : Math.ceil(core.length * 0.45);
    return { bold: lead + core.slice(0, n), rest: core.slice(n) + tail };
  }

  var api = {
    splitParagraphs: splitParagraphs,
    splitSentences: splitSentences,
    wordsOf: wordsOf,
    countSyllables: countSyllables,
    fleschReadingEase: fleschReadingEase,
    readingLevel: readingLevel,
    analyzeText: analyzeText,
    suggestSplit: suggestSplit,
    bionicSplit: bionicSplit
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.ClearLineEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
