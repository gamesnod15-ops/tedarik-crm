import type { getEkstre } from "./ekstre";
import { donemAdi } from "./ekstre";
import { formatMoney } from "./format";

type Ekstre = NonNullable<Awaited<ReturnType<typeof getEkstre>>>;

/** Hesap ekstresi PDF'i WhatsApp'a gönderilirken yanına yazılan hazır mesaj. */
export function ekstreMesaji(e: Ekstre): string {
  const musteri = e.cari.tipi === "MUSTERI";
  const b = e.sonBakiye;
  let bakiye = "";
  if (!b.isZero()) {
    if (musteri) bakiye = b.isNegative() ? `Alacak bakiyeniz: ${formatMoney(b.abs())}` : `Ödenecek bakiye: ${formatMoney(b)}`;
    else bakiye = b.isNegative() ? `Size olan alacağımız: ${formatMoney(b.abs())}` : `Size olan borcumuz: ${formatMoney(b)}`;
  }
  const satirlar = [`Merhaba ${e.cari.unvan},`, `${donemAdi(e.donem)} hesap ekstreniz ektedir.`];
  if (bakiye) satirlar.push(bakiye);
  satirlar.push("", "Tuşba Nakış");
  return satirlar.join("\n");
}
