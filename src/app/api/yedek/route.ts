import fs from "node:fs";
import { Readable } from "node:stream";
import { audit } from "@/lib/audit";
import { can, getCurrentUser } from "@/lib/session";
import { sonYedekBilgisi, yedekDosyasi } from "@/lib/yedek";

export const dynamic = "force-dynamic";

/** Son yedek dosyasını indirir. Yalnızca yönetim paneline erişimi olan kullanıcılar. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) return Response.json({ error: "Giriş gerekli." }, { status: 401 });
  if (!can(user, "admin:access")) return Response.json({ error: "Yetkiniz yok." }, { status: 403 });

  const bilgi = await sonYedekBilgisi();
  if (!bilgi) return Response.json({ error: "Henüz yedek yok." }, { status: 404 });

  // Dosya önce açılır: indirme sürerken yeni yedek yerine konsa bile (rename) açık olan dosya eksiksiz okunur.
  const handle = await fs.promises.open(yedekDosyasi(), "r");
  const boyut = (await handle.stat()).size;
  const dosya = handle.createReadStream();
  const damga = new Intl.DateTimeFormat("sv-SE", {
    timeZone: process.env.APP_TIMEZONE || "Europe/Istanbul",
    dateStyle: "short",
    timeStyle: "short",
  })
    .format(new Date(bilgi.tarih))
    .replace(" ", "-")
    .replace(":", "");

  await audit({ userId: user.id, action: "yedek.indir", meta: { yedekTarihi: bilgi.tarih } });

  return new Response(Readable.toWeb(dosya) as ReadableStream, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Length": String(boyut),
      "Content-Disposition": `attachment; filename="tusbacrm-yedek-${damga}.sql.gz"`,
      "Cache-Control": "no-store",
    },
  });
}
