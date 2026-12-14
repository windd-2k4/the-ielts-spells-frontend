"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Translate, Cards, SpeakerHigh, SpinnerGap, X } from "@phosphor-icons/react";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import { lookupQuickDictionary } from "@/features/reading/quickDictionaryApi";
import { addVocabularyCard, createVocabularyTopic, getVocabularyNotebook, type SaveVocabularyCardInput, type VocabularyCard, type VocabularyTopic } from "./flashcardApi";
import { requestMessage } from "@/features/reading/readingFormat";
import styles from "./VocabularySaveDialog.module.css";

/** One destination picker for quick saves from selections, dictionary and feedback. */
export function useVocabularySave({ examMode = false }: { examMode?: boolean } = {}) {
  const [input, setInput] = useState<{ card: SaveVocabularyCardInput; phonetic?: string | null } | null>(null);
  const resolveRef = useRef<((card: VocabularyCard | null) => void) | null>(null);
  useEffect(() => () => { resolveRef.current?.(null); resolveRef.current = null; }, []);
  function finish(card: VocabularyCard | null) {
    resolveRef.current?.(card); resolveRef.current = null; setInput(null);
  }
  function saveVocabularyCard(value: SaveVocabularyCardInput, phonetic?: string | null) {
    if (resolveRef.current) return Promise.resolve(null);
    return new Promise<VocabularyCard | null>(resolve => { resolveRef.current = resolve; setInput({ card: { ...value }, phonetic }); });
  }
  return { saveVocabularyCard, vocabularySaveDialog: input ? createPortal(<VocabularySaveDialog input={input.card} initialPhonetic={input.phonetic} examMode={examMode} onFinish={finish} />, document.body) : null };
}

function VocabularySaveDialog({ input, initialPhonetic, examMode, onFinish }: { input: SaveVocabularyCardInput; initialPhonetic?: string | null; examMode: boolean; onFinish: (card: VocabularyCard | null) => void }) {
  const { session } = useStudentSession();
  const recentKey = session?.user.id ? `vocabulary:last-topic:${session.user.id}` : null;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fieldId = useId();
  const [term, setTerm] = useState(input.term);
  const [phonetic, setPhonetic] = useState(initialPhonetic?.trim() ?? "");
  const [lookedUp, setLookedUp] = useState(Boolean(initialPhonetic?.trim()));
  const [exampleSentence, setExampleSentence] = useState(input.exampleSentence ?? "");
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const busyRef = useRef(false);
  const [topics, setTopics] = useState<VocabularyTopic[]>([]);
  const [topicId, setTopicId] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [meaning, setMeaning] = useState(input.meaning ?? "");
  const [partOfSpeech, setPartOfSpeech] = useState(input.partOfSpeech);
  const [translating, setTranslating] = useState(false);
  const lookupId = useRef(0);
  const translatingRef = useRef(false);
  useEffect(() => {
    setSpeaking(false);
    return () => {
      const utterance = utteranceRef.current;
      if (!utterance) return;
      utterance.onend = null; utterance.onerror = null;
      utteranceRef.current = null;
      window.speechSynthesis.cancel();
    };
  }, [term, examMode]);
  useEffect(() => {
    dialogRef.current?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { lookupId.current++; document.body.style.overflow = overflow; };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError("");
    void getVocabularyNotebook().then(notebook => {
      if (active) {
        let recent = "";
        try { recent = (recentKey && localStorage.getItem(recentKey)) || ""; } catch { /* Storage may be disabled. */ }
        if (!notebook.topics.some(topic => topic.id === recent)) recent = [...notebook.cards].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0]?.topicId ?? "";
        const ordered = [...notebook.topics.filter(topic => topic.id === recent), ...notebook.topics.filter(topic => topic.id !== recent)];
        setTopics(ordered); setTopicId(ordered[0]?.id ?? ""); setCreating(ordered.length === 0);
      }
    }).catch(failure => { if (active) setLoadError(requestMessage(failure)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reload, recentKey]);

  function pronounce() {
    if (examMode || busyRef.current || !term.trim()) return;
    if (typeof window.speechSynthesis?.speak !== "function" || typeof window.SpeechSynthesisUtterance !== "function") {
      setError("Trình duyệt này chưa hỗ trợ phát âm."); return;
    }
    setError("");
    if (utteranceRef.current) {
      utteranceRef.current.onend = null; utteranceRef.current.onerror = null;
      utteranceRef.current = null;
      window.speechSynthesis.cancel(); setSpeaking(false); return;
    }
    const utterance = new SpeechSynthesisUtterance(term.trim());
    utterance.lang = "en-US";
    utterance.onend = () => { if (utteranceRef.current === utterance) { utteranceRef.current = null; setSpeaking(false); } };
    utterance.onerror = () => {
      if (utteranceRef.current === utterance) { utteranceRef.current = null; setSpeaking(false); setError("Chưa phát được âm thanh. Bạn hãy thử lại."); }
    };
    try {
      window.speechSynthesis.cancel();
      utteranceRef.current = utterance; setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      utteranceRef.current = null; setSpeaking(false); setError("Chưa phát được âm thanh. Bạn hãy thử lại.");
    }
  }

  async function translate() {
    if (examMode || translatingRef.current || busyRef.current || !term.trim()) return;
    translatingRef.current = true; setTranslating(true); setError("");
    const id = ++lookupId.current;
    try {
      const result = await lookupQuickDictionary(term.trim());
      if (id === lookupId.current) { setMeaning(result.mainTranslation); setPartOfSpeech(result.partOfSpeech || undefined); setPhonetic(result.phonetic?.trim() ?? ""); setLookedUp(true); }
    } catch (failure) { if (id === lookupId.current) setError(requestMessage(failure)); }
    finally { if (id === lookupId.current) { translatingRef.current = false; setTranslating(false); } }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busyRef.current || translatingRef.current || loading || loadError || invalidFields || (creating ? !name.trim() : !topicId)) return;
    busyRef.current = true; setBusy(true); setError("");
    try {
      let destination = topicId;
      if (creating) {
        const topic = await createVocabularyTopic(name.trim());
        destination = topic.id;
        setTopics(current => [...current.filter(item => item.id !== topic.id), topic]);
        setTopicId(topic.id); setCreating(false);
      }
      const card = await addVocabularyCard({ ...input, term: term.trim(), meaning: meaning.trim() || null, exampleSentence: exampleSentence.trim() || null, partOfSpeech, topicId: destination });
      try { if (recentKey) localStorage.setItem(recentKey, destination); } catch { /* Saving the card does not depend on browser storage. */ }
      onFinish(card);
    } catch (failure) { setError(requestMessage(failure)); }
    finally { busyRef.current = false; setBusy(false); }
  }
  const invalidFields = !term.trim() || term.trim().length > 200 || meaning.length > 1000 || exampleSentence.length > 2000;
  return <dialog ref={dialogRef} data-vocabulary-save className={styles.dialog} aria-labelledby="vocabulary-save-title"
    onCancel={event => { event.preventDefault(); if (!busyRef.current) onFinish(null); }}>
    <header><h2 id="vocabulary-save-title"><Cards size={20} /> Lưu vào bộ từ vựng</h2><button type="button" aria-label="Đóng chọn bộ từ" disabled={busy} onClick={() => onFinish(null)}><X size={18} /></button></header>
    <form onSubmit={submit}>
    <label htmlFor={`${fieldId}-term`}>Từ / cụm từ</label>
    <div className={styles.termRow}><input id={`${fieldId}-term`} autoFocus required maxLength={200} value={term} disabled={busy || translating} onChange={event => { setTerm(event.target.value); setPartOfSpeech(undefined); setPhonetic(""); setLookedUp(false); }} /><button type="button" aria-label={examMode ? "Nghe phát âm bị khóa trong chế độ thi thật" : speaking ? "Dừng phát âm" : "Nghe phát âm"} title={examMode ? "Không được nghe phát âm trong chế độ thi thật" : speaking ? "Dừng phát âm" : "Nghe phát âm"} aria-pressed={speaking} disabled={examMode || busy || !term.trim()} onClick={pronounce}><SpeakerHigh size={20} weight={speaking ? "fill" : "regular"} /></button><button type="button" aria-label={examMode ? "Tra từ điển bị khóa trong chế độ thi thật" : "Dịch từ bằng từ điển"} title={examMode ? "Không được tra từ trong chế độ thi thật" : "Dịch từ bằng từ điển"} disabled={examMode || busy || translating || !term.trim()} onClick={() => void translate()}>{translating ? <SpinnerGap className={styles.spin} size={20} /> : <Translate size={20} />}</button></div>
    {!examMode && (phonetic || lookedUp) ? <p className={styles.phonetic} aria-label="Phiên âm IPA" aria-live="polite">{phonetic ? <span lang="en">{phonetic}</span> : "Chưa có phiên âm IPA cho từ/cụm từ này."}</p> : null}
    {translating ? <p className={styles.meaning} role="status">Đang dịch…</p> : null}
    <label htmlFor={`${fieldId}-meaning`}>Nghĩa</label>
    <textarea id={`${fieldId}-meaning`} maxLength={1000} rows={2} value={meaning} disabled={busy || translating} placeholder="Nhập nghĩa hoặc dùng nút dịch từ" onChange={event => setMeaning(event.target.value)} />
    <label htmlFor={`${fieldId}-example`}>Câu ví dụ</label>
    <textarea id={`${fieldId}-example`} maxLength={2000} rows={3} value={exampleSentence} disabled={busy} placeholder="Nhập hoặc chỉnh sửa câu ví dụ" onChange={event => setExampleSentence(event.target.value)} />
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
    {loading ? <p role="status">Đang tải bộ từ vựng…</p> : loadError ? <div role="alert"><p>{loadError}</p><button type="button" onClick={() => setReload(value => value + 1)}>Tải lại bộ từ</button></div> : <>
      {creating ? <label>Tên bộ từ mới<input maxLength={80} required value={name} disabled={busy} placeholder="Ví dụ: Từ vựng Reading" onChange={event => setName(event.target.value)} /></label>
        : <label>Bộ từ vựng<select aria-label="Bộ từ vựng" required value={topicId} disabled={busy} onChange={event => setTopicId(event.target.value)}><option value="" disabled>Chọn bộ từ muốn lưu</option>{topics.map(topic => <option key={topic.id} value={topic.id}>{topic.name} ({topic.cardCount} từ)</option>)}</select></label>}
      {topics.length ? <button className={styles.switchMode} type="button" disabled={busy} onClick={() => { setCreating(value => !value); setError(""); }}>{creating ? "Chọn bộ từ có sẵn" : "+ Tạo bộ từ mới"}</button> : <p className={styles.meaning}>Bạn chưa có bộ từ. Tạo bộ đầu tiên để lưu từ này.</p>}
      <footer><button type="button" disabled={busy} onClick={() => onFinish(null)}>Hủy</button><button type="submit" className={styles.primary} disabled={busy || translating || invalidFields || (creating ? !name.trim() : !topicId)}>{busy ? "Đang lưu…" : creating ? "Tạo bộ và lưu từ" : "Lưu từ"}</button></footer>
    </>}
    </form>
  </dialog>;
}
