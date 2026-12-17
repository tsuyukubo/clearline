/* ClearLine engine tests — run: node tests/engine.test.js */
"use strict";
const assert = require("assert");
const E = require("../engine.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log("ok - " + name);
}

test("splitParagraphs separates blank lines and joins wrapped lines", () => {
  assert.deepStrictEqual(
    E.splitParagraphs("First line\nstill first.\n\nSecond para."),
    ["First line still first.", "Second para."]
  );
});

test("splitSentences keeps abbreviations together", () => {
  const s = E.splitSentences("Dr. Smith met Mr. Jones. They talked, e.g. about lunch.");
  assert.strictEqual(s.length, 2);
  assert.ok(s[0].includes("Dr. Smith"));
});

test("splitSentences handles quotes and question marks", () => {
  const s = E.splitSentences('"Are you ready?" she asked. He nodded.');
  assert.strictEqual(s.length, 2);
});

test("countSyllables approximates common words", () => {
  assert.strictEqual(E.countSyllables("cat"), 1);
  assert.strictEqual(E.countSyllables("reading"), 2);
  assert.ok(E.countSyllables("accessibility") >= 5);
});

test("analyzeText counts words and sentences", () => {
  const a = E.analyzeText("The cat sat. The dog ran fast!");
  assert.strictEqual(a.wordCount, 7);
  assert.strictEqual(a.sentenceCount, 2);
});

test("analyzeText flags long sentences with their index", () => {
  const long = "This sentence " + "keeps going with more and more words ".repeat(4) + "until it finally ends.";
  const a = E.analyzeText("Short one. " + long);
  assert.strictEqual(a.longSentences.length, 1);
  assert.strictEqual(a.longSentences[0].index, 1);
  assert.ok(a.longSentences[0].words > 25);
});

test("analyzeText finds complex words and ALL CAPS", () => {
  const a = E.analyzeText("IMPORTANT: the administrative documentation requires authorisation.");
  assert.ok(a.capsCount >= 1);
  assert.ok(a.complexWords.some((w) => w.word === "administrative"));
});

test("plain text scores higher than bureaucratic text", () => {
  const plain = E.analyzeText("We can help you. Come to the desk. Bring your card. It takes five minutes.");
  const dense = E.analyzeText(
    "In accordance with the aforementioned administrative procedures, documentation pertaining to " +
    "authorisation must be submitted prior to utilisation of the aforementioned facilities."
  );
  assert.ok(plain.barrierScore > dense.barrierScore);
  assert.ok(plain.flesch > dense.flesch);
});

test("empty text is safe", () => {
  const a = E.analyzeText("");
  assert.strictEqual(a.wordCount, 0);
  assert.strictEqual(a.sentenceCount, 0);
  assert.strictEqual(a.barrierScore >= 0, true);
});

test("bionicSplit bolds a prefix and keeps punctuation", () => {
  assert.deepStrictEqual(E.bionicSplit("reading"), { bold: "read", rest: "ing" });
  assert.deepStrictEqual(E.bionicSplit("cat."), { bold: "c", rest: "at." });
  assert.deepStrictEqual(E.bionicSplit("123"), { bold: "", rest: "123" });
});


/* --- regression tests added after strict review round 1 --- */
test("decimals, prices and domains do not split sentences", () => {
  assert.strictEqual(E.splitSentences("Pi is 3.14 and e is 2.71. Done.").length, 2);
  assert.strictEqual(E.splitSentences("The price is $3.50 today. Pay at the desk.").length, 2);
  assert.strictEqual(E.splitSentences("Visit example.com for details. It is free.").length, 2);
});

test("initials do not split sentences", () => {
  assert.strictEqual(E.splitSentences("J. R. R. Tolkien wrote books. Many read them.").length, 2);
});

test("lowercase sentence starts still split after a full stop", () => {
  assert.strictEqual(E.splitSentences("hello there. this is lowercase. next one.").length, 3);
});

test("etc. can end a sentence", () => {
  assert.strictEqual(E.splitSentences("Bring pens, paper, etc. Then we start.").length, 2);
  assert.strictEqual(E.splitSentences("Bring pens, etc., and paper.").length, 1);
});

test("non-Latin text still counts words and is flagged non-English-like", () => {
  const a = E.analyzeText("今日は良い天気です。明日も晴れるでしょう。");
  assert.ok(a.wordCount > 0);
  assert.strictEqual(a.sentenceCount, 2);
  assert.strictEqual(a.englishLike, false);
});

test("suggestSplit proposes a two-sentence rewrite for long sentences", () => {
  const long = "Students who wish to use the library during the examination period are required " +
    "to submit the appropriate documentation to the office, and they must do so at least three " +
    "business days before the intended date of use.";
  const split = E.suggestSplit(long);
  assert.ok(Array.isArray(split) && split.length === 2);
  assert.ok(/[.!?]$/.test(split[0]));
  assert.strictEqual(E.suggestSplit("Short sentence here."), null);
});

test("common long words and acronyms are not flagged as barriers", () => {
  const a = E.analyzeText("Information is available from NASA and the SDG office.");
  assert.strictEqual(a.capsCount, 0);
  assert.ok(!a.complexWords.some((w) => w.word === "available" || w.word === "information"));
});

test("bionicSplit handles leading quotes", () => {
  const r = E.bionicSplit('"hello');
  assert.ok(r.bold.includes("he"));
});


test("a.m./p.m. and U.S. split correctly at sentence ends", () => {
  assert.deepStrictEqual(E.splitSentences("Meet at 9 a.m. Bring ID."),
    ["Meet at 9 a.m.", "Bring ID."]);
  assert.strictEqual(E.splitSentences("The U.S. is large. Really.").length, 2);
  assert.strictEqual(E.splitSentences("Visit www.example.com today. Done.").length, 2);
});

test("list items and headings become separate reading units", () => {
  const a = E.analyzeText("- Take one tablet\n- Take two tablets\n- Drink water");
  assert.strictEqual(a.sentenceCount, 3);
  const b = E.analyzeText("Important Notice\nPlease bring your card tomorrow morning.");
  assert.strictEqual(b.sentences[0].text, "Important Notice");
});

test("tiny plain text is not scored as hard going", () => {
  assert.ok(E.analyzeText("Hello.").barrierScore >= 80);
});

console.log("\n" + passed + " tests passed");
