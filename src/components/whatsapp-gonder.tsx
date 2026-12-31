"use client";

import { useState } from "react";
import { useToast } from "./toast";

/** "0532 123 45 67" → "905321234567" (wa.me biçimi). Geçersizse null. */
function waNumara(telefon: string | null | undefined): string | null {
  if (!telefon) return null;
  let d = telefon.replace(/\D/g, "");
  if (d.startsWith("90") && d.length === 12) return d;
  if (d.startsWith("0")) d = d.slice(1);
  return d.length === 10 ? `90${d}` : null;
}

/** Telefon / tablet: dosya paylaşımı (Web Share) ile PDF doğrudan WhatsApp'a dosya olarak gider. */
function dokunmatik() {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}

function dosyaAdi(res: Response, yedek: string) {
  const cd = res.headers.get("Content-Disposition") ?? "";
  const utf = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (utf) return decodeURIComponent(utf[1]);
  const duz = /filename="([^"]+)"/i.exec(cd);
  return duz ? duz[1] : yedek;
}

const WaIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
    <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3zM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4c-1-1.6-1.5-3.4-1.5-5.2 0-5.4 4.4-9.8 9.8-9.8 2.6 0 5.1 1 6.9 2.9 1.8 1.8 2.9 4.3 2.9 6.9 0 5.4-4.4 9.8-9.8 9.8zm8.3-18.1C18.1 1.5 15.1.3 12 .3 5.5.3.3 5.5.3 12c0 2.1.5 4.1 1.6 5.9L.2 23.7l6-1.6c1.7.9 3.7 1.4 5.7 1.4 6.5 0 11.7-5.2 11.7-11.7 0-3.1-1.2-6.1-3.3-8.1z" />
  </svg>
);

/**
 * PDF'i müşterinin WhatsApp'ına gönderir.
 * Telefonda: paylaşım menüsü açılır, PDF dosya olarak WhatsApp'a eklenir.
 * Bilgisayarda: PDF indirilir ve müşterinin WhatsApp sohbeti hazır mesajla açılır; dosya sohbete sürüklenir.
 */
export function WhatsappGonder({
  pdfUrl,
  telefon,
  mesaj,
  label = "WhatsApp'a gönder",
  variant = "button",
}: {
  pdfUrl: string;
  telefon: string | null | undefined;
  mesaj: string;
  label?: string;
  variant?: "button" | "link";
}) {
  const toast = useToast();
  const [durum, setDurum] = useState<"bos" | "hazirlaniyor">("bos");
  // Telefonda dosya hazırlanırken paylaşım izni düşerse dosya saklanır, ikinci dokunuşta hemen paylaşılır.
  const [hazir, setHazir] = useState<File | null>(null);
  const numara = waNumara(telefon);

  async function pdfGetir(): Promise<File> {
    const res = await fetch(pdfUrl, { credentials: "same-origin" });
    if (!res.ok) throw new Error("PDF oluşturulamadı.");
    const blob = await res.blob();
    return new File([blob], dosyaAdi(res, "Ekstre.pdf"), { type: "application/pdf" });
  }

  async function paylas(file: File) {
    try {
      await navigator.share({ files: [file], text: mesaj });
      setHazir(null);
      if (numara) toast.info(`WhatsApp'ta ${telefon} numaralı kişiyi seçin.`);
    } catch (e) {
      const ad = (e as DOMException)?.name;
      if (ad === "AbortError") return setHazir(null); // kullanıcı vazgeçti
      if (ad === "NotAllowedError") {
        setHazir(file);
        toast.info("Dosya hazır. Göndermek için butona tekrar dokunun.");
        return;
      }
      throw e;
    }
  }

  async function tikla() {
    if (durum === "hazirlaniyor") return;

    if (hazir) {
      await paylas(hazir).catch(() => toast.error("Paylaşım açılamadı."));
      return;
    }

    const telefonda = dokunmatik() && typeof navigator.canShare === "function";

    // Bilgisayar: sohbet sekmesi tıklamayla hemen açılmalı, yoksa tarayıcı açılır pencereyi engeller.
    const sohbetUrl = numara ? `https://wa.me/${numara}?text=${encodeURIComponent(mesaj)}` : `https://wa.me/?text=${encodeURIComponent(mesaj)}`;
    if (!telefonda) window.open(sohbetUrl, "_blank", "noopener");

    setDurum("hazirlaniyor");
    try {
      const file = await pdfGetir();

      if (telefonda && navigator.canShare({ files: [file] })) {
        await paylas(file);
        return;
      }

      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);

      if (telefonda) {
        // Dosya paylaşımı desteklenmiyor: sohbeti aç, indirilen dosya elle eklenir.
        window.location.href = sohbetUrl;
      }
      toast.success(
        numara
          ? "PDF indirildi. Açılan WhatsApp sohbetine dosyayı sürükleyip gönderin."
          : "PDF indirildi. Kayıtlı telefon olmadığı için WhatsApp'ta kişiyi kendiniz seçin.",
      );
    } catch {
      toast.error("PDF hazırlanamadı, lütfen tekrar deneyin.");
    } finally {
      setDurum("bos");
    }
  }

  const yazi = durum === "hazirlaniyor" ? "Hazırlanıyor…" : hazir ? "Dosya hazır, gönder" : label;
  const baslik = numara ? `${telefon} numarasına WhatsApp ile gönder` : "Kayıtlı geçerli telefon yok, WhatsApp'ta kişi seçilir";

  if (variant === "link") {
    return (
      <button type="button" onClick={tikla} disabled={durum === "hazirlaniyor"} title={baslik} className="text-sm font-medium text-emerald-700 hover:underline disabled:opacity-60">
        {durum === "hazirlaniyor" ? "…" : "WhatsApp"}
      </button>
    );
  }

  return (
    <button type="button" onClick={tikla} disabled={durum === "hazirlaniyor"} title={baslik} className="btn-secondary gap-2 print:hidden">
      <span className="text-emerald-600"><WaIcon /></span>
      {yazi}
    </button>
  );
}
