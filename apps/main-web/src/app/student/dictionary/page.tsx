"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DictionaryWorkspace } from "@/features/dictionary/DictionaryWorkspace";

function StudentDictionaryContent() {
  const params = useSearchParams();
  const initialQuery = params.get("q") || "";
  const initialMode = params.get("mode") === "translate" ? "translate" : "lookup";
  return <DictionaryWorkspace initialQuery={initialQuery} initialMode={initialMode} />;
}

export default function StudentDictionaryPage() {
  return (
    <Suspense fallback={null}>
      <StudentDictionaryContent />
    </Suspense>
  );
}
