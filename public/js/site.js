(function () {
  'use strict';
  document.documentElement.classList.add('js');

  // Header shadow when scrolled
  var header = document.querySelector('.site-header');
  function onScroll() {
    if (header) header.classList.toggle('scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Fade-in cards as they enter the viewport
  var revealObserver =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                revealObserver.unobserve(entry.target);
              }
            });
          },
          { rootMargin: '0px 0px -40px 0px' },
        )
      : null;

  function observeReveals(root) {
    var items = (root || document).querySelectorAll('.reveal:not(.is-visible)');
    items.forEach(function (el, i) {
      if (!revealObserver) return el.classList.add('is-visible');
      el.style.transitionDelay = Math.min(i % 4, 3) * 60 + 'ms';
      revealObserver.observe(el);
    });
  }
  observeReveals();

  // Infinite scroll
  document.querySelectorAll('[data-infinite]').forEach(function (grid) {
    var box = grid.nextElementSibling;
    if (!box || !box.hasAttribute('data-load-more')) return;
    var button = box.querySelector('button');
    var page = parseInt(grid.dataset.nextPage, 10) || 2;
    var hasMore = grid.dataset.hasMore === 'true';
    var loading = false;

    function load() {
      if (loading || !hasMore) return;
      loading = true;
      box.classList.add('loading');
      var qs = grid.dataset.query ? grid.dataset.query + '&' : '';
      fetch('/api/products?' + qs + 'page=' + page, { headers: { Accept: 'application/json' } })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (data) {
          var tmp = document.createElement('div');
          tmp.innerHTML = data.html;
          var added = Array.prototype.slice.call(tmp.children);
          added.forEach(function (el) {
            grid.appendChild(el);
          });
          observeReveals(grid);
          hasMore = data.hasMore;
          page = data.nextPage;
          if (!hasMore) {
            box.hidden = true;
            if (observer) observer.disconnect();
          }
        })
        .catch(function () {
          // Leave the button visible so the visitor can retry
        })
        .then(function () {
          loading = false;
          box.classList.remove('loading');
        });
    }

    button.addEventListener('click', load);
    var observer =
      'IntersectionObserver' in window
        ? new IntersectionObserver(
            function (entries) {
              if (entries[0].isIntersecting) load();
            },
            { rootMargin: '600px 0px' },
          )
        : null;
    if (observer && hasMore) observer.observe(box);
  });

  // Horizontal rails
  document.querySelectorAll('[data-rail]').forEach(function (rail) {
    var head = rail.previousElementSibling;
    if (!head) return;
    var prev = head.querySelector('[data-rail-prev]');
    var next = head.querySelector('[data-rail-next]');
    function step(dir) {
      rail.scrollBy({ left: dir * rail.clientWidth * 0.8, behavior: 'smooth' });
    }
    if (prev) prev.addEventListener('click', function () { step(-1); });
    if (next) next.addEventListener('click', function () { step(1); });
  });

  // แถวการ์ดคลิป Facebook: ปุ่มลูกศรซ้าย/ขวา ซ่อนเมื่อเลื่อนสุดทาง
  document.querySelectorAll('[data-fb-rail]').forEach(function (wrap) {
    var track = wrap.querySelector('[data-fb-track]');
    var prev = wrap.querySelector('[data-fb-prev]');
    var next = wrap.querySelector('[data-fb-next]');
    if (!track || !prev || !next) return;
    function update() {
      var max = track.scrollWidth - track.clientWidth - 2;
      prev.hidden = track.scrollLeft <= 2;
      next.hidden = track.scrollLeft >= max;
    }
    function step(dir) {
      var card = track.firstElementChild;
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      var unit = card ? card.getBoundingClientRect().width + gap : 200;
      var per = Math.max(1, Math.floor((track.clientWidth + gap) / unit));
      var target = Math.round(track.scrollLeft / unit + dir * per) * unit;
      track.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
    }
    prev.addEventListener('click', function () { step(-1); });
    next.addEventListener('click', function () { step(1); });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });

  // ตัวกรองอำเภอของเบอร์ช่าง
  document.querySelectorAll('[data-mech-filter]').forEach(function (bar) {
    var section = bar.closest('section');
    var track = section && section.querySelector('[data-fb-track]');
    bar.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-area]');
      if (!btn || !track) return;
      bar.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b === btn); });
      var area = btn.getAttribute('data-area');
      track.querySelectorAll('[data-area]').forEach(function (card) {
        card.hidden = Boolean(area) && card.getAttribute('data-area') !== area;
      });
      track.scrollLeft = 0;
      track.dispatchEvent(new Event('scroll'));
    });
  });

  // หาช่างใกล้ตำแหน่งลูกค้า: ตำแหน่งใช้ในเบราว์เซอร์เท่านั้น ไม่ส่งขึ้นเซิร์ฟเวอร์
  document.querySelectorAll('[data-mech-locate]').forEach(function (box) {
    var section = box.closest('section');
    var btn = box.querySelector('[data-locate-btn]');
    var msg = box.querySelector('[data-locate-msg]');
    var gmaps = box.querySelector('[data-gmaps-link]');
    var mapBox = section.querySelector('[data-map-box]');
    var frame = section.querySelector('[data-map-frame]');
    var track = section.querySelector('[data-fb-track]');
    var q = 'อู่ซ่อมรถยนต์';
    function km(a, b, c, d) {
      var r = Math.PI / 180;
      var x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2);
      return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y));
    }
    btn.addEventListener('click', function () {
      if (!navigator.geolocation) {
        msg.textContent = 'เบราว์เซอร์นี้หาตำแหน่งไม่ได้ กด "ค้นใน Google Maps" แทนได้เลย';
        return;
      }
      btn.disabled = true;
      msg.textContent = 'กำลังหาตำแหน่งของคุณ...';
      navigator.geolocation.getCurrentPosition(function (pos) {
        var lat = pos.coords.latitude, lng = pos.coords.longitude;
        btn.disabled = false;
        frame.src = 'https://www.google.com/maps?q=' + encodeURIComponent(q) + '&ll=' + lat + ',' + lng + '&z=13&output=embed';
        var title = section.querySelector('[data-map-title]');
        if (title) title.textContent = 'อู่ซ่อมรถใกล้ตำแหน่งคุณ จาก Google Maps';
        gmaps.href = 'https://www.google.com/maps/search/' + encodeURIComponent(q) + '/@' + lat + ',' + lng + ',14z';
        gmaps.lastChild.textContent = 'เปิดในแอป Google Maps';
        // เรียงการ์ดช่างในรายชื่อของร้านตามระยะทาง
        if (track) {
          var bar = section.querySelector('[data-mech-filter]');
          if (bar) bar.querySelector('button[data-area=""]').click();
          var cards = Array.prototype.slice.call(track.querySelectorAll('.mech-card'));
          cards.forEach(function (c) {
            var la = parseFloat(c.getAttribute('data-lat')), ln = parseFloat(c.getAttribute('data-lng'));
            var d = isNaN(la) ? Infinity : km(lat, lng, la, ln);
            c._d = d;
            var badge = c.querySelector('[data-dist]');
            if (badge && d !== Infinity) { badge.textContent = (d < 10 ? d.toFixed(1) : Math.round(d)) + ' กม.'; badge.hidden = false; }
          });
          cards.sort(function (a, b) { return a._d - b._d; }).forEach(function (c) { track.appendChild(c); });
          track.scrollLeft = 0;
          track.dispatchEvent(new Event('scroll'));
          var nearest = cards[0] && cards[0]._d;
          msg.textContent = nearest > 30
            ? 'อู่ในรายชื่อของร้านอยู่ไกลจากคุณ ดูอู่ใกล้คุณบนแผนที่ด้านบนได้เลย'
            : 'เรียงอู่ในรายชื่อจากใกล้ไปไกลแล้ว และดูอู่อื่นๆ ใกล้คุณบนแผนที่ได้';
        }
        mapBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, function () {
        btn.disabled = false;
        msg.textContent = 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง กด "ค้นใน Google Maps" เพื่อหาอู่ใกล้คุณแทนได้';
      }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
    });
  });

  // Product gallery
  document.querySelectorAll('[data-gallery]').forEach(function (gallery) {
    var track = gallery.querySelector('[data-gallery-track]');
    if (!track) return;
    var slides = track.children;
    var thumbs = gallery.querySelectorAll('[data-gallery-thumb]');
    var indexLabel = gallery.querySelector('[data-gallery-index]');
    var current = 0;

    function goTo(i) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
    }

    function update() {
      var i = Math.round(track.scrollLeft / track.clientWidth);
      if (i === current) return;
      current = i;
      if (indexLabel) indexLabel.textContent = i + 1;
      thumbs.forEach(function (t, n) {
        t.classList.toggle('active', n === i);
        if (n === i) t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      });
    }

    track.addEventListener('scroll', function () {
      window.requestAnimationFrame(update);
    }, { passive: true });
    thumbs.forEach(function (t) {
      t.addEventListener('click', function () { goTo(parseInt(t.dataset.galleryThumb, 10)); });
    });
    var prev = gallery.querySelector('[data-gallery-prev]');
    var next = gallery.querySelector('[data-gallery-next]');
    if (prev) prev.addEventListener('click', function () { goTo(current - 1); });
    if (next) next.addEventListener('click', function () { goTo(current + 1); });
    gallery.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') goTo(current - 1);
      if (e.key === 'ArrowRight') goTo(current + 1);
    });
  });

  // Mobile buy bar appears after scrolling past the main buttons
  var buybar = document.querySelector('.mobile-buybar');
  var actions = document.querySelector('.detail-actions');
  if (buybar && actions && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var e = entries[0];
      buybar.classList.toggle('show', !e.isIntersecting && e.boundingClientRect.top < 0);
    }).observe(actions);
  }

  // Copy an enquiry message for LINE
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.dataset.copy + '\n' + window.location.href;
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(text).then(function () {
        var label = btn.lastChild;
        var original = label.textContent;
        btn.classList.add('copied');
        label.textContent = 'คัดลอกแล้ว นำไปวางในแชทได้เลย';
        setTimeout(function () {
          btn.classList.remove('copied');
          label.textContent = original;
        }, 2500);
      });
    });
  });

  // Copy product page URL
  document.querySelectorAll('[data-copy-url]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var url = btn.dataset.copyUrl || window.location.href;
      function onCopied() {
        var span = btn.querySelector('span');
        var originalText = span ? span.textContent : btn.textContent;
        btn.classList.add('copied');
        if (span) span.textContent = 'คัดลอกลิงก์แล้ว!';
        setTimeout(function () {
          btn.classList.remove('copied');
          if (span) span.textContent = originalText;
        }, 2500);
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(onCopied).catch(function () {
          fallbackCopy(url);
          onCopied();
        });
      } else {
        fallbackCopy(url);
        onCopied();
      }
    });
  });

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (err) {}
    document.body.removeChild(ta);
  }

  // Open share window popups for Facebook & LINE on desktop
  document.querySelectorAll('.btn-share-fb, .btn-share-line').forEach(function (link) {
    link.addEventListener('click', function (e) {
      if (window.innerWidth > 640) {
        e.preventDefault();
        var w = 620;
        var h = 560;
        var left = Math.max(0, (window.screen.width - w) / 2);
        var top = Math.max(0, (window.screen.height - h) / 2);
        window.open(link.href, 'share-window', 'width=' + w + ',height=' + h + ',top=' + top + ',left=' + left + ',toolbar=0,menubar=0,location=0,status=0,scrollbars=1,resizable=1');
      }
    });
  });

  // Submit sort form on change
  document.querySelectorAll('form[data-auto-submit] select').forEach(function (select) {
    select.addEventListener('change', function () { select.form.submit(); });
  });
})();
