# Yapay zekâ öğretmen kurulumu

Bu kurulum bir kez yapılır (yaklaşık 15 dakika). Sonunda Öğretmen sekmesi, söylediklerini gerçekten anlayıp cevap veren bir yapay zekâ ile çalışır. Kurulum yapılmazsa kural tabanlı öğretmen çalışmaya devam eder.

## Neden ayrı bir parça gerekiyor?

Yapay zekâ servisi (Anthropic Claude) bir **API anahtarı** ile çalışır. Bu anahtar bir şifre gibidir ve kullanımı ücretlidir. Site GitHub Pages'te herkese açık olduğu için anahtar sitenin koduna **konamaz**: herkes görebilir ve senin hesabından harcama yapabilir.

Bu yüzden arada küçük bir aracı var: **Cloudflare Worker** (`worker/ogretmen-proxy.js`).

```
Tarayıcı (konuşma metni) ──► Cloudflare Worker (anahtar burada, gizli) ──► Anthropic Claude
```

- Anahtar yalnızca Cloudflare'de, gizli değişken olarak durur. GitHub'a ve siteye hiç girmez.
- Worker yalnızca `https://ilkangns.github.io` adresinden gelen istekleri kabul eder.
- Öğretmen talimatı Worker'ın içindedir; dışarıdan değiştirilemez. Bu yüzden Worker genel amaçlı bir yapay zekâ olarak kullanılamaz.
- Mesaj sayısı, mesaj uzunluğu ve istek sıklığı sınırlıdır (bir IP için 10 dakikada 40 istek).
- Ses gönderilmez. Yalnızca tarayıcının yazıya çevirdiği metin gider.

## 1. Anthropic API anahtarı (ücretli)

1. https://console.anthropic.com adresine git, hesap aç ya da giriş yap.
2. **Billing** bölümünden kredi yükle. Kullanım ücretlidir.
3. **Önemli:** **Limits** bölümünden aylık harcama sınırı koy (örneğin 5 $). Böylece bir sorun olsa bile fatura bu sınırı aşmaz.
4. **API Keys** > **Create Key**. Adına `ingilizce-ogretmen` yaz. Anahtar yalnızca bir kez gösterilir; kopyala.
   - Bu anahtarı hiçbir yere yapıştırma: sohbete, GitHub'a, sitenin ayar kutusuna da. Yalnızca 3. adımda Cloudflare'e yapıştırılacak.

## 2. Cloudflare Worker oluştur (ücretsiz)

1. https://dash.cloudflare.com adresinde ücretsiz hesap aç ya da giriş yap.
2. Sol menüden **Workers & Pages** > **Create** > **Create Worker**.
3. Adına `ogretmen` yaz ve **Deploy**'a bas. Bu, örnek bir kodla oluşturur.
4. **Edit code**'a bas. Soldaki `worker.js` içeriğinin tamamını sil.
5. Şu dosyanın tamamını kopyalayıp yapıştır:
   https://raw.githubusercontent.com/ilkangns/ingilizce-rehber/main/worker/ogretmen-proxy.js
6. Sağ üstten **Deploy**'a bas.

## 3. Anahtarı gizli değişken olarak ekle

1. Worker sayfasında **Settings** > **Variables and Secrets** > **Add**.
2. **Type:** `Secret`, **Variable name:** `ANTHROPIC_API_KEY`, **Value:** 1. adımda kopyaladığın anahtar.
3. **Deploy** (ya da **Save**).

İsteğe bağlı değişkenler (düz metin):
- `MODEL`: varsayılan `claude-haiku-5-5`, hızlı ve ucuz. Daha iyi ama daha pahalı bir model için `claude-sonnet-5-5`.
- `RATE_PER_10MIN`: bir IP için 10 dakikadaki istek sınırı; varsayılan 40.
- `ALLOWED_ORIGINS`: site adresi değişirse, virgülle ayrılmış adresler.

## 4. Kontrol et

Worker adresini tarayıcıda aç ve sonuna `/health` ekle:

```
https://ogretmen.KULLANICIADIN.workers.dev/health
```

`{"ok":true,"ai":true,"model":"claude-haiku-5-5"}` görmelisin.
- `"ai":false` görürsen 3. adımdaki anahtar eklenmemiş demektir.

## 5. Siteye bağla

İki yoldan biri:

- **Bütün cihazlar için (önerilen):** Worker adresini (anahtarı değil!) Claude'a söyle. Adres `js/teacher/ai-config.js` dosyasına yazılır ve her cihazda otomatik çalışır.
- **Yalnızca bu cihaz için:** Sitede **Öğretmen** > **Yapay zekâ öğretmen** > **Bağlantı ayarı** bölümüne adresi yapıştır, **Kaydet ve test et**'e bas. "Bağlı" yazmalı.

## Maliyet hakkında

`claude-haiku-5-5` modelinin fiyatı milyon token başına girişte 0,10 $, çıkışta 0,50 $'dır (Aralık 2026). Bir konuşma turu yaklaşık 2.000 giriş ve 150 çıkış token'ı kullanır. Bu da tur başına yaklaşık 0,0003 $, 20 dakikalık ve 40 turluk bir pratik için yaklaşık 1–2 sent eder. Bunlar tahmindir; güncel fiyat için https://platform.claude.com/docs/en/models/overview sayfasına bak. Harcama sınırı (1. adım) her durumda en güvenli korumadır.

## Bilinen sınırlar ve güvenlik notları

- **Adres kontrolü atlatılabilir:** Worker yalnızca bu siteden gelen tarayıcı isteklerini kabul eder. Ama bir program bu kontrolü taklit edebilir. Worker adresini bilen biri, sınırlar içinde öğretmen tarzı cevaplar alabilir. Korumalar: öğretmen talimatı değiştirilemez, istek sıklığı sınırlıdır, Anthropic harcama sınırı vardır. Daha sıkı koruma için Cloudflare'de **Security** > **WAF** > **Rate limiting rules** ile ek sınır konabilir.
- **Hız sınırı tam değil:** Hız sınırı her Worker örneğinin kendi belleğinde tutulur; Cloudflare birden fazla örnek çalıştırırsa sınır biraz gevşek olabilir.
- **Telaffuz yorumu yok:** Yapay zekâ sesi duymaz, yalnızca yazıya çevrilmiş metni görür. Bu yüzden telaffuz yorumu yapmaz.
- **Konuşmalar sunucuda tutulmaz:** Konuşma metni Anthropic'e gider; Anthropic'in veri politikası geçerlidir. Worker konuşmaları kaydetmez.
