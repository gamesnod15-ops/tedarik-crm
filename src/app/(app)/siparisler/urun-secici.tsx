"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { urunAnahtari } from "@/lib/paste";

type Urun = { id: string; ad: string; birim: string; birimFiyat: string; kdvOrani: number };

const money = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ENCOK = 8;

/**
 * Ürün adı girişi: yazdıkça kayıtlı ürün kartlarından eşleşenler girişin altında listelenir.
 * Birine tıklanınca (ya da ok tuşları + Enter) onSec çağrılır; satırın diğer alanlarını form doldurur.
 * Listede olmayan bir ad da serbestçe yazılabilir.
 */
export function UrunSecici({
  value,
  urunler,
  onChange,
  onSec,
}: {
  value: string;
  urunler: Urun[];
  onChange: (v: string) => void;
  onSec: (u: Urun) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listeId = useId();
  const [acik, setAcik] = useState(false);
  const [aktif, setAktif] = useState(0);
  const [konum, setKonum] = useState<{ top: number; left: number; width: number } | null>(null);

  const oneriler = useMemo(() => {
    const q = urunAnahtari(value);
    if (!q) return urunler.slice(0, ENCOK);
    const basta: Urun[] = [];
    const icinde: Urun[] = [];
    for (const u of urunler) {
      const a = urunAnahtari(u.ad);
      if (a === q) continue; // zaten seçili / birebir yazılmış
      if (a.startsWith(q)) basta.push(u);
      else if (a.includes(q)) icinde.push(u);
    }
    return [...basta, ...icinde].slice(0, ENCOK);
  }, [value, urunler]);

  const gorunur = acik && oneriler.length > 0;

  // Liste tablonun/pencerenin kaydırma alanına kırpılmasın diye girişin ekrandaki yerine sabitlenir.
  useLayoutEffect(() => {
    if (!gorunur) return;
    const hesapla = () => {
      const r = inputRef.current?.getBoundingClientRect();
      if (r) setKonum({ top: r.bottom + 4, left: r.left, width: Math.max(r.width, 260) });
    };
    hesapla();
    window.addEventListener("scroll", hesapla, true);
    window.addEventListener("resize", hesapla);
    return () => {
      window.removeEventListener("scroll", hesapla, true);
      window.removeEventListener("resize", hesapla);
    };
  }, [gorunur]);

  useEffect(() => setAktif(0), [value]);

  function sec(u: Urun) {
    onSec(u);
    setAcik(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!gorunur) {
      if (e.key === "ArrowDown") setAcik(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAktif((a) => (a + 1) % oneriler.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAktif((a) => (a - 1 + oneriler.length) % oneriler.length);
    } else if (e.key === "Enter") {
      e.preventDefault(); // formu göndermesin
      sec(oneriler[aktif]);
    } else if (e.key === "Escape") {
      e.preventDefault(); // pencereyi kapatmasın
      e.stopPropagation();
      setAcik(false);
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setAcik(true);
        }}
        onFocus={() => setAcik(true)}
        onBlur={() => setAcik(false)}
        onKeyDown={onKeyDown}
        required
        maxLength={200}
        autoComplete="off"
        role="combobox"
        aria-expanded={gorunur}
        aria-controls={listeId}
        aria-autocomplete="list"
        aria-label="Ürün"
        placeholder="Ürün adını yazın"
        className="input"
      />
      {gorunur && konum && (
        <ul
          id={listeId}
          role="listbox"
          style={{ position: "fixed", top: konum.top, left: konum.left, width: konum.width }}
          className="z-50 max-h-72 overflow-y-auto rounded-lg border border-slate-300 bg-white py-1 shadow-lg"
        >
          {oneriler.map((u, i) => (
            <li
              key={u.id}
              role="option"
              aria-selected={i === aktif}
              // mousedown: giriş odağını kaybedip liste kapanmadan seçim yapılsın
              onMouseDown={(e) => {
                e.preventDefault();
                sec(u);
              }}
              onMouseEnter={() => setAktif(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${i === aktif ? "bg-petrol-50 text-petrol-800" : "text-slate-700"}`}
            >
              <span className="truncate font-medium">{u.ad}</span>
              <span className="shrink-0 text-xs tabular-nums text-slate-500">
                {money.format(Number(u.birimFiyat) || 0)} TL · %{u.kdvOrani}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
