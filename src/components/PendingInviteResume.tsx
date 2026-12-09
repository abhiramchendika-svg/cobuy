"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const KEY = "cobuy.pendingInvite";

/** After sign-in, sends someone who arrived through an invitation back to it. */
export function PendingInviteResume() {
  const router = useRouter();
  useEffect(() => {
    if (localStorage.getItem(KEY)) router.replace("/join");
  }, [router]);
  return null;
}
