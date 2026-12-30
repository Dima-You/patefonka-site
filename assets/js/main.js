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

  /* ------------------------------------------------------------------ Year */
  $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
})();
