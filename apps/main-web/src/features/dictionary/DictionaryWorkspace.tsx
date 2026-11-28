"use client";

import { useEffect, useState } from "react";
import {
  ArrowsLeftRight,
  BookmarkSimple,
  BookOpenText,
  Check,
  Copy,
  Lightbulb,
  MagnifyingGlass,
  SpeakerHigh,
  Translate,
  X,
} from "@phosphor-icons/react";
import {
  type DictionaryDirection,
  type DictionaryLookupResponse,
  type DictionarySuggestItem,
  type TranslateTextResponse,
  getRecentQueries,
  lookupWord,
  saveDictionaryWord,
  speakText,
  suggestWords,
  translateText,
} from "./dictionaryApi";
import styles from "./DictionaryWorkspace.module.css";

interface DictionaryWorkspaceProps {
  compact?: boolean;
  initialQuery?: string;
  initialMode?: "lookup" | "translate";
  onClose?: () => void;
}

export function DictionaryWorkspace({
  compact = false,
  initialQuery = "",
  initialMode = "lookup",
  onClose,
}: DictionaryWorkspaceProps) {
  const [mode, setMode] = useState<"lookup" | "translate">(initialMode);

  // Lookup state
  const [query, setQuery] = useState(initialQuery);
  const [direction, setDirection] = useState<DictionaryDirection>("AUTO");
  const [suggestions, setSuggestions] = useState<DictionarySuggestItem[]>([]);
  const [lookupResult, setLookupResult] = useState<DictionaryLookupResponse | null>(null);
  const [recentQueries, setRecentQueries] = useState<string[]>([]);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Translate state
  const [sourceText, setSourceText] = useState(initialMode === "translate" ? initialQuery : "");
  const [sourceLang, setSourceLang] = useState("auto");
  const [targetLang, setTargetLang] = useState("auto");
  const [includeIeltsTip, setIncludeIeltsTip] = useState(true);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateResult, setTranslateResult] = useState<TranslateTextResponse | null>(null);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setRecentQueries(getRecentQueries());
  }, []);

  useEffect(() => {
    const clean = initialQuery.trim();
    if (!clean) return;
    if (initialMode === "translate" || clean.split(/\s+/).length > 3) {
      setMode("translate");
      setSourceText(clean);
      void runTranslate(clean, "auto", "auto");
    } else {
      setMode("lookup");
      setQuery(clean);
      void runLookup(clean, "AUTO");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, initialMode]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const items = await suggestWords(trimmed, direction, 8);
        setSuggestions(items);
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query, direction]);

  async function runLookup(word: string, dir = direction) {
    const clean = word.trim();
    if (!clean) return;
    setIsLookingUp(true);
    setLookupError(null);
    setSaveNotice(null);
    setSuggestions([]);
    try {
      const res = await lookupWord(clean, dir);
      setLookupResult(res);
      setRecentQueries(getRecentQueries());
    } catch (err) {
      setLookupResult(null);
      setLookupError(err instanceof Error ? err.message : "Không tìm thấy từ trong từ điển.");
    } finally {
      setIsLookingUp(false);
    }
  }

  async function handleSaveToNotebook() {
    if (!lookupResult || isSaving) return;
    setIsSaving(true);
    setSaveNotice(null);
    try {
      const primaryMeaning =
        lookupResult.summary ||
        lookupResult.ieltsDefinitions[0]?.definitionVi ||
        lookupResult.meanings[0]?.items[0]?.meaning ||
        "";
      const primaryExample =
        lookupResult.ieltsDefinitions[0]?.exampleEn ||
        lookupResult.meanings[0]?.items[0]?.examples[0]?.text ||
        null;
      await saveDictionaryWord({
        headword: lookupResult.headword,
        meaning: primaryMeaning,
        exampleSentence: primaryExample,
        partOfSpeech: lookupResult.partOfSpeech,
        ipa: lookupResult.phoneticUk || lookupResult.ipa,
      });
      setLookupResult({ ...lookupResult, savedInNotebook: true });
      setSaveNotice(`Đã lưu "${lookupResult.headword}" vào Sổ từ vựng!`);
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : "Không thể lưu từ lúc này.");
    } finally {
      setIsSaving(false);
    }
  }

  async function runTranslate(textValue = sourceText, src = sourceLang, tgt = targetLang) {
    const clean = textValue.trim();
    if (!clean || isTranslating) return;
    setIsTranslating(true);
    setTranslateError(null);
    setCopied(false);
    try {
      const hasVi = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(clean);
      const effectiveSrc = src === "auto" || (hasVi && src === "en") ? (hasVi ? "vi" : "en") : src;
      const effectiveTgt = tgt === "auto" || (hasVi && src === "en") ? (effectiveSrc === "vi" ? "en" : "vi") : tgt;
      const res = await translateText({
        text: clean,
        sourceLang: effectiveSrc,
        targetLang: effectiveTgt,
        includeIeltsTip,
      });
      setTranslateResult(res);
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : "Không thể dịch văn bản lúc này.");
    } finally {
      setIsTranslating(false);
    }
  }

  function handleTranslate() {
    return runTranslate();
  }

  function swapLanguages() {
    if (sourceLang === "auto") {
      setSourceLang("vi");
      setTargetLang("en");
    } else if (sourceLang === "vi") {
      setSourceLang("en");
      setTargetLang("vi");
    } else {
      setSourceLang("auto");
      setTargetLang("auto");
    }
  }

  return (
    <div className={styles.page}>
      {!compact && (
        <header className={styles.pageHeader}>
          <div className={styles.titleBlock}>
            <div className={styles.titleIcon}>
              <Translate size={22} weight="duotone" />
            </div>
            <div>
              <h1>Từ điển & Dịch nghĩa Anh ↔ Việt</h1>
              <p>Tra cứu 128.000+ mục từ kèm IPA, ví dụ IELTS, dịch câu AI và lưu nhanh vào Sổ từ vựng.</p>
            </div>
          </div>
          <div className={styles.modeTabs}>
            <button
              type="button"
              className={`${styles.modeTab} ${mode === "lookup" ? styles.modeTabActive : ""}`}
              onClick={() => setMode("lookup")}
            >
              <BookOpenText size={17} />
              Tra từ điển
            </button>
            <button
              type="button"
              className={`${styles.modeTab} ${mode === "translate" ? styles.modeTabActive : ""}`}
              onClick={() => setMode("translate")}
            >
              <Translate size={17} />
              Dịch câu / Đoạn
            </button>
          </div>
        </header>
      )}

      {compact && (
        <div className={styles.drawerHeader}>
          <div className={styles.modeTabs}>
            <button
              type="button"
              className={`${styles.modeTab} ${mode === "lookup" ? styles.modeTabActive : ""}`}
              onClick={() => setMode("lookup")}
            >
              <BookOpenText size={16} />
              Tra từ
            </button>
            <button
              type="button"
              className={`${styles.modeTab} ${mode === "translate" ? styles.modeTabActive : ""}`}
              onClick={() => setMode("translate")}
            >
              <Translate size={16} />
              Dịch câu
            </button>
          </div>
          {onClose && (
            <button type="button" className={styles.iconBtn} onClick={onClose} aria-label="Đóng tra cứu">
              <X size={18} weight="bold" />
            </button>
          )}
        </div>
      )}

      <div className={styles.body}>
        {mode === "lookup" ? (
          <>
            <section className={styles.searchPanel}>
              <form
                className={styles.searchRow}
                onSubmit={(e) => {
                  e.preventDefault();
                  void runLookup(query);
                }}
              >
                <div className={styles.inputWrap}>
                  <MagnifyingGlass size={18} className={styles.searchIcon} />
                  <input
                    className={styles.searchInput}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Nhập từ tiếng Anh hoặc tiếng Việt (VD: resilient, giáo dục)..."
                  />
                </div>
                <button type="submit" className={styles.primaryBtn} disabled={isLookingUp}>
                  {isLookingUp ? "Đang tra..." : "Tra từ"}
                </button>
              </form>

              <div className={styles.dirRow}>
                {(
                  [
                    { key: "AUTO", label: "Tự động nhận diện" },
                    { key: "EN_VI", label: "Anh ➔ Việt" },
                    { key: "VI_EN", label: "Việt ➔ Anh" },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    className={`${styles.dirBtn} ${direction === d.key ? styles.dirBtnActive : ""}`}
                    onClick={() => setDirection(d.key)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              {suggestions.length > 0 && (
                <div className={styles.suggestList}>
                  {suggestions.map((s) => (
                    <button
                      key={`${s.direction}-${s.headword}`}
                      type="button"
                      className={styles.suggestItem}
                      onClick={() => {
                        setQuery(s.headword);
                        void runLookup(s.headword, s.direction);
                      }}
                    >
                      <span>
                        <span className={styles.suggestHead}>{s.headword}</span>
                        {s.ipa && <span className={styles.suggestIpa}>{s.ipa}</span>}
                      </span>
                      {s.summary && <span className={styles.suggestSummary}>{s.summary}</span>}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {lookupError && <div className={styles.errorBox}>{lookupError}</div>}

            {lookupResult && (
              <article className={styles.card}>
                <div className={styles.wordHeader}>
                  <div>
                    <div className={styles.wordTitle}>
                      <h2>{lookupResult.headword}</h2>
                      {lookupResult.cefrLevel && <span className={styles.cefrBadge}>{lookupResult.cefrLevel}</span>}
                      <span
                        className={`${styles.statusBadge} ${lookupResult.fromLocalCache ? styles.cacheBadge : ""}`}
                      >
                        {lookupResult.fromLocalCache ? "Offline Cache" : lookupResult.source}
                      </span>
                    </div>
                    <div className={styles.ipaRow}>
                      {lookupResult.phoneticUk && <span>UK {lookupResult.phoneticUk}</span>}
                      {lookupResult.phoneticUs && <span>US {lookupResult.phoneticUs}</span>}
                      {!lookupResult.phoneticUk && lookupResult.ipa && <span>{lookupResult.ipa}</span>}
                    </div>
                  </div>
                  <div className={styles.wordActions}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() =>
                        speakText(
                          lookupResult.headword,
                          lookupResult.direction === "VI_EN" ? "vi-VN" : "en-US",
                        )
                      }
                      title="Nghe phát âm"
                    >
                      <SpeakerHigh size={19} weight="fill" />
                    </button>
                    <button
                      type="button"
                      className={`${styles.saveBtn} ${lookupResult.savedInNotebook ? styles.saveBtnDone : ""}`}
                      disabled={lookupResult.savedInNotebook || isSaving}
                      onClick={handleSaveToNotebook}
                    >
                      {lookupResult.savedInNotebook ? <Check size={16} weight="bold" /> : <BookmarkSimple size={16} />}
                      {isSaving
                        ? "Đang lưu..."
                        : lookupResult.savedInNotebook
                          ? "Đã lưu Sổ từ"
                          : "Lưu vào Sổ từ"}
                    </button>
                  </div>
                </div>

                {saveNotice && <div className={styles.tipBox}>{saveNotice}</div>}

                {lookupResult.summary && <div className={styles.summaryText}>{lookupResult.summary}</div>}

                {lookupResult.ieltsDefinitions.length > 0 && (
                  <>
                    <h3 className={styles.sectionTitle}>✦ Nghĩa học thuật IELTS</h3>
                    {lookupResult.ieltsDefinitions.map((def, idx) => (
                      <div key={idx} className={styles.meaningCard}>
                        {def.partOfSpeech && <div className={styles.posLabel}>{def.partOfSpeech}</div>}
                        <strong>{def.definitionVi}</strong>
                        {def.definitionEn && <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#475569" }}>{def.definitionEn}</p>}
                        {def.exampleEn && (
                          <div className={styles.exampleBox}>
                            <em>“{def.exampleEn}”</em>
                            {def.exampleVi && <div style={{ marginTop: 3 }}>{def.exampleVi}</div>}
                          </div>
                        )}
                        {def.synonyms.length > 0 && (
                          <div className={styles.chipRow} style={{ marginTop: 8 }}>
                            {def.synonyms.slice(0, 6).map((syn) => (
                              <button
                                key={syn}
                                type="button"
                                className={styles.chipBtn}
                                onClick={() => {
                                  setQuery(syn);
                                  void runLookup(syn, "EN_VI");
                                }}
                              >
                                ≈ {syn}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </>
                )}

                {lookupResult.meanings.length > 0 && (
                  <>
                    <h3 className={styles.sectionTitle}>
                      {lookupResult.direction === "VI_EN" ? "✦ Nghĩa Việt ➔ Anh" : "✦ Từ điển Anh ➔ Việt chi tiết"}
                    </h3>
                    {lookupResult.meanings.map((group, idx) => (
                      <div key={idx} className={styles.meaningCard}>
                        <div className={styles.posLabel}>{group.partOfSpeech}</div>
                        {group.items.map((item, i2) => (
                          <div key={i2} style={{ marginBottom: 8 }}>
                            <div>• {item.meaning}</div>
                            {item.examples.map((ex, i3) => (
                              <div key={i3} className={styles.exampleBox}>
                                {ex.text} {ex.translation ? `— ${ex.translation}` : ""}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    ))}
                  </>
                )}

                {lookupResult.wordFamily.length > 0 && (
                  <>
                    <h3 className={styles.sectionTitle}>✦ Họ từ vựng (Word Family)</h3>
                    <div className={styles.chipRow}>
                      {lookupResult.wordFamily.map((wf) => (
                        <button
                          key={wf.word}
                          type="button"
                          className={styles.chipBtn}
                          onClick={() => {
                            setQuery(wf.word);
                            void runLookup(wf.word, "EN_VI");
                          }}
                        >
                          {wf.word} ({wf.pos}): {wf.meaningVi}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </article>
            )}

            {!lookupResult && !lookupError && (
              <div className={styles.card}>
                {recentQueries.length > 0 && (
                  <>
                    <h3 className={styles.sectionTitle}>✦ Đã tra gần đây (Offline Cache sẵn sàng)</h3>
                    <div className={styles.chipRow}>
                      {recentQueries.map((w) => (
                        <button
                          key={w}
                          type="button"
                          className={styles.chipBtn}
                          onClick={() => {
                            setQuery(w);
                            void runLookup(w);
                          }}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <h3 className={styles.sectionTitle}>✦ Gợi ý từ vựng IELTS trọng tâm</h3>
                <div className={styles.chipRow}>
                  {["resilient", "ubiquitous", "mitigate", "serendipity", "giáo dục", "bền vững"].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      className={styles.chipBtn}
                      onClick={() => {
                        setQuery(sample);
                        void runLookup(sample);
                      }}
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <section className={styles.card}>
              <div className={styles.translateHeader}>
                <span className={styles.langLabel}>
                  {sourceLang === "auto"
                    ? "✨ Tự động nhận diện"
                    : sourceLang === "en"
                      ? "Tiếng Anh (English)"
                      : "Tiếng Việt"}
                </span>
                <button type="button" className={styles.iconBtn} onClick={swapLanguages} title="Đổi chiều dịch">
                  <ArrowsLeftRight size={18} weight="bold" />
                </button>
                <span className={styles.langLabel}>
                  {targetLang === "auto"
                    ? "Anh ↔ Việt"
                    : targetLang === "vi"
                      ? "Tiếng Việt"
                      : "Tiếng Anh (English)"}
                </span>
              </div>

              <textarea
                className={styles.textarea}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Nhập câu hoặc đoạn văn cần dịch..."
              />

              <div className={styles.searchRow} style={{ justifyContent: "space-between", alignItems: "center" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={includeIeltsTip}
                    onChange={(e) => setIncludeIeltsTip(e.target.checked)}
                  />
                  Gợi ý sắc thái & từ khóa IELTS (AI)
                </label>

                <button type="button" className={styles.primaryBtn} onClick={handleTranslate} disabled={isTranslating}>
                  <Translate size={17} />
                  {isTranslating ? "Đang dịch..." : "Dịch ngay"}
                </button>
              </div>
            </section>

            {translateError && <div className={styles.errorBox}>{translateError}</div>}

            {translateResult && (
              <article className={styles.card}>
                <div className={styles.wordHeader}>
                  <span className={styles.statusBadge}>{translateResult.provider}</span>
                  <div className={styles.wordActions}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() =>
                        speakText(
                          translateResult.translatedText,
                          translateResult.targetLang === "vi" ? "vi-VN" : "en-US",
                        )
                      }
                      title="Nghe bản dịch"
                    >
                      <SpeakerHigh size={18} weight="fill" />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => {
                        void navigator.clipboard?.writeText(translateResult.translatedText);
                        setCopied(true);
                      }}
                      title="Sao chép bản dịch"
                    >
                      {copied ? <Check size={18} weight="bold" /> : <Copy size={18} />}
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.55, color: "#111827" }}>
                  {translateResult.translatedText}
                </div>

                {translateResult.ieltsTip && (
                  <div className={styles.tipBox}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, marginBottom: 4 }}>
                      <Lightbulb size={16} weight="fill" color="#bd4f70" />
                      Gợi ý IELTS
                    </div>
                    {translateResult.ieltsTip}
                  </div>
                )}

                {translateResult.keyVocabulary.length > 0 && (
                  <>
                    <h3 className={styles.sectionTitle}>✦ Từ khóa nổi bật (bấm để tra & lưu)</h3>
                    <div className={styles.chipRow}>
                      {translateResult.keyVocabulary.map((kv) => (
                        <button
                          key={kv.term}
                          type="button"
                          className={styles.chipBtn}
                          onClick={() => {
                            setQuery(kv.term);
                            setMode("lookup");
                            void runLookup(kv.term, "AUTO");
                          }}
                        >
                          {kv.term} ({kv.partOfSpeech}): {kv.meaning}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </article>
            )}
          </>
        )}
      </div>
    </div>
  );
}
