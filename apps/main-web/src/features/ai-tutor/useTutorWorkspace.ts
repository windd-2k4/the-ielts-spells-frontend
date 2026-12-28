"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AiAccessUsage, TutorConversationPage, TutorGeneration, TutorHistory, TutorMessage, TutorOptions, TutorSelection, TutorContextRef } from "@ielts/contracts";
import { getAiAccessUsage } from "@/features/ai-connections/aiConnectionsApi";
import * as api from "./tutorApi";

export const isGenerating = (g: TutorGeneration | null | undefined) => !!g && (g.status === "PENDING" || g.status === "STREAMING");
const message = (e: unknown) => e instanceof Error ? e.message : "Chưa thể hoàn tất. Vui lòng thử lại.";

export function useTutorWorkspace(initialContext?: TutorContextRef, embedded = false, initialConversation?: string | null) {
  const [list, setList] = useState<TutorConversationPage | null>(null);
  const [history, setHistory] = useState<TutorHistory | null>(null);
  const [options, setOptions] = useState<TutorOptions | null>(null);
  const [usage, setUsage] = useState<AiAccessUsage | null>(null);
  const [selection, setSelection] = useState<TutorSelection>({});
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const [notice, setNotice] = useState("");
  const [reconnect, setReconnect] = useState(0);
  const [contextConsent, setContextConsent] = useState(false);
  const [toolsEnabled, setToolsEnabled] = useState(false);
  useEffect(() => setContextConsent(false), [toolsEnabled, selection.provider, selection.source, selection.model, history?.context?.reference.resourceId, history?.context?.reference.questionKey]);
  const request = useRef<{ id: string; text: string; conversation: string } | null>(null);
  const lock = useRef(false);
  const regenerationRequest = useRef<{ parent: string; id: string } | null>(null);
  const selected = useRef<string | null>(null);
  const latestHistory = useRef(history); latestHistory.current = history;
  const loadSequence = useRef(0);
  const initialized = useRef(false);
  const contextKey = JSON.stringify(initialContext);
  const priorContext = useRef(contextKey);
  const active = history?.messages.slice().reverse().find(m => isGenerating(m.generation))?.generation;
  const refreshList = useCallback(async () => setList(await api.conversations(query, archived)), [query, archived]);
  const refreshOptions = useCallback(async () => {
    const [o, u] = await Promise.all([api.tutorOptions(selected.current ?? undefined), getAiAccessUsage()]); setOptions(o); setUsage(u);
  }, []);
  useEffect(() => {
    const updateDefault = () => {
      setContextConsent(false);
      setOptions(null);
      setSelection({});
      void refreshOptions().catch(e => setError(message(e)));
    };
    window.addEventListener("tutor-default-changed", updateDefault);
    return () => window.removeEventListener("tutor-default-changed", updateDefault);
  }, [refreshOptions]);
  const open = useCallback(async (id: string) => {
    const sequence = ++loadSequence.current; selected.current = id; setLoading(true); setError(""); setConnectionError("");
    try {
      const h = await api.conversationHistory(id);
      if (sequence === loadSequence.current) {
        setHistory(h);
        void refreshOptions().catch(e => setError(message(e)));
        const last = h.messages.slice().reverse().find(m => m.generation)?.generation;
        if (last && (last.status === "FAILED" || last.status === "INTERRUPTED")) {
          const user = h.messages.find(m => m.id === last.userMessageId);
          if (user) setDraft(d => d || user.content);
        }
        if (!embedded) window.history.replaceState(null, "", `/student/ai-tutor?conversation=${encodeURIComponent(id)}`);
      }
    } catch (e) { if (sequence === loadSequence.current) { setError(message(e)); setHistory(null); } }
    finally { if (sequence === loadSequence.current) setLoading(false); }
  }, [embedded, refreshOptions]);
  useEffect(() => {
    const timer = setTimeout(() => { void refreshList().catch(e => setError(message(e))); }, 250);
    return () => clearTimeout(timer);
  }, [refreshList]);
  useEffect(() => {
    if (initialized.current) return; initialized.current = true;
    void refreshOptions().catch(e => setError(message(e))).finally(() => setLoading(false));
    const id = embedded ? initialConversation : new URLSearchParams(window.location.search).get("conversation");
    if (id && initialContext) void (async () => {
      try {
        const existing = await api.conversationHistory(id), ref = existing.context?.reference;
        const matches = ref?.type === initialContext.type && ref.resourceId === initialContext.resourceId && (ref.questionKey ?? null) === (initialContext.questionKey ?? null) && (!initialContext.testVersionId || ref.testVersionId === initialContext.testVersionId);
        if (!matches) await api.changeTutorContext(id, initialContext);
        await open(id);
      } catch (e) { await open(id); setError(message(e)); }
    })();
    else if (id) void open(id);
    else if (initialContext) void (async () => { try { const c = await api.createConversation(); await api.changeTutorContext(c.id, initialContext); await open(c.id); await refreshList(); } catch (e) { setError(message(e)); } })();
  // Initial context is pinned by the launcher; later changes use the explicit selector.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshOptions, open]);
  useEffect(() => { if (priorContext.current !== contextKey) { priorContext.current = contextKey; if (initialContext) void changeContext(initialContext); } }, [contextKey]);
  const applyGeneration = useCallback((g: TutorGeneration) => {
    setHistory(h => h?.conversation.id === g.conversationId ? { ...h, messages: h.messages.map(m => m.id === g.id ? { ...m, generation: g } : m) } : h);
  }, []);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController(); let sequence = 0, content = "", terminal = false;
    setConnectionError("");
    const id = active.id, conversationId = active.conversationId;
    const refresh = async () => {
      const requestedAt = loadSequence.current;
      const h = await api.conversationHistory(conversationId);
      if (selected.current === conversationId && requestedAt === loadSequence.current) setHistory(h);
      await Promise.all([refreshList(), refreshOptions()]);
    };
    void api.subscribeTutorGeneration(id, controller.signal, event => {
      if (event.sequence <= sequence) return; sequence = event.sequence;
      if (event.type === "delta") content += String(event.data.text ?? "");
      const received = content;
      setHistory(h => !h || h.conversation.id !== conversationId ? h : { ...h, messages: h.messages.map(m => {
        if (m.id !== id || !m.generation) return m;
        const generation = { ...m.generation, eventSequence: sequence };
        if (event.type === "started") Object.assign(generation, { status: "STREAMING", source: event.data.source, provider: event.data.provider, model: event.data.model, contextTruncated: event.data.contextTruncated });
        if (["completed", "cancelled", "failed", "interrupted"].includes(event.type)) Object.assign(generation, { status: event.data.status, errorCode: event.data.code ?? null });
        return { ...m, content: event.type === "delta" ? received : m.content, generation };
      }) });
      if (["completed", "cancelled", "failed", "interrupted"].includes(event.type)) {
        terminal = true;
        if (event.type === "failed" || event.type === "interrupted") {
          setError(`Phản hồi ${event.type === "interrupted" ? "bị gián đoạn" : "chưa tạo được"}. Kiểm tra nguồn AI hoặc hạn mức rồi thử lại.`);
          const user = latestHistory.current?.messages.find(m => m.id === active.userMessageId);
          if (user) setDraft(d => d || user.content);
        }
        void refresh().catch(e => setError(message(e)));
      }
    }).then(async () => {
      if (controller.signal.aborted || terminal) return;
      const state = await api.tutorGeneration(id);
      if (controller.signal.aborted) return;
      applyGeneration(state);
      if (isGenerating(state)) setConnectionError("Kết nối phản hồi đã gián đoạn. Nội dung hiện có được giữ lại; hãy kết nối lại để đọc trạng thái, không tạo lượt AI mới.");
      else await refresh();
    }).catch(e => { if (!controller.signal.aborted) setConnectionError(message(e) + " Nội dung được giữ lại. Kết nối lại để đồng bộ trạng thái."); });
    return () => controller.abort();
  // Generation identity controls the subscription; every delta must not open another stream.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, reconnect]);
  async function action(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); setNotice("");
    try { await fn(); } catch (e) { setError(message(e)); }
    finally { lock.current = false; setBusy(false); }
  }
  async function newConversation() {
    await action(async () => { setDraft(""); request.current = null; const c = await api.createConversation(); await open(c.id); await refreshList(); });
  }
  async function send() {
    const text = draft.trim(); if (!text || active) return;
    await action(async () => {
      let conversation = history?.conversation.id ?? (request.current?.text === text ? request.current.conversation : undefined);
      if (!conversation) { const c = await api.createConversation(); conversation = c.id; selected.current = c.id; }
      const previous = request.current;
      const clientId = previous?.text === text && previous.conversation === conversation ? previous.id : crypto.randomUUID();
      request.current = { id: clientId, text, conversation };
      await api.sendTutorMessage(conversation, text, clientId, selection, contextConsent ? selection.provider : undefined, toolsEnabled);
      setDraft(current => current.trim() === text ? "" : current); request.current = null; await open(conversation); await refreshList();
    });
  }
  async function regenerate(g: TutorGeneration) {
    await action(async () => {
      const id = regenerationRequest.current?.parent === g.id ? regenerationRequest.current.id : crypto.randomUUID();
      regenerationRequest.current = { parent: g.id, id };
      if (g.learningContext?.context && JSON.stringify(g.learningContext.context.reference) !== JSON.stringify(history?.context?.reference)) throw new Error("Chọn lại ngữ cảnh của phản hồi trước khi tạo lại.");
      await api.regenerateTutorMessage(g.id, id, selection, contextConsent ? selection.provider : undefined); regenerationRequest.current = null;
      await open(g.conversationId); await refreshList();
    });
  }
  async function stop() {
    if (!active) return;
    await action(async () => { applyGeneration(await api.cancelTutorGeneration(active.id)); await open(active.conversationId); setNotice("Đã dừng phản hồi. Nhà cung cấp có thể vẫn ghi nhận phần đã xử lý."); await refreshOptions(); });
  }
  async function rename() {
    if (!history) return; const title = window.prompt("Tên cuộc trò chuyện", history.conversation.title)?.trim(); if (!title) return;
    await action(async () => { const c = await api.updateConversation(history.conversation, title.slice(0, 120), history.conversation.archived); setHistory(h => h ? { ...h, conversation: c } : h); await refreshList(); });
  }
  async function archive() {
    if (!history) return;
    await action(async () => { const c = await api.updateConversation(history.conversation, history.conversation.title, !history.conversation.archived); setHistory(h => h ? { ...h, conversation: c } : h); await refreshList(); });
  }
  async function remove() {
    if (!history || !window.confirm("Xóa cuộc trò chuyện và toàn bộ tin nhắn? Thao tác này không thể hoàn tác.")) return;
    await action(async () => { await api.deleteConversation(history.conversation.id); selected.current = null; setHistory(null); window.history.replaceState(null, "", "/student/ai-tutor"); await refreshList(); });
  }
  async function feedback(m: TutorMessage, value: "HELPFUL" | "NOT_HELPFUL") {
    await action(async () => { const next = m.feedback === value ? null : value; await api.tutorFeedback(m.id, next); setHistory(h => h ? { ...h, messages: h.messages.map(row => row.id === m.id ? { ...row, feedback: next } : row) } : h); });
  }
  async function older() {
    if (!history?.messages.length) return;
    await action(async () => { const h = await api.conversationHistory(history.conversation.id, history.messages[0].position); setHistory(old => old ? { ...h, messages: [...h.messages, ...old.messages] } : h); });
  }
  async function moreConversations() {
    if (!list || list.last) return;
    await action(async () => { const next = await api.conversations(query, archived, list.page + 1); setList(old => ({ ...next, content: [...(old?.content ?? []), ...next.content] })); });
  }
  async function changeContext(ref: TutorContextRef) {
    await action(async () => { const id = history?.conversation.id ?? (await api.createConversation()).id; await api.changeTutorContext(id, ref); request.current = null; regenerationRequest.current = null; setContextConsent(false); await open(id); await refreshList(); });
  }
  return { list, history, options, usage, selection, setSelection, query, setQuery, archived, setArchived, draft, setDraft, busy, loading, error, connectionError, notice, active,
    open, action, newConversation, send, regenerate, stop, rename, archive, remove, feedback, older, moreConversations, refreshOptions,
    contextConsent, setContextConsent, toolsEnabled, setToolsEnabled, changeContext, reconnect: () => setReconnect(n => n + 1) };
}
