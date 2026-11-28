"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MagnifyingGlass, Translate, X } from "@phosphor-icons/react";
import { type DictionarySuggestItem, suggestWords } from "./dictionaryApi";
import { openQuickDictionary } from "./QuickLookupOverlay";
import styles from "./DictionaryWorkspace.module.css";

export function TopDictionarySearchBar() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<DictionarySuggestItem[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setSuggestions([]);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.split(/\s+/).length > 3) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const items = await suggestWords(trimmed, "AUTO", 6);
        setSuggestions(items);
      } catch {
        setSuggestions([]);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  function submit(value: string) {
    const clean = value.trim();
    setSuggestions([]);
    openQuickDictionary(clean);
  }

  return (
    <div ref={containerRef} style={{ position: "relative", marginBottom: 14 }}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(query);
        }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          background: "#ffffff",
          border: "1px solid #ebdbe2",
          borderRadius: 14,
          padding: "6px 8px 6px 14px",
          boxShadow: "0 2px 10px rgba(189, 79, 112, 0.05)",
        }}
      >
        <MagnifyingGlass size={18} color="#bd4f70" weight="bold" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tra nhanh từ vựng Anh ↔ Việt hoặc nhập câu để dịch..."
          style={{
            flex: 1,
            border: 0,
            outline: "none",
            fontSize: 14,
            background: "transparent",
            color: "#111827",
          }}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSuggestions([]);
            }}
            style={{
              border: 0,
              background: "transparent",
              color: "#64748b",
              cursor: "pointer",
              display: "grid",
              placeItems: "center",
            }}
            aria-label="Xóa từ khóa"
          >
            <X size={16} />
          </button>
        )}
        <button type="submit" className={styles.primaryBtn} style={{ padding: "8px 14px", fontSize: 13 }}>
          Tra nhanh
        </button>
        <Link
          href={query.trim() ? `/student/dictionary?q=${encodeURIComponent(query.trim())}&mode=translate` : "/student/dictionary?mode=translate"}
          className={styles.dirBtn}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            textDecoration: "none",
            background: "#fceef2",
            color: "#bd4f70",
            borderColor: "#f7ccd6",
            padding: "8px 12px",
          }}
        >
          <Translate size={15} weight="bold" />
          Dịch câu
        </Link>
      </form>

      {suggestions.length > 0 && (
        <div
          className={styles.suggestList}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: "calc(100% + 6px)",
            zIndex: 30,
            boxShadow: "0 12px 28px rgba(17, 24, 39, 0.12)",
          }}
        >
          {suggestions.map((item) => (
            <button
              key={`${item.direction}-${item.headword}`}
              type="button"
              className={styles.suggestItem}
              onClick={() => {
                setQuery(item.headword);
                submit(item.headword);
              }}
            >
              <span>
                <span className={styles.suggestHead}>{item.headword}</span>
                {item.ipa && <span className={styles.suggestIpa}>{item.ipa}</span>}
              </span>
              {item.summary && <span className={styles.suggestSummary}>{item.summary}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
