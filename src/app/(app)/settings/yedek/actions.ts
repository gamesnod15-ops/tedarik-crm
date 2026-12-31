"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/session";
import { yedekAl } from "@/lib/yedek";

export type YedekState = { error?: string; ok?: string } | undefined;

export async function yedekAlAction(_prev: YedekState): Promise<YedekState> {
  const user = await requireUser("admin:access");
  try {
    const bilgi = await yedekAl();
    await audit({ userId: user.id, action: "yedek.al", meta: { boyut: bilgi.boyut } });
    revalidatePath("/settings/yedek");
    return { ok: "Yedek alındı." };
  } catch {
    return { error: "Yedek alınamadı. Lütfen tekrar deneyin." };
  }
}
