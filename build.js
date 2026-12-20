/* ============================================================
   BUILD ID — بيتكتب بـstamp.sh قبل كل نشر.
   الرقم ده هو اللي بيظهر في شريط الديمو وفي شاشة الترخيص،
   فالسكرين شوت والتقرير بيشاوروا على نفس البناء.
   ============================================================ */
window.BUILD = '20261220095200';
(function () {
  function put() {
    try {
      var d = document.getElementById('demoBar');
      if (d && !d.querySelector('.build-id')) {
        var s = document.createElement('span');
        s.className = 'build-id';
        s.style.cssText = 'font-size:.72rem;opacity:.75;direction:ltr;margin-inline-start:8px';
        s.textContent = 'build 20261220095200';
        d.appendChild(s);
      }
      var n = document.getElementById('sideNote');
      if (n && !n.querySelector('.build-id')) {
        var b = document.createElement('span');
        b.className = 'build-id';
        b.style.cssText = 'display:block;font-size:.68rem;opacity:.6;direction:ltr';
        b.textContent = 'build 20261220095200';
        n.appendChild(b);
      }
    } catch (e) { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', put);
  else put();
  setTimeout(put, 900);
})();
