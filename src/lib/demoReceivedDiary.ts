import "server-only";

import { cookies } from "next/headers";

const DEMO_COMMENT_COOKIE = "exchange-diary-demo-comment";

export async function getDemoReceivedDiaryComment() {
  const value = (await cookies()).get(DEMO_COMMENT_COOKIE)?.value;

  if (!value) {
    return null;
  }

  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export async function saveDemoReceivedDiaryComment(comment: string) {
  (await cookies()).set(DEMO_COMMENT_COOKIE, encodeURIComponent(comment), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
}
