/* ============================================================
   BUILD ID — بيتكتب بـstamp.sh قبل كل نشر.
   الرقم ده هو اللي بيظهر في شريط الديمو وفي شاشة الترخيص،
   فالسكرين شوت والتقرير بيشاوروا على نفس البناء.
   ------------------------------------------------------------
   الشارة بتتحط في أول حاوية موجودة من القايمة. القايمة فيها
   عناصر موجودة في السنتر والدواجن، فمش محتاجة تعديل لو اتضافت
   شاشة تانية. الشارة absolute جوّه الحاوية، فمابتحرّكش ولا سطر
   ومابتغيّرش مقاس أي حاجة — نص صغير في الركن.
   ============================================================ */
window.BUILD = '20261226163216';
(function () {
  var HOSTS = ['#sideNote', '#demoBar', 'header.top', '.top', 'nav.tabbar'];
  function host() {
    for (var i = 0; i < HOSTS.length; i++) {
      var e = document.querySelector(HOSTS[i]);
      if (e) return e;
    }
    return null;
  }
  function put() {
    try {
      var h = host();
      if (!h) return;
      /* شارة واحدة بس: أي شارة قديمة في حاوية تانية بتتشال الأول */
      var old = document.querySelectorAll('.build-id');
      for (var i = 0; i < old.length; i++) {
        if (old[i].parentElement !== h) old[i].parentNode.removeChild(old[i]);
      }
      if (h.querySelector('.build-id')) return;
      if (getComputedStyle(h).position === 'static') h.style.position = 'relative';
      var s = document.createElement('span');
      s.className = 'build-id';
      s.style.cssText = 'position:absolute;bottom:2px;inset-inline-end:6px;' +
        'font-size:.64rem;line-height:1;opacity:.5;direction:ltr;pointer-events:none';
      s.textContent = 'build ' + window.BUILD;
      h.appendChild(s);
    } catch (e) { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', put);
  else put();
  setTimeout(put, 900);
  /* السبلاش بيعيد رسم الرأس، فبنعيد المحاولة بعد أول رسم */
  setTimeout(put, 2500);
  /* الدواجن بتعيد رسم الهيدر مع كل تنقّل، فالشارة بتتمسح:
     بنراقب ونرجّعها. شرط «مفيش .build-id» بيمنع التكرار واللف. */
  var t = null;
  function schedule() {
    if (t) return;
    t = setTimeout(function () { t = null; put(); }, 120);
  }
  if (window.MutationObserver && document.body) {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }
})();
