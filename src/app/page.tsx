import { redirect } from "next/navigation";

import DiariesPage from "@/app/diaries/page";
import { hasSubmittedDiaryToday } from "@/lib/entries/todayEntry";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const submittedToday = await hasSubmittedDiaryToday();

  if (!submittedToday) {
    redirect("/write");
  }

  return <DiariesPage />;
}
