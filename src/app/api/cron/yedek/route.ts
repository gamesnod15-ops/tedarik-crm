import { yedekAl } from "@/lib/yedek";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Zamanlanmış yedek (cPanel Cron İşleri, günde üç kez): veritabanının tamamını tek yedek dosyasının üzerine yazar.
 * Yetki: günlük görevle aynı, "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Yetkisiz." }, { status: 401 });
  }
  try {
    const bilgi = await yedekAl();
    return Response.json({ ok: true, tarih: bilgi.tarih, boyut: bilgi.boyut, sureMs: bilgi.sureMs });
  } catch {
    return Response.json({ error: "Yedek alınamadı, sunucu günlüğüne bakın." }, { status: 500 });
  }
}
