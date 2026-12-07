// Uygulama dosyaları indirilemezse (bağlantı kesik, eksik dosya) boş ekran yerine anlaşılır hata göster.
// Modül değil, düz betik: modüller yüklenemese bile çalışır. Veriye dokunmaz.
(function () {
  var shown = false;
  function fail(why) {
    if (shown || window.__ing90Started) return;
    shown = true;
    var app = document.getElementById("app"); if (!app) return;
    app.innerHTML = '<div class="wrap band"><div class="state-box error" role="alert"><div><h1 class="state-t">Uygulama yüklenemedi</h1><p></p><div class="btns"><button class="btn fill" type="button">Tekrar dene</button></div></div></div></div>';
    app.querySelector("p").textContent = why + " İlerlemen bu tarayıcıda duruyor; bu hata onu silmez. İnternet bağlantını kontrol edip tekrar dene.";
    app.querySelector("button").onclick = function () { location.reload(); };
  }
  // Bir betik ya da modül indirilemezse (capture: script hataları kabarcıklanmaz)
  window.addEventListener("error", function (e) {
    var t = e.target;
    if (t && t.tagName === "SCRIPT") fail("Uygulama dosyalarından biri indirilemedi.");
  }, true);
  // Hiç başlamadıysa 20 sn sonra yine haber ver
  setTimeout(function () { fail("Uygulama beklenen sürede başlamadı."); }, 20000);
})();
