import { redirect } from "next/navigation";

export default function StudentProgressPage() {
  redirect("/student/journey?view=progress");
}
