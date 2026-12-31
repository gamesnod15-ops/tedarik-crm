import { requireUser } from "@/lib/session";
import { formatDateTime } from "@/lib/format";
import { sonYedekBilgisi } from "@/lib/yedek";
import { YedekAlButton } from "./yedek-al-button";

export const dynamic = "force-dynamic";

function boyutYaz(bayt: number) {
  if (bayt < 1024) return `${bayt} B`;
  if (bayt < 1024 * 1024) return `${(bayt / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} KB`;
  return `${(bayt / 1024 / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`;
}

export default async function YedekPage() {
  await requireUser("admin:access");
  const bilgi = await sonYedekBilgisi();
  const toplamSatir = bilgi?.tablolar.reduce((t, x) => t + x.satir, 0) ?? 0;

  return (
    <div className="space-y-6">
      <section className="card space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Veritabanı yedeği</h2>
          <p className="mt-1 text-sm text-slate-500">
            Tüm kayıtlar (cariler, siparişler, ödemeler, masraflar, personel, kullanıcılar…) her gün 08:00, 13:00 ve 19:00&apos;da
            otomatik olarak yedeklenir. Her yedek bir öncekinin üzerine yazılır; burada her zaman en son yedek bulunur.
          </p>
        </div>

        {bilgi ? (
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">Son yedek</dt>
              <dd className="font-medium">{formatDateTime(new Date(bilgi.tarih))}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Dosya boyutu</dt>
              <dd className="font-medium">{boyutYaz(bilgi.boyut)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">İçerik</dt>
              <dd className="font-medium">{bilgi.tablolar.length} tablo, {toplamSatir.toLocaleString("tr-TR")} kayıt</dd>
            </div>
          </dl>
        ) : (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Henüz yedek alınmamış. &quot;Şimdi yedek al&quot; ile ilk yedeği oluşturabilirsiniz.</p>
        )}

        <div className="flex flex-wrap gap-2">
          {bilgi && (
            <a href="/api/yedek" className="btn-primary" download>
              Yedeği bilgisayara indir
            </a>
          )}
          <YedekAlButton />
        </div>
      </section>

      <section className="card space-y-2 p-5 text-sm text-slate-600">
        <h3 className="font-semibold text-slate-900">Yedek dosyası hakkında</h3>
        <p>
          İndirilen dosya (.sql.gz) veritabanının tam kopyasıdır ve tüm iş bilgilerinizi içerir; güvenli bir yerde saklayın,
          başkalarıyla paylaşmayın. Dosya sunucuda web&apos;den erişilemeyen bir klasörde durur ve yalnızca yöneticiler indirebilir.
        </p>
        <p>
          Geri yüklemek gerekirse: cPanel &gt; phpMyAdmin &gt; veritabanını seçin &gt; İçe Aktar &gt; bu dosyayı seçin. Geri yükleme
          mevcut verilerin yerine yedektekileri koyar.
        </p>
      </section>
    </div>
  );
}
