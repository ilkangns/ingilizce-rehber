// Öğretmen modüllerinin ortak metin yardımcısı
export const clean = s => String(s || "").toLowerCase().replace(/[’`]/g, "'").replace(/[.,!?;:"“”()]/g, " ").replace(/\s+/g, " ").trim();
