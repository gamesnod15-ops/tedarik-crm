import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { once } from "node:events";
import { Prisma } from "@prisma/client";
import { db } from "./db";

/**
 * Veritabanı yedeği: bütün tablolar (yapı + veri) tek bir .sql.gz dosyasına yazılır.
 * Her yedek aynı dosyanın üzerine yazılır; önce geçici dosyaya yazılıp sonra yerine konduğu için
 * indirme sırasında yarım dosya görülmez. Dosya phpMyAdmin > İçe Aktar ile doğrudan geri yüklenebilir.
 *
 * Konum: YEDEK_DIR ortam değişkeni; yoksa canlıda ~/tusbacrm/yedek (uygulama klasörünün dışında, web'den erişilemez,
 * yeni sürüm yayınlanınca silinmez), geliştirmede proje içindeki .yedek klasörü (git'e girmez).
 */
export const YEDEK_DOSYA_ADI = "tusbacrm-yedek.sql.gz";
const BILGI_DOSYA_ADI = "tusbacrm-yedek.json";
const PARTI = 500; // Tek INSERT cümlesindeki en fazla satır.

export type YedekBilgisi = {
  tarih: string; // ISO
  sureMs: number;
  boyut: number; // bayt (sıkıştırılmış)
  tablolar: { ad: string; satir: number }[];
};

export function yedekKlasoru() {
  if (process.env.YEDEK_DIR) return process.env.YEDEK_DIR;
  const home = process.env.HOME || process.env.HOMEDIR || "";
  if (process.env.NODE_ENV === "production" && home) return path.join(home, "tusbacrm", "yedek");
  return path.join(process.cwd(), ".yedek");
}

export function yedekDosyasi() {
  return path.join(yedekKlasoru(), YEDEK_DOSYA_ADI);
}

export async function sonYedekBilgisi(): Promise<YedekBilgisi | null> {
  try {
    const bilgi = JSON.parse(await fs.promises.readFile(path.join(yedekKlasoru(), BILGI_DOSYA_ADI), "utf8")) as YedekBilgisi;
    await fs.promises.access(yedekDosyasi());
    return bilgi;
  } catch {
    return null;
  }
}

function tirnakla(s: string) {
  return (
    "'" +
    s.replace(/[\\'\0\n\r\x1a]/g, (c) => ({ "\\": "\\\\", "'": "\\'", "\0": "\\0", "\n": "\\n", "\r": "\\r", "\x1a": "\\Z" })[c]!) +
    "'"
  );
}

/** Ham sorgudan gelen değeri SQL değişmezine çevirir. */
function sqlDeger(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (typeof v === "string") return tirnakla(v);
  // Prisma tarihleri UTC olarak saklar ve okur; aynı biçimde geri yazılır.
  if (v instanceof Date) return tirnakla(v.toISOString().replace("T", " ").replace("Z", ""));
  if (v instanceof Uint8Array) return v.length ? `X'${Buffer.from(v).toString("hex")}'` : "''";
  if (Prisma.Decimal.isDecimal(v)) return v.toString();
  return tirnakla(JSON.stringify(v));
}

const kimlik = (ad: string) => "`" + ad.replace(/`/g, "``") + "`";

let suruyor: Promise<YedekBilgisi> | null = null;

/** Yedek alır. Aynı anda ikinci bir istek gelirse süren yedeğin sonucunu bekler. */
export function yedekAl(): Promise<YedekBilgisi> {
  suruyor ??= yedekYaz().finally(() => {
    suruyor = null;
  });
  return suruyor;
}

async function yedekYaz(): Promise<YedekBilgisi> {
  const basla = Date.now();
  const klasor = yedekKlasoru();
  await fs.promises.mkdir(klasor, { recursive: true, mode: 0o700 });
  const hedef = yedekDosyasi();
  const gecici = `${hedef}.${process.pid}.tmp`;

  const gz = zlib.createGzip({ level: 9 });
  const dosya = fs.createWriteStream(gecici, { mode: 0o600 });
  const bitti = new Promise<void>((resolve, reject) => {
    dosya.on("finish", resolve);
    dosya.on("error", reject);
    gz.on("error", reject);
  });
  gz.pipe(dosya);
  const yaz = async (metin: string) => {
    if (!gz.write(metin)) await once(gz, "drain");
  };

  const tablolar: YedekBilgisi["tablolar"] = [];
  try {
    const liste = await db.$queryRawUnsafe<{ ad: string }[]>(
      "SELECT TABLE_NAME AS ad FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
    );

    await yaz(
      `-- Tuşba CRM veritabanı yedeği\n-- Tarih: ${new Date().toISOString()}\n` +
        `-- Geri yüklemek için: phpMyAdmin > veritabanını seçin > İçe Aktar > bu dosya (.sql.gz olarak yüklenebilir).\n` +
        `-- DİKKAT: Geri yükleme, veritabanındaki aynı adlı tabloları silip bu yedektekilerle değiştirir.\n\n` +
        "SET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS = 0;\nSET UNIQUE_CHECKS = 0;\n\n",
    );

    for (const { ad } of liste) {
      const [ddl] = await db.$queryRawUnsafe<Record<string, string>[]>(`SHOW CREATE TABLE ${kimlik(ad)}`);
      await yaz(`-- Tablo: ${ad}\nDROP TABLE IF EXISTS ${kimlik(ad)};\n${ddl["Create Table"]};\n\n`);

      const satirlar = await db.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM ${kimlik(ad)}`);
      tablolar.push({ ad, satir: satirlar.length });
      if (satirlar.length === 0) continue;

      const kolonlar = Object.keys(satirlar[0]);
      const baslik = `INSERT INTO ${kimlik(ad)} (${kolonlar.map(kimlik).join(", ")}) VALUES\n`;
      for (let i = 0; i < satirlar.length; i += PARTI) {
        const parca = satirlar.slice(i, i + PARTI).map((s) => `(${kolonlar.map((k) => sqlDeger(s[k])).join(", ")})`);
        await yaz(baslik + parca.join(",\n") + ";\n");
      }
      await yaz("\n");
    }

    await yaz("SET UNIQUE_CHECKS = 1;\nSET FOREIGN_KEY_CHECKS = 1;\n-- Yedek sonu\n");
    gz.end();
    await bitti;

    const boyut = (await fs.promises.stat(gecici)).size;
    await fs.promises.rename(gecici, hedef);
    const bilgi: YedekBilgisi = { tarih: new Date().toISOString(), sureMs: Date.now() - basla, boyut, tablolar };
    await fs.promises.writeFile(path.join(klasor, BILGI_DOSYA_ADI), JSON.stringify(bilgi, null, 2), { mode: 0o600 });
    console.log(`[yedek] alındı: ${tablolar.reduce((t, x) => t + x.satir, 0)} satır, ${boyut} bayt, ${bilgi.sureMs} ms`);
    return bilgi;
  } catch (err) {
    gz.destroy();
    dosya.destroy();
    await fs.promises.rm(gecici, { force: true });
    console.error("[yedek] alınamadı", err);
    throw err;
  }
}
