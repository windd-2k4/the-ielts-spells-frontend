export interface SystemTestAssignment {
  id: string;
  testVersionId: string;
  title: string;
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING";
  instructions: string | null;
  mode: "PRACTICE" | "EXAM";
  opensAt: string | null;
  closesAt: string;
  maxAttempts: number;
  durationMinutes: number;
  showResultAfterSubmit: boolean;
  archivedAt: string | null;
  attemptsCount: number;
  activeAttemptId: string | null;
  coverImage?: { fileUrl?: string; altText?: string } | null;
}

export interface CreateSystemTestAssignment {
  testVersionId: string;
  opensAt: string | null;
  closesAt: string;
  maxAttempts: number;
  mode: "PRACTICE" | "EXAM";
  durationSeconds: number | null;
  showResultAfterSubmit: boolean;
  instructions: string | null;
}

export interface SystemTestStudentResult {
  studentId: string;
  fullName: string;
  studentCode: string | null;
  attemptsCount: number;
  averageScore: number | null;
  attemptId: string;
  attemptNo: number;
  status: string;
  score: number | null;
  maxScore: number | null;
  startedAt: string;
  submittedAt: string;
  durationSeconds: number | null;
  sections: Array<{ sectionNo: number; score: number; maxScore: number }>;
  wrongQuestions: number[];
}
