/* «Патефонка» — Phase 1 interactions (vanilla, no dependencies) */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var body = document.body;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------- Header */
  var header = $('.header');
  var burger = $('.burger');
  var nav = $('.nav');

  function closeMenu() {
    if (!nav) return;
    nav.classList.remove('is-open');
    body.classList.remove('menu-open');
    if (burger) {
      burger.setAttribute('aria-expanded', 'false');
      burger.setAttribute('aria-label', 'Открыть меню');
    }
  }

  if (burger && nav) {
    burger.addEventListener('click', function () {
      var open = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', open);
      body.classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      if (open) {
        var first = $('.nav__link', nav);
        if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 300);
      }
    });
    $$('.nav__link', nav).forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 960) closeMenu();
    });
  }

  if (header) {
    var onScrollHeader = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 12);
    };
    onScrollHeader();
    window.addEventListener('scroll', onScrollHeader, { passive: true });
  }

  /* ----------------------------------------------------------- Hero breeze */
  // The canopy layers sway in CSS. Pause them when the hero is off-screen or the
  // tab is hidden so the effect costs nothing while a visitor reads the journal.
  var hero = $('.hero');
  if (hero) {
    var heroOffscreen = false;
    var syncHeroMotion = function () {
      hero.classList.toggle('is-paused', heroOffscreen || document.hidden);
    };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        heroOffscreen = !entries[0].isIntersecting;
        syncHeroMotion();
      }, { threshold: 0 }).observe(hero);
    }
    document.addEventListener('visibilitychange', syncHeroMotion);
  }

  /* --------------------------------------------------------------- Filters */
  $$('[data-filters]').forEach(function (group) {
    var grid = $('[data-grid]');
    if (!grid) return;
    var buttons = $$('[data-filter]', group);
    var counter = $('[data-count]', document);
    var empty = $('[data-empty]', document);
    var reset = $('[data-reset]', document);

    function apply(value) {
      var shown = 0;
      $$('[data-category]', grid).forEach(function (card) {
        var match = value === 'all' || card.getAttribute('data-category') === value;
        card.classList.toggle('is-hidden', !match);
        if (match) shown++;
      });
      if (counter) counter.textContent = String(shown);
      if (empty) empty.hidden = shown !== 0;
      buttons.forEach(function (btn) {
        var active = btn.getAttribute('data-filter') === value;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      if (history.replaceState) {
        var url = new URL(window.location.href);
        if (value === 'all') url.searchParams.delete('filter');
        else url.searchParams.set('filter', value);
        history.replaceState({}, '', url.toString());
      }
    }

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        apply(btn.getAttribute('data-filter') || 'all');
      });
    });
    if (reset) reset.addEventListener('click', function () { apply('all'); });

    var initial = new URLSearchParams(window.location.search).get('filter');
    if (initial) {
      var has = buttons.some(function (b) { return b.getAttribute('data-filter') === initial; });
      apply(has ? initial : 'all');
    }
  });

  /* ---------------------------------------------------------------- To top */
  var toTop = $('.to-top');
  if (toTop) {
    var onScrollTop = function () {
      toTop.classList.toggle('is-visible', window.scrollY > 700);
    };
    onScrollTop();
    window.addEventListener('scroll', onScrollTop, { passive: true });
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  /* --------------------------------------------------------------- Reveal  */
  var revealEls = $$('.event-card, .resident-card, .post-card, .section-head, .timeline__row, .rent-card, .route-card, .about__media, .about__text, .camping__body, .map-block__figure, .cta-band__in');
  if (!reduceMotion && 'IntersectionObserver' in window && revealEls.length) {
    revealEls.forEach(function (el, i) {
      el.classList.add('reveal');
      el.style.transitionDelay = (Math.min(i % 4, 3) * 55) + 'ms';
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  /* -------------------------------------------------------------- Progress */
  var progress = $('[data-progress]');
  if (progress) {
    var article = $('.article') || $('.event-page');
    var onProgress = function () {
      var rect = article.getBoundingClientRect();
      var total = article.offsetHeight - window.innerHeight * 0.6;
      var passed = Math.min(Math.max(-rect.top, 0), total);
      progress.style.transform = 'scaleX(' + (total > 0 ? passed / total : 0) + ')';
    };
    onProgress();
    window.addEventListener('scroll', onProgress, { passive: true });
    window.addEventListener('resize', onProgress);
  }

  /* ----------------------------------------------------------------- Share */
  $$('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = window.location.href.split('#')[0];
      var done = function () {
        var label = btn.getAttribute('data-copy');
        var old = btn.textContent;
        btn.textContent = 'Ссылка скопирована';
        setTimeout(function () { btn.textContent = old || label; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, done);
      } else {
        var ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        done();
      }
    });
  });

  /* ---------------------------------------------------------- Newsletter   */
  $$('[data-form="newsletter"]').forEach(function (form) {
    var status = $('[data-status]', form);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = form.querySelector('input[type="email"]');
      if (!email || !email.checkValidity()) {
        if (status) {
          status.textContent = 'Проверьте адрес электронной почты.';
          status.className = 'form__status is-error';
        }
        return;
      }
      if (status) {
        status.textContent = 'Готово! В прототипе подписка не сохраняется — в продакшене здесь будет двойное подтверждение.';
        status.className = 'form__status is-ok';
      }
      form.reset();
    });
  });

  /* --------------------------------------------------------------- Lead form */
  $$('[data-form="lead"]').forEach(function (form) {
    var status = $('[data-form-status]', form) || $('[data-status]', form);
    var submit = $('button[type="submit"]', form);
    var action = form.getAttribute('action') || '';

    function setStatus(text, kind) {
      if (!status) return;
      status.textContent = text;
      status.className = 'form__status ' + (kind ? 'is-' + kind : '');
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var data = new FormData(form);
      var name = String(data.get('name') || '').trim();
      var phone = String(data.get('phone') || '').trim();
      var consent = data.get('consent');

      if (name.length < 2) { setStatus('Пожалуйста, укажите имя.', 'error'); return; }
      if (phone.replace(/\D/g, '').length < 10) { setStatus('Проверьте номер телефона.', 'error'); return; }
      if (!consent) { setStatus('Нужно согласие на обработку персональных данных.', 'error'); return; }

      if (!action || action.indexOf('REPLACE_ME') !== -1) {
        setStatus('Это демо-форма на GitHub Pages. Чтобы заявки приходили на почту, подключите Formspree: замените REPLACE_ME на ID формы в атрибуте action.', 'ok');
        return;
      }

      form.classList.add('is-sending');
      if (submit) submit.disabled = true;
      setStatus('Отправляем…');

      fetch(action, {
        method: 'POST',
        body: data,
        headers: { Accept: 'application/json' }
      }).then(function (res) {
        if (!res.ok) throw new Error('bad response');
        form.reset();
        setStatus('Спасибо! Заявка отправлена — мы свяжемся с вами в рабочие часы.', 'ok');
      }).catch(function () {
        setStatus('Не удалось отправить. Позвоните нам: +7 (495) 363-06-72.', 'error');
      }).finally(function () {
        form.classList.remove('is-sending');
        if (submit) submit.disabled = false;
      });
    });
  });

  /* ------------------------------------------------------------- Map viewer */
  var mapOpenBtn = $('[data-map-open]');
  var mapDialogEl = $('#mapViewer');

  if (mapOpenBtn && mapDialogEl && typeof mapDialogEl.showModal === 'function') {
    var mapStage = $('[data-map-stage]', mapDialogEl);
    var mapViewport = $('[data-map-viewport]', mapDialogEl);
    var mapImg = $('img', mapStage);
    var mapScaleOut = $('[data-map-scale]', mapDialogEl);
    var mapZoomIn = $('[data-map-zoom="in"]', mapDialogEl);
    var mapZoomOut = $('[data-map-zoom="out"]', mapDialogEl);
    var mapReset = $('[data-map-zoom="reset"]', mapDialogEl);
    var mapClose = $('[data-map-close]', mapDialogEl);
    var mapRatio = 1440 / 937;
    var mapMin = 1;
    var mapMax = 5;
    var mapState = { scale: 1, x: 0, y: 0, fitW: 0, fitH: 0 };
    var mapPointers = new Map();
    var mapDrag = null;
    var mapPinch = null;
    var mapMultiTouch = false;

    function mapViewportSize() {
      return { w: mapViewport.clientWidth, h: mapViewport.clientHeight };
    }

    function mapApply() {
      if (!mapState.fitW) return;
      var v = mapViewportSize();
      var maxX = Math.max(0, (mapState.fitW * mapState.scale - v.w) / 2 + 28);
      var maxY = Math.max(0, (mapState.fitH * mapState.scale - v.h) / 2 + 28);
      mapState.x = Math.max(-maxX, Math.min(maxX, mapState.x));
      mapState.y = Math.max(-maxY, Math.min(maxY, mapState.y));
      mapStage.style.transform = 'translate(-50%, -50%) translate(' + mapState.x.toFixed(2) + 'px, ' + mapState.y.toFixed(2) + 'px) scale(' + mapState.scale.toFixed(4) + ')';
      if (mapScaleOut) mapScaleOut.textContent = Math.round(mapState.scale * 100) + '%';
      mapViewport.classList.toggle('is-zoomed', mapState.scale > 1.01);
      if (mapZoomOut) mapZoomOut.disabled = mapState.scale <= mapMin + 0.001;
      if (mapZoomIn) mapZoomIn.disabled = mapState.scale >= mapMax - 0.001;
    }

    function mapFit() {
      var v = mapViewportSize();
      if (!v.w || !v.h) return;
      var pad = v.w < 700 ? 10 : 28;
      var availW = Math.max(120, v.w - pad * 2);
      var availH = Math.max(120, v.h - pad * 2);
      var w = Math.min(availW, availH * mapRatio);
      mapState.fitW = w;
      mapState.fitH = w / mapRatio;
      mapStage.style.width = mapState.fitW.toFixed(2) + 'px';
      mapStage.style.height = mapState.fitH.toFixed(2) + 'px';
      mapStage.style.setProperty('--map-fit-w', mapState.fitW.toFixed(2) + 'px');
      mapState.scale = 1;
      mapState.x = 0;
      mapState.y = 0;
      mapApply();
    }

    function mapZoomAt(next, clientX, clientY) {
      next = Math.max(mapMin, Math.min(mapMax, next));
      if (next < 1.04) next = 1;
      if (Math.abs(next - mapState.scale) < 0.002) return;
      var rect = mapViewport.getBoundingClientRect();
      var px = clientX == null ? rect.width / 2 : clientX - rect.left - rect.width / 2;
      var py = clientY == null ? rect.height / 2 : clientY - rect.top - rect.height / 2;
      var k = next / mapState.scale;
      mapState.x = px - (px - mapState.x) * k;
      mapState.y = py - (py - mapState.y) * k;
      mapState.scale = next;
      mapApply();
    }

    function mapResetView() {
      mapState.scale = 1;
      mapState.x = 0;
      mapState.y = 0;
      mapViewport.classList.remove('is-dragging');
      mapApply();
    }

    function mapOpen() {
      if (mapDialogEl.open) return;
      if (mapImg) mapImg.loading = 'eager';
      mapDialogEl.showModal();
      body.classList.add('map-open');
      // The dialog needs one layout pass before its viewport has dimensions.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          mapFit();
          mapViewport.focus({ preventScroll: true });
        });
      });
    }

    function mapCloseView() {
      if (mapDialogEl.open) mapDialogEl.close();
    }

    mapOpenBtn.addEventListener('click', mapOpen);
    if (mapClose) mapClose.addEventListener('click', mapCloseView);

    mapDialogEl.addEventListener('close', function () {
      body.classList.remove('map-open');
      mapPointers.clear();
      mapDrag = null;
      mapPinch = null;
      mapMultiTouch = false;
      mapViewport.classList.remove('is-dragging');
      mapResetView();
    });

    // Clicking the dim area outside the panel closes the viewer.
    mapDialogEl.addEventListener('click', function (e) {
      if (e.target === mapDialogEl) mapCloseView();
    });

    if (mapReset) mapReset.addEventListener('click', mapResetView);
    if (mapZoomIn) mapZoomIn.addEventListener('click', function () { mapZoomAt(mapState.scale * 1.4); });
    if (mapZoomOut) mapZoomOut.addEventListener('click', function () { mapZoomAt(mapState.scale / 1.4); });

    mapViewport.addEventListener('wheel', function (e) {
      e.preventDefault();
      var delta = e.deltaY * (e.deltaMode === 1 ? 18 : 1);
      var factor = Math.exp(-delta * 0.0015);
      factor = Math.max(0.8, Math.min(1.25, factor));
      mapZoomAt(mapState.scale * factor, e.clientX, e.clientY);
    }, { passive: false });

    function mapPointerDistance() {
      var pts = Array.from(mapPointers.values());
      if (pts.length < 2) return 0;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }

    function mapPointerCenter() {
      var pts = Array.from(mapPointers.values());
      return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    }

    mapViewport.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      mapPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { mapViewport.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      if (mapPointers.size === 1) {
        mapDrag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, ox: mapState.x, oy: mapState.y, moved: false };
      } else if (mapPointers.size === 2) {
        mapMultiTouch = true;
        mapDrag = null;
        mapPinch = { dist: Math.max(1, mapPointerDistance()), scale: mapState.scale };
      }
    });

    mapViewport.addEventListener('pointermove', function (e) {
      if (!mapPointers.has(e.pointerId)) return;
      mapPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (mapPointers.size === 2 && mapPinch) {
        var c = mapPointerCenter();
        var next = mapPinch.scale * (Math.max(1, mapPointerDistance()) / mapPinch.dist);
        mapZoomAt(next, c.x, c.y);
        return;
      }
      if (!mapDrag || mapDrag.id !== e.pointerId) return;
      var dx = e.clientX - mapDrag.startX;
      var dy = e.clientY - mapDrag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 6) mapDrag.moved = true;
      if (mapState.scale > 1.01 && mapDrag.moved) {
        mapState.x = mapDrag.ox + dx;
        mapState.y = mapDrag.oy + dy;
        mapViewport.classList.add('is-dragging');
        mapApply();
      }
    });

    function mapPointerEnd(e) {
      if (!mapPointers.has(e.pointerId)) return;
      var wasDrag = mapDrag && mapDrag.id === e.pointerId && mapDrag.moved;
      mapPointers.delete(e.pointerId);
      try { mapViewport.releasePointerCapture(e.pointerId); } catch (err) { /* pointer already released */ }
      if (mapPointers.size < 2) mapPinch = null;
      if (mapPointers.size === 0) {
        mapDrag = null;
        mapViewport.classList.remove('is-dragging');
        if (mapMultiTouch) {
          mapMultiTouch = false;
          return;
        }
        if (e.type === 'pointerup' && !wasDrag) {
          // A tap / click toggles between the whole plan and a readable close-up.
          if (mapState.scale < 1.5) mapZoomAt(Math.min(mapMax, 2.2), e.clientX, e.clientY);
          else mapResetView();
        }
      }
    }

    mapViewport.addEventListener('pointerup', mapPointerEnd);
    mapViewport.addEventListener('pointercancel', function (e) {
      mapPointers.delete(e.pointerId);
      if (mapPointers.size < 2) mapPinch = null;
      if (mapPointers.size === 0) {
        mapDrag = null;
        mapMultiTouch = false;
        mapViewport.classList.remove('is-dragging');
      }
    });

    mapViewport.addEventListener('keydown', function (e) {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        mapZoomAt(mapState.scale * 1.25);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        mapZoomAt(mapState.scale / 1.25);
      } else if (e.key === '0') {
        e.preventDefault();
        mapResetView();
      } else if (mapState.scale > 1.01 && e.key.indexOf('Arrow') === 0) {
        e.preventDefault();
        var step = 60;
        if (e.key === 'ArrowLeft') mapState.x += step;
        if (e.key === 'ArrowRight') mapState.x -= step;
        if (e.key === 'ArrowUp') mapState.y += step;
        if (e.key === 'ArrowDown') mapState.y -= step;
        mapApply();
      }
    });

    window.addEventListener('resize', function () {
      if (mapDialogEl.open) mapFit();
    });
  }

  /* ------------------------------------------------------------------ Year */
  $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
})();
