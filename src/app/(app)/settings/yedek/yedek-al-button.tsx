"use client";

import { useActionState, useEffect } from "react";
import { useToast } from "@/components/toast";
import { yedekAlAction, type YedekState } from "./actions";

export function YedekAlButton() {
  const toast = useToast();
  const [state, action, pending] = useActionState<YedekState>(yedekAlAction, undefined);

  useEffect(() => {
    if (state?.ok) toast.success(state.ok);
    if (state?.error) toast.error(state.error);
  }, [state, toast]);

  return (
    <form action={action}>
      <button disabled={pending} className="btn-secondary">{pending ? "Yedek alınıyor…" : "Şimdi yedek al"}</button>
    </form>
  );
}
