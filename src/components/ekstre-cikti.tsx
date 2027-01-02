"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Modal } from "./modal";

type Islem = "pdf" | "yazdir";

/**
 * Ekstre "PDF indir" ve "Yazdır" düğmeleri. Tıklanınca önce tarih aralığı seçilir (varsayılan: ekranda açık dönem).
 * PDF: `pdfBase?ay=BAS_BIT` indirilir. Yazdır: sayfa o aralıkla açılır (?yazdir=1) ve yüklenince yazdırma penceresi gelir.
 * İki tarih de boş bırakılırsa tüm hareketler alınır.
 */
export function EkstreCikti({
  pdfBase,
  pdfParams = {},
  pageParams = {},
  varsayilan,
  yazdirLabel = "Ekstreyi yazdır",
  pdfLabel = "PDF indir",
  pdfClassName = "btn-secondary",
  bugun,
}: {
  pdfBase: string;
  pdfParams?: Record<string, string>;
  /** Yazdırmak için sayfa yeniden açılırken korunacak diğer adres parametreleri. */
  pageParams?: Record<string, string | undefined>;
  varsayilan: { bas: string; bit: string } | null;
  yazdirLabel?: string;
  pdfLabel?: string;
  pdfClassName?: string;
  bugun: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [islem, setIslem] = useState<Islem | null>(null);
  const [bas, setBas] = useState(varsayilan?.bas ?? "");
  const [bit, setBit] = useState(varsayilan?.bit ?? "");
  const [hata, setHata] = useState("");

  function ac(i: Islem) {
    setBas(varsayilan?.bas ?? "");
    setBit(varsayilan?.bit ?? "");
    setHata("");
    setIslem(i);
  }

  function hizli(secim: "buAy" | "gecenAy" | "buYil" | "tum") {
    const [y, m] = bugun.split("-").map(Number);
    const gun = (d: Date) => d.toISOString().slice(0, 10);
    if (secim === "tum") return (setBas(""), setBit(""));
    if (secim === "buYil") return (setBas(`${y}-01-01`), setBit(bugun));
    const ofs = secim === "buAy" ? 0 : -1;
    setBas(gun(new Date(Date.UTC(y, m - 1 + ofs, 1))));
    setBit(gun(new Date(Date.UTC(y, m + ofs, 0))));
  }

  function onayla(e: React.FormEvent) {
    e.preventDefault();
    if ((bas && !bit) || (!bas && bit)) return setHata("Başlangıç ve bitiş tarihini birlikte seçin, ya da ikisini de boş bırakın.");
    if (bas && bit && bas > bit) return setHata("Başlangıç tarihi bitişten sonra olamaz.");
    const ay = bas && bit ? `${bas}_${bit}` : "tum";
    const secilen = islem;
    setIslem(null);
    if (secilen === "pdf") {
      const q = new URLSearchParams({ ...pdfParams, ay });
      window.location.href = `${pdfBase}?${q}`;
    } else {
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(pageParams)) if (v) q.set(k, v);
      q.set("ay", ay);
      q.set("yazdir", "1");
      router.push(`${pathname}?${q}`);
    }
  }

  return (
    <>
      <button type="button" onClick={() => ac("pdf")} className={`${pdfClassName} print:hidden`}>{pdfLabel}</button>
      <button type="button" onClick={() => ac("yazdir")} className="btn-secondary print:hidden">{yazdirLabel}</button>
      <Modal open={islem !== null} onClose={() => setIslem(null)} title={islem === "pdf" ? "PDF için tarih aralığı" : "Yazdırmak için tarih aralığı"}>
        <form onSubmit={onayla} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => hizli("buAy")}>Bu ay</button>
            <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => hizli("gecenAy")}>Geçen ay</button>
            <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => hizli("buYil")}>Bu yıl</button>
            <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => hizli("tum")}>Tüm hareketler</button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="ekstre-bas">Başlangıç</label>
              <input id="ekstre-bas" type="date" value={bas} onChange={(e) => setBas(e.target.value)} className="input w-full" />
            </div>
            <div>
              <label className="label" htmlFor="ekstre-bit">Bitiş</label>
              <input id="ekstre-bit" type="date" value={bit} onChange={(e) => setBit(e.target.value)} className="input w-full" />
            </div>
          </div>
          <p className="text-xs text-slate-500">İki tarih de dahildir. İkisini de boş bırakırsanız tüm hareketler alınır.</p>
          {hata && <p role="alert" className="text-sm text-red-700">{hata}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setIslem(null)}>Vazgeç</button>
            <button type="submit" className="btn-primary">{islem === "pdf" ? "PDF indir" : "Yazdır"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Adreste ?yazdir=1 varsa sayfa yüklenince yazdırma penceresini açar ve parametreyi adresten siler. */
export function OtomatikYazdir() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const yazdir = sp.get("yazdir") === "1";

  useEffect(() => {
    if (!yazdir) return;
    const t = setTimeout(() => {
      window.print();
      const q = new URLSearchParams(sp.toString());
      q.delete("yazdir");
      router.replace(`${pathname}?${q}`, { scroll: false });
    }, 300);
    return () => clearTimeout(t);
  }, [yazdir, sp, router, pathname]);

  return null;
}
