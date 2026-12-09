// 株式会社Wozzy — UI のモーション
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var root = document.documentElement;

  // ---- スクロールで出現（兄弟ごとに少しずつ遅らせる） ----
  var items = document.querySelectorAll('[data-reveal], .rule');
  items.forEach(function (el) {
    if (el.hasAttribute('data-reveal') && !el.style.getPropertyValue('--i')) {
      var sibs = Array.prototype.filter.call(el.parentElement.children, function (c) { return c.hasAttribute('data-reveal'); });
      el.style.setProperty('--i', String(Math.min(sibs.indexOf(el), 8)));
    }
  });
  function done(el) {
    el.classList.add('is-in');
    if (el.hasAttribute('data-reveal')) {
      var ms = 1000 + (parseFloat(el.style.getPropertyValue('--i')) || 0) * 90;
      setTimeout(function () { el.classList.add('is-done'); }, reduce ? 0 : ms);
    }
  }
  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach(done);
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { done(e.target); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  }

  // ---- ヘッダー（縮小・隠す）と進捗バー ----
  var header = document.querySelector('.site-header');
  var lastY = window.scrollY, ticking = false;
  function onScroll() {
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    root.style.setProperty('--progress', max > 0 ? (y / max).toFixed(4) : 0);
    if (header) {
      header.classList.toggle('is-scrolled', y > 16);
      var hide = !reduce && y > 240 && y > lastY && !header.contains(document.activeElement);
      header.classList.toggle('is-hidden', hide);
    }
    lastY = y; ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  // ---- いま見ているセクションのナビに下線 ----
  var links = document.querySelectorAll('.nav-link');
  if ('IntersectionObserver' in window && links.length) {
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var a = map[e.target.id];
        if (a && e.isIntersecting) {
          links.forEach(function (l) { l.classList.remove('is-active'); });
          a.classList.add('is-active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { var s = document.getElementById(id); if (s) spy.observe(s); });
  }

  if (reduce) return;

  // ---- ボタン：クリックの波紋 ----
  document.querySelectorAll('.btn').forEach(function (b) {
    b.addEventListener('pointerdown', function (e) {
      var r = b.getBoundingClientRect(), size = Math.max(r.width, r.height);
      var s = document.createElement('span');
      s.className = 'ripple';
      s.style.width = s.style.height = size + 'px';
      s.style.left = (e.clientX - r.left - size / 2) + 'px';
      s.style.top = (e.clientY - r.top - size / 2) + 'px';
      b.appendChild(s);
      setTimeout(function () { s.remove(); }, 700);
    });
  });

  if (!finePointer) return;

  // ---- ボタン：カーソルに少し吸い寄せられる ----
  document.querySelectorAll('.magnetic').forEach(function (b) {
    b.addEventListener('pointermove', function (e) {
      var r = b.getBoundingClientRect();
      b.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.25).toFixed(1) + 'px');
      b.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.35).toFixed(1) + 'px');
    });
    b.addEventListener('pointerleave', function () {
      b.style.setProperty('--mx', '0px'); b.style.setProperty('--my', '0px');
    });
  });

  // ---- カード：カーソルに合わせて傾き、光が追いかける ----
  document.querySelectorAll('.tilt').forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--ry', ((x - 0.5) * 8).toFixed(2) + 'deg');
      c.style.setProperty('--rx', ((0.5 - y) * 8).toFixed(2) + 'deg');
      c.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
      c.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    });
    c.addEventListener('pointerleave', function () {
      c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg');
    });
  });
})();
