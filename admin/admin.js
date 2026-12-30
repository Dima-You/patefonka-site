/* «Патефонка» — Phase 1 admin UI mock. No real auth, no persistence, no network writes. */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const MOSCOW = 'Europe/Moscow';
  const fDay = new Intl.DateTimeFormat('ru-RU', { timeZone: MOSCOW, day: 'numeric', month: 'short' });
  const fTime = new Intl.DateTimeFormat('ru-RU', { timeZone: MOSCOW, hour: '2-digit', minute: '2-digit' });
  const fLong = new Intl.DateTimeFormat('ru-RU', { timeZone: MOSCOW, day: 'numeric', month: 'long', year: 'numeric' });
  const fWeekday = new Intl.DateTimeFormat('ru-RU', { timeZone: MOSCOW, weekday: 'long' });
  const fMonth = new Intl.DateTimeFormat('ru-RU', { timeZone: MOSCOW, month: 'short' });

  const IMAGE_KEYS = ['hero-factory', 'sign', 'courtyard', 'campground', 'cabins', 'foodtruck', 'jewelry', 'festival', 'lawn', 'aerial-town', 'map', 'gallery', 'hall', 'crowd', 'stage'];
  const EVENT_STATUS = { published: 'Опубликовано', draft: 'Черновик', hidden: 'Скрыто' };
  const ARTICLE_TYPES = { news: 'Новость', announcement: 'Объявление', story: 'Статья' };

  const USERS = [
    { id: 'u1', name: 'Роман Королёв', email: 'admin@patefonka.rf', role: 'admin', roleName: 'Администратор', last: 'сегодня, 14:20', twofa: true, active: true },
    { id: 'u2', name: 'Анна Смирнова', email: 'anna@patefonka.rf', role: 'editor', roleName: 'Редактор', last: 'сегодня, 12:05', twofa: true, active: true },
    { id: 'u3', name: 'Дмитрий Ли', email: 'dmitry@patefonka.rf', role: 'editor', roleName: 'Редактор', last: 'вчера, 18:40', twofa: false, active: true },
    { id: 'u4', name: 'Ольга Петрова', email: 'olga@patefonka.rf', role: 'editor', roleName: 'Редактор', last: '9 декабря, 11:12', twofa: true, active: true },
    { id: 'u5', name: 'Сергей Волков', email: 'sergey@patefonka.rf', role: 'editor', roleName: 'Редактор', last: '5 декабря, 16:30', twofa: false, active: true }
  ];

  const INITIAL_ACTIVITY = [
    { text: '<b>Анна Смирнова</b> опубликовала событие «Новогодний маркет»', time: '12 минут назад', tone: 'sage' },
    { text: '<b>Роман Королёв</b> изменил настройки: телефон и режим работы', time: '1 час назад', tone: 'brass' },
    { text: '<b>Дмитрий Ли</b> добавил объявление «Набор резидентов на 2027 год»', time: 'вчера, 18:30', tone: 'brick' },
    { text: '<b>Ольга Петрова</b> загрузила 4 изображения в медиатеку', time: 'вчера, 15:10', tone: 'brass' },
    { text: '<b>Сергей Волков</b> вошёл в панель управления', time: '2 дня назад', tone: 'sage' },
    { text: 'Система: резервная копия базы данных создана', time: '3 дня назад', tone: 'sage' }
  ];

  const state = {
    user: null,
    role: 'admin',
    view: 'dashboard',
    content: null,
    events: [],
    articles: [],
    residents: [],
    users: USERS.slice(),
    images: {},
    activity: INITIAL_ACTIVITY.slice(),
    settingsTab: 'contacts',
    articleTab: 'all',
    eventQuery: '',
    eventFilter: 'all',
    searchTimer: null,
    seo: {
      title: 'Патефонка — арт-квартал в Коломне',
      description: 'Исторический креативный кластер: события, резиденты, кемпинг и мастерские в центре Коломны.',
      og: 'hero-factory',
      indexing: false,
      yandex: ''
    },
    integrations: {
      formspree: 'https://formspree.io/f/REPLACE_ME',
      metrika: '',
      webhook: '',
      backup: 'ежедневно, 03:00 МСК'
    },
    modal: { kind: null, id: null, isNew: false },
    toastTimer: null,
    loaded: false
  };

  /* ------------------------------------------------------------------ Utils */

  function slugify(str) {
    const map = {
      а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
      к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
      х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
    };
    return String(str).toLowerCase().split('').map((ch) => map[ch] !== undefined ? map[ch] : ch).join('')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
  }

  function fmtDate(iso) {
    const d = new Date(iso);
    return fDay.format(d).replace('.', '') + ', ' + fTime.format(d);
  }

  function fmtDay(iso) {
    const d = new Date(iso);
    return { day: fDay.format(d).replace('.', '').split(' ')[0], month: fMonth.format(d).replace('.', '').toUpperCase() };
  }

  function toLocalInput(iso) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: MOSCOW, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(new Date(iso)).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
  }

  function fromLocalInput(value) {
    if (!value) return new Date().toISOString();
    return value.length === 16 ? value + ':00+03:00' : value;
  }

  function todayLong() {
    return fLong.format(new Date()) + ', ' + fWeekday.format(new Date());
  }

  function hasSmall(key) { return Boolean(state.images[key] && state.images[key].sm); }
  function imgPath(key, small = false) {
    if (!key) return '../assets/img/courtyard.jpg';
    return `../assets/img/${key}${small && hasSmall(key) ? '-sm' : ''}.jpg`;
  }
  function imageSize(key) {
    const m = state.images[key];
    return m ? `${m.w}×${m.h}` : '—';
  }
  function statusChip(status) {
    const cls = status === 'published' ? 'published' : status === 'draft' ? 'draft' : status === 'hidden' ? 'hidden' : 'archived';
    const label = EVENT_STATUS[status] || status;
    return `<span class="status status--${cls}">${esc(label)}</span>`;
  }
  function typeChip(article) {
    const label = article.typeName || ARTICLE_TYPES[article.type] || 'Статья';
    return `<span class="role-badge">${esc(label)}</span>`;
  }
  function icon(name, cls = 'icon') {
    return `<svg class="${cls}"><use href="#i-${name}"/></svg>`;
  }

  function toast(message) {
    $('#toastText').textContent = message;
    const el = $('#toast');
    el.classList.add('is-visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3600);
  }

  function addActivity(text) {
    state.activity.unshift({ text, time: 'только что', tone: 'brick' });
  }

  function sortedEvents() {
    return state.events.slice().sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  }

  function mediaUsage(key) {
    const all = [
      ...state.events.map((e) => e.image),
      ...state.articles.map((a) => a.cover),
      ...state.residents.map((r) => r.image)
    ].filter(Boolean);
    return all.filter((k) => k === key).length;
  }

  /* ------------------------------------------------------------------- Boot */

  async function boot() {
    bindLogin();
    bindShell();
    try {
      const res = await fetch('../content.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      state.content = data;
      state.events = (data.events || []).map((e) => ({ ...e }));
      state.articles = (data.articles || []).map((a) => ({ ...a }));
      state.residents = (data.residents || []).map((r) => ({ ...r }));
      state.events.push({
        id: 'ev-draft-demo', slug: 'vechera-nastolnyh-igr', title: 'Вечера настольных игр',
        category: 'workshops', categoryName: 'Мастер-классы',
        startsAt: '2027-01-24T18:00:00+03:00', endsAt: '2027-01-24T21:00:00+03:00',
        venue: 'Лекторий', price: 'Вход свободный', image: 'courtyard',
        imageAlt: 'Двор кластера с деревянными столами',
        excerpt: 'Черновик: собираем игротеку и ведущих. Нужно согласовать дату и партнёров.',
        body: ['Черновик события. В продакшене такие записи видны только команде до публикации.'],
        details: [], featured: false, status: 'draft'
      });
      try {
        const imgs = await fetch('../assets/img/images.json', { cache: 'no-store' });
        if (imgs.ok) state.images = await imgs.json();
      } catch (err) { /* optional */ }
      state.loaded = true;
    } catch (err) {
      state.loaded = false;
      console.warn('Не удалось загрузить content.json:', err);
      const note = document.createElement('div');
      note.className = 'login__demo';
      note.style.marginTop = '14px';
      note.innerHTML = '<b>Нет данных.</b> Запустите сайт через локальный сервер (см. README), чтобы панель подгрузила <code>content.json</code>.';
      $('.login__card').appendChild(note);
    }

    const demo = new URLSearchParams(window.location.search).get('demo');
    if (state.loaded && (demo === 'admin' || demo === 'editor')) loginAs(demo);
  }

  /* -------------------------------------------------------------- Auth mock */

  function bindLogin() {
    $('#loginForm').addEventListener('submit', (event) => {
      event.preventDefault();
      loginAs(state.role || 'admin');
    });
    $$('[data-demo-login]').forEach((btn) => {
      btn.addEventListener('click', () => loginAs(btn.dataset.demoLogin));
    });
  }

  function loginAs(role) {
    if (!state.loaded) {
      toast('Сначала запустите локальный сервер — панель не смогла загрузить content.json');
      return;
    }
    state.role = role === 'editor' ? 'editor' : 'admin';
    state.user = state.role === 'admin' ? state.users[0] : state.users[1];
    state.view = 'dashboard';
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#roleSwitch').value = state.role;
    renderAll();
    toast(state.role === 'admin' ? 'Вы вошли как администратор — демо-режим' : 'Вы вошли как редактор — демо-режим');
    window.scrollTo(0, 0);
  }

  function logout() {
    $('#app').hidden = true;
    $('#login').hidden = false;
    state.user = null;
    state.view = 'dashboard';
    document.body.classList.remove('sidebar-open');
    document.body.style.overflow = '';
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------------ Shell */

  function bindShell() {
    $('#burger').addEventListener('click', () => document.body.classList.toggle('sidebar-open'));
    const backdrop = $('#sidebarBackdrop');
    if (backdrop) backdrop.addEventListener('click', () => document.body.classList.remove('sidebar-open'));
    $('#roleSwitch').addEventListener('change', (event) => {
      const role = event.target.value;
      state.role = role;
      state.user = role === 'admin' ? state.users[0] : state.users[1];
      if (role === 'editor' && (state.view === 'users' || state.view === 'settings')) state.view = 'dashboard';
      renderAll();
      toast(role === 'admin' ? 'Роль: администратор — полный доступ' : 'Роль: редактор — только контент');
    });
    $('#content').addEventListener('click', onContentClick);
    $('#content').addEventListener('change', onContentChange);
    $('#content').addEventListener('input', (event) => {
      if (event.target.id !== 'eventSearch') return;
      state.eventQuery = event.target.value;
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => {
        renderView();
        const input = $('#eventSearch');
        if (input) {
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        }
      }, 140);
    });

    $('#modal').addEventListener('click', (event) => {
      if (event.target.closest('[data-modal-close]')) closeModal();
      const pick = event.target.closest('[data-pick-image]');
      if (pick) {
        const input = $('#f-image');
        if (input) input.value = pick.dataset.pickImage;
        $$('[data-pick-image]', $('#modalBody')).forEach((b) => b.classList.toggle('is-selected', b === pick));
      }
      if (event.target.closest('[data-save]')) saveModal();
    });
    $('#modal').addEventListener('input', (event) => {
      const t = event.target;
      if (state.modal.isNew && t.name === 'title') {
        const slug = $('#f-slug');
        if (slug && !slug.dataset.touched) slug.value = slugify(t.value);
      }
      if (t.name === 'slug') t.dataset.touched = '1';
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeModal();
        document.body.classList.remove('sidebar-open');
      }
    });
  }

  function renderAll() {
    if (!state.user) return;
    renderNav();
    renderSidebarUser();
    $('#topAvatar').textContent = initials(state.user.name);
    $('#topAvatar').title = state.user.name + ' · ' + state.user.roleName;
    $('#roleSwitch').value = state.role;
    renderView();
  }

  function initials(name) {
    return name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  }

  function navItems() {
    const items = [
      { view: 'dashboard', label: 'Обзор', icon: 'grid' },
      { section: 'Контент' },
      { view: 'events', label: 'Афиша', icon: 'calendar', count: state.events.length },
      { view: 'residents', label: 'Резиденты', icon: 'home', count: state.residents.length },
      { view: 'articles', label: 'Журнал', icon: 'file', count: state.articles.length },
      { view: 'pages', label: 'Страницы', icon: 'layers' },
      { view: 'media', label: 'Медиатека', icon: 'image', count: IMAGE_KEYS.length }
    ];
    if (state.role === 'admin') {
      items.push({ section: 'Система' });
      items.push({ view: 'settings', label: 'Настройки', icon: 'settings' });
      items.push({ view: 'users', label: 'Пользователи', icon: 'users', count: state.users.length });
    }
    return items;
  }

  function renderNav() {
    const nav = $('#nav');
    nav.innerHTML = navItems().map((item) => {
      if (item.section) return `<div class="sidebar__label">${esc(item.section)}</div>`;
      return `<button class="nav-item ${state.view === item.view ? 'is-active' : ''}" type="button" data-nav="${item.view}">
        ${icon(item.icon)}<span>${esc(item.label)}</span>
        ${item.count ? `<span class="nav-item__count">${item.count}</span>` : ''}
      </button>`;
    }).join('');
    $$('[data-nav]', nav).forEach((btn) => btn.addEventListener('click', () => {
      state.view = btn.dataset.nav;
      document.body.classList.remove('sidebar-open');
      renderAll();
      window.scrollTo(0, 0);
    }));
  }

  function renderSidebarUser() {
    $('#sidebarUser').innerHTML = `
      <div class="avatar">${esc(initials(state.user.name))}</div>
      <div style="min-width:0"><b>${esc(state.user.name)}</b><span>${esc(state.user.roleName)}</span></div>
      <button class="sidebar__logout" type="button" data-logout title="Выйти">${icon('logout')}</button>`;
    $('[data-logout]').addEventListener('click', logout);
  }

  function renderView() {
    const views = {
      dashboard: viewDashboard, events: viewEvents, residents: viewResidents, articles: viewArticles,
      pages: viewPages, media: viewMedia, settings: viewSettings, users: viewUsers
    };
    if ((state.view === 'users' || state.view === 'settings') && state.role !== 'admin') state.view = 'dashboard';
    const fn = views[state.view] || viewDashboard;
    $('#content').innerHTML = fn();
    $('#crumb').textContent = {
      dashboard: 'Обзор', events: 'Афиша', residents: 'Резиденты', articles: 'Журнал',
      pages: 'Страницы', media: 'Медиатека', settings: 'Настройки', users: 'Пользователи'
    }[state.view] || 'Обзор';
  }

  function viewHead(title, sub, actions = '') {
    return `<div class="view-head">
      <div><h1 class="view-title">${title}</h1><p class="view-sub">${sub}</p></div>
      <div class="view-actions">${actions}</div>
    </div>`;
  }

  /* -------------------------------------------------------------- Dashboard */

  function viewDashboard() {
    const published = state.events.filter((e) => e.status === 'published').length;
    const drafts = state.events.filter((e) => e.status === 'draft').length;
    const upcoming = sortedEvents().filter((e) => new Date(e.startsAt) >= new Date() && e.status === 'published').slice(0, 5);
    return `${viewHead(
      `Добрый день, ${esc(state.user.name.split(' ')[0])}`,
      `${esc(todayLong())}. Вот что происходит на сайте и в панели.`,
      `<button class="btn-admin" type="button" data-action="new-event">${icon('plus')} Событие</button>
       <button class="btn-admin btn-admin--primary" type="button" data-action="new-article">${icon('plus')} Материал</button>`
    )}
    ${state.role === 'editor' ? `<div class="note-box" style="margin-bottom:16px"><b>Роль «Редактор».</b> Доступны контент и медиа. Управление пользователями и настройками — только у администратора.</div>` : ''}
    <div class="metrics">
      ${metric('События', state.events.length, `${published} опубликовано · ${drafts} черновик`, 'calendar')}
      ${metric('Материалы', state.articles.length, `${state.articles.filter((a) => a.type === 'announcement').length} объявления · ${state.articles.length - state.articles.filter((a) => a.type === 'announcement').length} статьи и новости`, 'file')}
      ${metric('Резиденты', state.residents.length, '8 категорий · все опубликованы', 'home')}
      ${metric('Пользователи', state.users.length + ' / 5', 'лимит тарифа · 2FA у 3 из 5', 'users')}
    </div>
    <div class="dash-grid">
      <div>
        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Ближайшие события</h2><button class="panel__link" type="button" data-action="go-events">Вся афиша ${icon('arrow', 'icon icon--sm')}</button></div>
          <div class="panel__body panel__body--flush">
            ${upcoming.length ? `<div class="table-wrap"><table class="table">
              <thead><tr><th>Событие</th><th>Дата</th><th>Цена</th><th>Статус</th><th></th></tr></thead>
              <tbody>${upcoming.map((ev) => `<tr>
                <td><div class="table__title"><img class="table__thumb" src="${imgPath(ev.image, true)}" alt="" loading="lazy"><div><b>${esc(ev.title)}</b><span>${esc(ev.categoryName)} · ${esc(ev.venue)}</span></div></div></td>
                <td class="table__date">${esc(fmtDate(ev.startsAt))}</td>
                <td class="table__muted">${esc(ev.price)}</td>
                <td>${statusChip(ev.status)}</td>
                <td><div class="table__actions"><button class="btn-admin btn-admin--icon btn-admin--sm" type="button" data-action="edit-event" data-id="${esc(ev.id)}" title="Редактировать">${icon('edit')}</button></div></td>
              </tr>`).join('')}</tbody>
            </table></div>` : `<div class="empty-state"><b>Пока нет опубликованных событий</b>Добавьте первое событие в афишу.</div>`}
          </div>
          <div class="panel__foot">Показываем 5 ближайших. Всего в афише: ${state.events.length}, в черновиках: ${drafts}.</div>
        </section>

        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Что требует внимания</h2></div>
          <div class="panel__body">
            <div class="security-list">
              <div class="security-item">${icon('alert')}<div><b>${drafts} ${drafts === 1 ? 'черновик' : drafts < 5 ? 'черновика' : 'черновиков'} в афише</b><span>«Вечера настольных игр» и другие черновики — проверьте описание и обложку, затем опубликуйте или удалите.</span></div></div>
              <div class="security-item">${icon('image')}<div><b>У 3 изображений низкое разрешение</b><span>Галерея и зал лектория — 445×240. Для продакшена замените на оригиналы от 1600 px.</span></div></div>
              <div class="security-item">${icon('shield')}<div><b>2 пользователя без 2FA</b><span>В продакшене включите TOTP для всех, у кого есть доступ к публикации.</span></div></div>
            </div>
          </div>
        </section>
      </div>

      <div>
        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Быстрые действия</h2></div>
          <div class="panel__body"><div class="quick-grid">
            <button class="quick" type="button" data-action="new-event">${icon('calendar')}<b>Добавить событие</b><span>Афиша, дата, билеты</span></button>
            <button class="quick" type="button" data-action="new-article">${icon('file')}<b>Добавить материал</b><span>Новость или объявление</span></button>
            <button class="quick" type="button" data-action="go-media">${icon('upload')}<b>Загрузить фото</b><span>Медиатека и обложки</span></button>
            <button class="quick" type="button" data-action="go-settings">${icon('settings')}<b>Контакты и тексты</b><span>Телефон, адрес, режим</span></button>
          </div></div>
        </section>

        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Последние действия</h2><span class="panel__link">журнал</span></div>
          <div class="panel__body"><div class="activity">
            ${state.activity.slice(0, 6).map((a) => `<div class="activity__item"><span class="activity__dot activity__dot--${esc(a.tone)}"></span><div class="activity__text">${a.text}</div><span class="activity__time">${esc(a.time)}</span></div>`).join('')}
          </div></div>
        </section>

        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Статус сайта</h2></div>
          <div class="panel__body">
            <div class="note-box"><b>Фаза 1 — GitHub Pages.</b> Статический прототип, без сервера и базы данных. Формы работают через внешний сервис, вход и сохранение — демонстрационные.</div>
            <div class="note-box"><b>Целевая версия.</b> Next.js + Strapi + PostgreSQL, 5 учётных записей, роли, журнал действий и резервные копии. Схема — в документации проекта.</div>
          </div>
        </section>
      </div>
    </div>`;
  }

  function metric(label, value, meta, ico) {
    return `<div class="metric"><div class="metric__top"><span class="metric__label">${esc(label)}</span><span class="metric__icon">${icon(ico)}</span></div>
      <div class="metric__value">${esc(value)}</div><div class="metric__meta">${meta}</div></div>`;
  }

  /* ----------------------------------------------------------------- Events */

  function viewEvents() {
    const rawQuery = state.eventQuery || '';
    const q = rawQuery.trim().toLowerCase();
    const filter = state.eventFilter || 'all';
    const rows = sortedEvents().filter((e) => {
      const hay = (e.title + ' ' + e.categoryName + ' ' + e.venue).toLowerCase();
      return (!q || hay.includes(q)) && (filter === 'all' || e.status === filter);
    });
    return `${viewHead('Афиша', `${state.events.length} событий · ${state.events.filter((e) => e.status === 'published').length} опубликовано · ${state.events.filter((e) => e.status === 'draft').length} черновик`,
      `<button class="btn-admin" type="button" data-action="new-event">${icon('plus')} Добавить событие</button>`)}
    <div class="toolbar">
      <label class="search">${icon('search')}<input class="input" id="eventSearch" type="search" placeholder="Поиск по названию, месту…" value="${esc(rawQuery)}"></label>
      <div class="toolbar__right">
        <select class="select-admin" id="eventFilter" style="width:auto">
          <option value="all"${filter === 'all' ? ' selected' : ''}>Все статусы</option>
          <option value="published"${filter === 'published' ? ' selected' : ''}>Опубликованные</option>
          <option value="draft"${filter === 'draft' ? ' selected' : ''}>Черновики</option>
        </select>
        <button class="btn-admin" type="button" data-action="go-site">${icon('external')} Афиша на сайте</button>
      </div>
    </div>
    <section class="panel"><div class="panel__body panel__body--flush">
      ${rows.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Событие</th><th>Дата и время</th><th>Категория</th><th>Цена</th><th>Статус</th><th style="text-align:right">Действия</th></tr></thead>
        <tbody>${rows.map((ev) => `<tr>
          <td><div class="table__title"><img class="table__thumb" src="${imgPath(ev.image, true)}" alt="" loading="lazy"><div><b>${esc(ev.title)}</b><span>${esc(ev.venue)} · /${esc(ev.slug)}</span></div></div></td>
          <td class="table__date">${esc(fmtDate(ev.startsAt))}</td>
          <td><span class="role-badge">${esc(ev.categoryName)}</span></td>
          <td class="table__muted">${esc(ev.price)}</td>
          <td>${statusChip(ev.status)}</td>
          <td><div class="table__actions">
            <button class="btn-admin btn-admin--icon btn-admin--sm" type="button" data-action="view-event" data-id="${esc(ev.id)}" title="Открыть на сайте">${icon('external')}</button>
            <button class="btn-admin btn-admin--icon btn-admin--sm" type="button" data-action="edit-event" data-id="${esc(ev.id)}" title="Редактировать">${icon('edit')}</button>
            <button class="btn-admin btn-admin--icon btn-admin--sm" type="button" data-action="toggle-event" data-id="${esc(ev.id)}" title="${ev.status === 'published' ? 'Снять с публикации' : 'Опубликовать'}">${icon(ev.status === 'published' ? 'eye' : 'check')}</button>
            <button class="btn-admin btn-admin--icon btn-admin--sm btn-admin--danger" type="button" data-action="del-event" data-id="${esc(ev.id)}" title="Удалить">${icon('trash')}</button>
          </div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : `<div class="empty-state"><b>Ничего не найдено</b>Измените запрос или сбросьте фильтр.</div>`}
    </div></section>
    <p class="hint" style="margin-top:10px">В демо-версии кнопки меняют данные только в памяти вкладки. В продакшене каждое действие пишется в журнал и сохраняется в PostgreSQL.</p>`;
  }

  /* -------------------------------------------------------------- Residents */

  function viewResidents() {
    return `${viewHead('Резиденты', `${state.residents.length} карточек · мастерские, производства, галереи и студии`,
      `<button class="btn-admin" type="button" data-action="new-resident">${icon('plus')} Добавить резидента</button>`)}
    <div class="media-grid" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">
      ${state.residents.slice().sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)).map((r) => `<article class="media-card">
        <img src="${imgPath(r.image, true)}" alt="${esc(r.imageAlt || r.name)}" loading="lazy">
        <div class="media-card__body">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <b style="font-size:11.5px">${esc(r.name)}</b><span class="role-badge">${esc(r.category)}</span>
          </div>
          <span style="margin-top:5px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(r.tagline || r.description)}</span>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:9px">
            <span style="font-size:8.5px">${esc(r.since || '')} · сорт. ${esc(r.sortOrder || '—')}</span>
            <div class="table__actions">
              <button class="btn-admin btn-admin--icon btn-admin--sm" type="button" data-action="edit-resident" data-id="${esc(r.id)}" title="Редактировать">${icon('edit')}</button>
              <button class="btn-admin btn-admin--icon btn-admin--sm btn-admin--danger" type="button" data-action="del-resident" data-id="${esc(r.id)}" title="Удалить">${icon('trash')}</button>
            </div>
          </div>
        </div>
      </article>`).join('')}
    </div>`;
  }

  /* --------------------------------------------------------------- Articles */

  function viewArticles() {
    const tabs = [
      { key: 'all', label: 'Все', count: state.articles.length },
      { key: 'news', label: 'Новости', count: state.articles.filter((a) => a.type === 'news').length },
      { key: 'announcement', label: 'Объявления', count: state.articles.filter((a) => a.type === 'announcement').length },
      { key: 'story', label: 'Статьи', count: state.articles.filter((a) => a.type === 'story').length }
    ];
    const active = state.articleTab || 'all';
    const rows = state.articles.filter((a) => active === 'all' || a.type === active);
    return `${viewHead('Журнал', 'Новости, объявления и статьи. Материал можно сохранить в черновик и опубликовать позже.',
      `<button class="btn-admin btn-admin--primary" type="button" data-action="new-article">${icon('plus')} Добавить материал</button>`)}
    <div class="tabs">${tabs.map((t) => `<button class="tab ${active === t.key ? 'is-active' : ''}" type="button" data-action="article-tab" data-tab="${t.key}">${esc(t.label)} <span style="opacity:.55">${t.count}</span></button>`).join('')}</div>
    <section class="panel"><div class="panel__body panel__body--flush">
      ${rows.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Материал</th><th>Тип</th><th>Дата</th><th>Автор</th><th>Статус</th><th style="text-align:right">Действия</th></tr></thead>
        <tbody>${rows.map((a) => `<tr>
          <td><div class="table__title"><img class="table__thumb" src="${imgPath(a.cover, true)}" alt="" loading="lazy"><div><b>${esc(a.title)}</b><span>/${esc(a.slug)} · ${esc(a.readingTime || '')}</span></div></div></td>
          <td>${typeChip(a)}</td>
          <td class="table__date">${esc(fmtDay(a.publishedAt).day)} ${esc(fmtDay(a.publishedAt).month.toLowerCase())}</td>
          <td class="table__muted">${esc(a.author || 'Редакция')}</td>
          <td>${statusChip(a.status || 'published')}</td>
          <td><div class="table__actions">
            <button class="btn-admin btn-admin--icon btn-admin--sm" type="button" data-action="view-article" data-id="${esc(a.id)}" title="Открыть на сайте">${icon('external')}</button>
            <button class="btn-admin btn-admin--icon btn-admin--sm" type="button" data-action="edit-article" data-id="${esc(a.id)}" title="Редактировать">${icon('edit')}</button>
            <button class="btn-admin btn-admin--icon btn-admin--sm btn-admin--danger" type="button" data-action="del-article" data-id="${esc(a.id)}" title="Удалить">${icon('trash')}</button>
          </div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : `<div class="empty-state"><b>В этой рубрике пока пусто</b>Добавьте первую публикацию.</div>`}
    </div></section>`;
  }

  /* ------------------------------------------------------------------ Pages */

  function viewPages() {
    const pages = [
      { key: 'home', title: 'Главная', path: '/', desc: 'Герой, цифры, афиша, резиденты, кемпинг, журнал', textCount: 24 },
      { key: 'about', title: 'О кластере', path: '/about.html', desc: 'История, таймлайн, цитата, галерея', textCount: 11 },
      { key: 'contacts', title: 'Контакты', path: '/contacts.html', desc: 'Адрес, телефоны, режим работы, форма', textCount: 5 },
      { key: 'privacy', title: 'Политика конфиденциальности', path: '/legal/privacy.html', desc: 'Юридический текст, согласие на обработку', textCount: 0 }
    ];
    return `${viewHead('Страницы', 'Тексты и блоки, которые видит посетитель. В продакшене редактируются через CMS.', '')}
    <div class="page-list">
      ${pages.map((p) => `<div class="page-item">
        <div class="page-item__icon">${icon(p.key === 'privacy' ? 'shield' : 'layers')}</div>
        <div><b>${esc(p.title)}</b><span>${esc(p.desc)} · ${esc(p.path)}${p.textCount ? ` · ${p.textCount} текстовых полей` : ''}</span></div>
        ${p.key === 'privacy'
          ? `<a class="btn-admin" href="../legal/privacy.html" target="_blank" rel="noopener">${icon('external')} Открыть</a>`
          : `<button class="btn-admin" type="button" data-action="open-page" data-page="${p.key}">${icon('edit')} Редактировать тексты</button>`}
      </div>`).join('')}
    </div>
    <div class="note-box" style="margin-top:18px"><b>Как это будет в продакшене.</b> Каждая страница — набор блоков в CMS: заголовок, текст, изображение, кнопка. Редактор меняет контент, разработчик — только шаблон. Для главной доступны глобальные настройки и подборки событий.</div>`;
  }

  /* ------------------------------------------------------------------ Media */

  function viewMedia() {
    const keys = Object.keys(state.images).length ? Object.keys(state.images) : IMAGE_KEYS;
    return `${viewHead('Медиатека', `${keys.length} изображений · JPG, WebP · рекомендуемая ширина обложки 1600 px`,
      `<button class="btn-admin btn-admin--primary" type="button" data-action="fake-upload">${icon('upload')} Загрузить фото</button>`)}
    <div class="upload-zone">
      ${icon('upload')}
      <b>Перетащите файлы сюда</b>
      <p>В демо-версии загрузка отключена. В продакшене файлы сохраняются в S3-совместимое хранилище (или в media library Strapi) с проверкой типа, размера и пережатием в WebP.</p>
    </div>
    <div class="media-grid">
      ${keys.map((key) => `<article class="media-card">
        <img src="${imgPath(key, true)}" alt="${esc(key)}" loading="lazy">
        <div class="media-card__body">
          <b>${esc(key)}.jpg</b>
          <span>${esc(imageSize(key))} · используется: ${mediaUsage(key)}</span>
          <div style="display:flex;gap:4px;margin-top:7px">
            <button class="btn-admin btn-admin--sm" type="button" data-action="copy-path" data-key="${esc(key)}">${icon('copy')} Путь</button>
            <button class="btn-admin btn-admin--sm" type="button" data-action="fake-upload">${icon('edit')} Alt</button>
          </div>
        </div>
      </article>`).join('')}
    </div>
    <div class="note-box" style="margin-top:16px"><b>Важно для Фазы 1.</b> На GitHub Pages нет серверной загрузки: новые фото добавляются коммитом в репозиторий. В Фазе 2 загрузка идёт через админку CMS, а файлы раздаются с CDN.</div>`;
  }

  /* --------------------------------------------------------------- Settings */

  function viewSettings() {
    const tab = state.settingsTab;
    const tabs = [
      { key: 'contacts', label: 'Контакты' },
      { key: 'texts', label: 'Тексты главной' },
      { key: 'seo', label: 'SEO и аналитика' },
      { key: 'integrations', label: 'Интеграции' }
    ];
    return `${viewHead('Настройки', 'Глобальные данные сайта: контакты, режим работы, тексты и интеграции.', '')}
    <div class="settings-grid">
      <aside class="settings-nav">${tabs.map((t) => `<button type="button" class="${tab === t.key ? 'is-active' : ''}" data-action="settings-tab" data-tab="${t.key}">${esc(t.label)}</button>`).join('')}</aside>
      <section class="panel"><div class="panel__body">
        ${tab === 'contacts' ? settingsContacts() : tab === 'texts' ? settingsTexts() : tab === 'seo' ? settingsSeo() : settingsIntegrations()}
      </div></section>
    </div>`;
  }

  function settingsContacts() {
    const s = state.content.site;
    return `<div class="form-section"><div class="form-section__title">Основное</div><p class="form-section__sub">Эти данные выводятся в шапке, подвале и на странице контактов.</p>
      <div class="input-row"><div class="field-admin"><label>Название</label><input class="input" id="set-name" value="${esc(s.name)}"></div>
      <div class="field-admin"><label>Юридическое название</label><input class="input" id="set-legal" value="${esc(s.legalName)}"></div></div>
      <div class="field-admin"><label>Слоган</label><input class="input" id="set-tagline" value="${esc(s.tagline)}"></div>
      <div class="input-row"><div class="field-admin"><label>Телефон 1</label><input class="input" id="set-phone1" value="${esc(s.phone1)}"></div>
      <div class="field-admin"><label>Телефон 2</label><input class="input" id="set-phone2" value="${esc(s.phone2)}"></div></div>
      <div class="field-admin"><label>Адрес</label><input class="input" id="set-address" value="${esc(s.address)}"></div>
      <div class="input-row"><div class="field-admin"><label>Режим работы</label><input class="input" id="set-hours" value="${esc(s.hours)}"></div>
      <div class="field-admin"><label>E-mail</label><input class="input" id="set-email" type="email" value="${esc(s.email)}"></div></div>
      <div class="input-row"><div class="field-admin"><label>ВКонтакте</label><input class="input" id="set-vk" value="${esc(s.vk)}"></div>
      <div class="field-admin"><label>Telegram</label><input class="input" id="set-telegram" value="${esc(s.telegram)}"></div></div>
      <button class="btn-admin btn-admin--primary" type="button" data-action="save-settings">${icon('check')} Сохранить (демо)</button>
    </div>`;
  }

  function settingsTexts() {
    const t = state.content.texts;
    const fields = [
      ['hero.title', 'Заголовок героя'], ['hero.titleAccent', 'Акцентное слово'], ['hero.lead', 'Подзаголовок героя'],
      ['about.title', 'О кластере — заголовок'], ['about.lead', 'О кластере — лид'], ['about.p1', 'О кластере — абзац 1'],
      ['camping.title', 'Кемпинг — заголовок'], ['rent.title', 'Аренда — заголовок']
    ];
    return `<div class="form-section"><div class="form-section__title">Тексты главной</div><p class="form-section__sub">В продакшене — блочный редактор с превью. Здесь — простые поля для демонстрации.</p>
      ${fields.map(([key, label]) => `<div class="field-admin"><label>${esc(label)}</label><textarea class="textarea" id="txt-${esc(key)}" rows="2">${esc(t[key] || '')}</textarea></div>`).join('')}
      <button class="btn-admin btn-admin--primary" type="button" data-action="save-texts">${icon('check')} Сохранить (демо)</button>
    </div>`;
  }

  function settingsSeo() {
    const s = state.seo;
    return `<div class="form-section"><div class="form-section__title">SEO</div><p class="form-section__sub">Заголовки и описания по умолчанию. Для каждой страницы можно задать свои.</p>
      <div class="field-admin"><label>Title</label><input class="input" id="seo-title" value="${esc(s.title)}"></div>
      <div class="field-admin"><label>Description</label><textarea class="textarea" id="seo-description" rows="3">${esc(s.description)}</textarea></div>
      <div class="input-row"><div class="field-admin"><label>OG-изображение</label><select class="select-admin" id="seo-og">${IMAGE_KEYS.map((k) => `<option value="${k}"${s.og === k ? ' selected' : ''}>${k}</option>`).join('')}</select></div>
      <div class="field-admin"><label>Индексация</label><select class="select-admin" id="seo-indexing"><option value="false"${!s.indexing ? ' selected' : ''}>Закрыта (прототип)</option><option value="true"${s.indexing ? ' selected' : ''}>Открыта (продакшен)</option></select></div></div>
      <div class="field-admin"><label>Код подтверждения Яндекс.Вебмастера</label><input class="input" id="seo-yandex" value="${esc(s.yandex)}" placeholder="yandex-verification: …"></div>
      <div class="note-box"><b>Для Фазы 1.</b> Прототип закрыт от индексации: <code>robots.txt</code> + <code>noindex</code>. После запуска продакшена индексация включается, а старый тестовый домен закрывается или редиректится.</div>
      <button class="btn-admin btn-admin--primary" type="button" data-action="save-seo" style="margin-top:14px">${icon('check')} Сохранить (демо)</button>
    </div>`;
  }

  function settingsIntegrations() {
    const s = state.integrations;
    return `<div class="form-section"><div class="form-section__title">Формы и аналитика</div><p class="form-section__sub">Для Фазы 1 форма обратной связи отправляется через внешний сервис: у GitHub Pages нет серверной части.</p>
      <div class="field-admin"><label>Formspree endpoint</label><input class="input" id="int-formspree" value="${esc(s.formspree)}"><span class="hint">Замените на свой endpoint. Альтернативы: Getform, Web3Forms, Google Forms.</span></div>
      <div class="input-row"><div class="field-admin"><label>ID Яндекс.Метрики</label><input class="input" id="int-metrika" value="${esc(s.metrika)}" placeholder="12345678"></div>
      <div class="field-admin"><label>Webhook для ревалидации (Фаза 2)</label><input class="input" id="int-webhook" value="${esc(s.webhook)}" placeholder="https://…/api/revalidate"></div></div>
      <div class="field-admin"><label>Резервные копии</label><input class="input" id="int-backup" value="${esc(s.backup)}"></div>
      <div class="note-box"><b>В продакшене.</b> Публикация в CMS вызывает webhook, Next.js пересобирает нужные страницы (ISR), а заявки сохраняются в таблицу <code>feedback_requests</code> и дублируются в Telegram.</div>
      <button class="btn-admin btn-admin--primary" type="button" data-action="save-integrations" style="margin-top:14px">${icon('check')} Сохранить (демо)</button>
    </div>`;
  }

  /* ------------------------------------------------------------------ Users */

  function viewUsers() {
    return `${viewHead('Пользователи', `${state.users.length} из 5 учётных записей. Роли: администратор и редактор.`,
      `<button class="btn-admin" type="button" disabled title="Лимит тарифа: 5 пользователей">${icon('plus')} Пригласить</button>`)}
    <div class="dash-grid">
      <div>
        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Команда</h2><span class="panel__link">лимит: 5</span></div>
          <div class="panel__body">
            ${state.users.map((u) => `<div class="user-row">
              <div class="avatar" style="background:${u.role === 'admin' ? 'var(--brick)' : 'var(--paper-3)'};color:${u.role === 'admin' ? '#fff' : 'var(--ink)'}">${esc(initials(u.name))}</div>
              <div class="user-row__body"><b>${esc(u.name)}${u.id === state.user.id ? ' <span style="font-weight:400;color:var(--brick)">— вы</span>' : ''}</b><span>${esc(u.email)} · ${esc(u.last)}</span></div>
              <div class="user-row__role">
                ${u.twofa ? `<span class="role-badge" title="2FA включена">2FA</span>` : `<span class="role-badge" style="background:rgba(181,72,47,.08);color:var(--brick)" title="2FA не включена">без 2FA</span>`}
                <select class="select-admin" style="width:auto;font-size:10px;padding:5px 26px 5px 8px" data-user-role="${esc(u.id)}" aria-label="Роль ${esc(u.name)}">
                  <option value="admin"${u.role === 'admin' ? ' selected' : ''}>Администратор</option>
                  <option value="editor"${u.role === 'editor' ? ' selected' : ''}>Редактор</option>
                </select>
              </div>
            </div>`).join('')}
          </div>
          <div class="panel__foot">Приглашение новых пользователей недоступно: достигнут лимит в 5 учётных записей.</div>
        </section>

        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Журнал действий</h2><span class="panel__link">90 дней</span></div>
          <div class="panel__body panel__body--flush"><div class="table-wrap"><table class="table">
            <thead><tr><th>Событие</th><th>Когда</th></tr></thead>
            <tbody>${state.activity.map((a) => `<tr><td><div class="activity__text">${a.text}</div></td><td class="table__date">${esc(a.time)}</td></tr>`).join('')}</tbody>
          </table></div></div>
        </section>
      </div>
      <div>
        <section class="panel">
          <div class="panel__head"><h2 class="panel__title">Безопасность</h2>${icon('shield')}</div>
          <div class="panel__body"><div class="security-list">
            <div class="security-item">${icon('lock')}<div><b>Пароли: bcrypt / argon2id</b><span>Strapi — bcrypt, кастомная админка — argon2id. В открытом виде не хранятся.</span></div></div>
            <div class="security-item">${icon('shield')}<div><b>CSRF и SameSite</b><span>Токен на изменяющие запросы, cookie SameSite=Lax, HttpOnly, Secure.</span></div></div>
            <div class="security-item">${icon('clock')}<div><b>Сессии 12 часов</b><span>Простой 30 минут, отзыв по устройствам, повторный вход для опасных операций.</span></div></div>
            <div class="security-item">${icon('file')}<div><b>Журнал действий</b><span>Кто, что и когда изменил. Хранение 90 дней, экспорт в CSV.</span></div></div>
            <div class="security-item">${icon('check')}<div><b>2FA (TOTP)</b><span>Обязательна для администраторов, рекомендуется редакторам.</span></div></div>
            <div class="security-item">${icon('upload')}<div><b>Резервные копии</b><span>Ежедневно в 03:00 МСК, хранение 30 дней, проверка восстановления раз в квартал.</span></div></div>
          </div></div>
        </section>
        <div class="note-box" style="margin-top:14px"><b>Демо-режим.</b> Роли переключаются без пароля и не влияют на реальные права. В продакшене роли назначает администратор в CMS, а каждое действие фиксируется в audit log.</div>
      </div>
    </div>`;
  }

  /* ------------------------------------------------------------- Interaction */

  function onContentClick(event) {
    const tab = event.target.closest('[data-action="article-tab"]');
    if (tab) { state.articleTab = tab.dataset.tab; renderView(); return; }
    const nav = event.target.closest('[data-nav]');
    if (nav) { state.view = nav.dataset.nav; renderAll(); return; }
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'new-event') return openEventEditor(null);
    if (action === 'edit-event') return openEventEditor(id);
    if (action === 'view-event') {
      const ev = state.events.find((e) => e.id === id);
      if (ev) window.open('../events/' + ev.slug + '.html', '_blank', 'noopener');
      return;
    }
    if (action === 'toggle-event') {
      const ev = state.events.find((e) => e.id === id);
      if (!ev) return;
      ev.status = ev.status === 'published' ? 'draft' : 'published';
      addActivity(`<b>${esc(state.user.name)}</b> ${ev.status === 'published' ? 'опубликовал(а)' : 'снял(а) с публикации'} событие «${esc(ev.title)}»`);
      renderAll();
      toast(ev.status === 'published' ? 'Опубликовано (в памяти демо-версии)' : 'Снято с публикации (в памяти демо-версии)');
      return;
    }
    if (action === 'del-event') {
      const ev = state.events.find((e) => e.id === id);
      if (!ev || !window.confirm(`Удалить событие «${ev.title}»? Действие демонстрационное.`)) return;
      state.events = state.events.filter((e) => e.id !== id);
      addActivity(`<b>${esc(state.user.name)}</b> удалил(а) событие «${esc(ev.title)}»`);
      renderAll(); toast('Событие удалено (демо)');
      return;
    }
    if (action === 'new-article') return openArticleEditor(null);
    if (action === 'edit-article') return openArticleEditor(id);
    if (action === 'view-article') {
      const a = state.articles.find((x) => x.id === id);
      if (a) window.open('../articles/' + a.slug + '.html', '_blank', 'noopener');
      return;
    }
    if (action === 'del-article') {
      const a = state.articles.find((x) => x.id === id);
      if (!a || !window.confirm(`Удалить материал «${a.title}»?`)) return;
      state.articles = state.articles.filter((x) => x.id !== id);
      addActivity(`<b>${esc(state.user.name)}</b> удалил(а) материал «${esc(a.title)}»`);
      renderAll(); toast('Материал удалён (демо)');
      return;
    }
    if (action === 'new-resident') return openResidentEditor(null);
    if (action === 'edit-resident') return openResidentEditor(id);
    if (action === 'del-resident') {
      const r = state.residents.find((x) => x.id === id);
      if (!r || !window.confirm(`Удалить резидента «${r.name}»?`)) return;
      state.residents = state.residents.filter((x) => x.id !== id);
      renderAll(); toast('Резидент удалён (демо)');
      return;
    }
    if (action === 'open-page') {
      const map = { home: 'home', about: 'about', contacts: 'contacts' };
      return openTextsEditor(map[btn.dataset.page] || 'home');
    }
    if (action === 'settings-tab') { state.settingsTab = btn.dataset.tab; renderView(); return; }
    if (action === 'save-settings') return saveSettings();
    if (action === 'save-seo') return saveSeo();
    if (action === 'save-texts') return saveTexts();
    if (action === 'save-integrations') return saveIntegrations();
    if (action === 'copy-path') {
      const file = (state.images[btn.dataset.key] && state.images[btn.dataset.key].sm ? btn.dataset.key + '-sm' : btn.dataset.key) + '.jpg';
      copyText('assets/img/' + file);
      return;
    }
    if (action === 'fake-upload') { toast('Макет: загрузка появится в Фазе 2 (CMS / S3).'); return; }
    if (action === 'go-events') { state.view = 'events'; renderAll(); return; }
    if (action === 'go-media') { state.view = 'media'; renderAll(); return; }
    if (action === 'go-settings') {
      if (state.role !== 'admin') { toast('Настройки доступны только администратору'); return; }
      state.view = 'settings'; renderAll(); return;
    }
    if (action === 'go-site') { window.open('../afisha.html', '_blank', 'noopener'); return; }
  }

  function onContentChange(event) {
    const filter = event.target.closest('#eventFilter');
    if (filter) {
      state.eventFilter = filter.value;
      renderView();
      return;
    }
    const roleSelect = event.target.closest('[data-user-role]');
    if (roleSelect) {
      const user = state.users.find((u) => u.id === roleSelect.dataset.userRole);
      if (!user) return;
      user.role = roleSelect.value;
      user.roleName = user.role === 'admin' ? 'Администратор' : 'Редактор';
      addActivity(`<b>${esc(state.user.name)}</b> изменил(а) роль пользователя ${esc(user.name)}`);
      toast('Роль изменена (демо-режим)');
      return;
    }
  }

  function saveSettings() {
    const s = state.content.site;
    s.name = $('#set-name').value.trim();
    s.legalName = $('#set-legal').value.trim();
    s.tagline = $('#set-tagline').value.trim();
    s.phone1 = $('#set-phone1').value.trim();
    s.phone2 = $('#set-phone2').value.trim();
    s.address = $('#set-address').value.trim();
    s.hours = $('#set-hours').value.trim();
    s.email = $('#set-email').value.trim();
    s.vk = $('#set-vk').value.trim();
    s.telegram = $('#set-telegram').value.trim();
    addActivity(`<b>${esc(state.user.name)}</b> изменил(а) контакты и режим работы`);
    toast('Настройки сохранены в демо-памяти (не на сервере)');
  }

  function saveTexts() {
    const t = state.content.texts;
    ['hero.title', 'hero.titleAccent', 'hero.lead', 'about.title', 'about.lead', 'about.p1', 'camping.title', 'rent.title'].forEach((key) => {
      const el = $('#txt-' + key);
      if (el) t[key] = el.value.trim();
    });
    addActivity(`<b>${esc(state.user.name)}</b> обновил(а) тексты главной страницы`);
    toast('Тексты сохранены в демо-памяти (не на сервере)');
  }

  function saveSeo() {
    state.seo.title = $('#seo-title').value.trim();
    state.seo.description = $('#seo-description').value.trim();
    state.seo.og = $('#seo-og').value;
    state.seo.indexing = $('#seo-indexing').value === 'true';
    state.seo.yandex = $('#seo-yandex').value.trim();
    addActivity(`<b>${esc(state.user.name)}</b> изменил(а) SEO-настройки`);
    toast('SEO-настройки сохранены в демо-памяти');
  }

  function saveIntegrations() {
    state.integrations.formspree = $('#int-formspree').value.trim();
    state.integrations.metrika = $('#int-metrika').value.trim();
    state.integrations.webhook = $('#int-webhook').value.trim();
    state.integrations.backup = $('#int-backup').value.trim();
    addActivity(`<b>${esc(state.user.name)}</b> изменил(а) интеграции`);
    toast('Интеграции сохранены в демо-памяти');
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => toast('Скопировано: ' + text)).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Скопировано: ' + text); } catch (err) { toast(text); }
    ta.remove();
  }

  /* ------------------------------------------------------------------ Modal */

  function openModal({ title, sub, body, wide = true }) {
    $('#modalTitle').textContent = title;
    $('#modalSub').textContent = sub || '';
    $('#modalBody').innerHTML = body;
    $('#modalFoot').innerHTML = `
      <span class="modal__hint">Демо-режим: изменения не сохраняются на сервере и исчезнут после обновления.</span>
      <button class="btn-admin" type="button" data-modal-close>Отмена</button>
      <button class="btn-admin btn-admin--primary" type="button" data-save>${icon('check')} Сохранить</button>`;
    const dialog = $('.modal__dialog', $('#modal'));
    dialog.classList.toggle('modal__dialog--wide', wide);
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
    const first = $('#modalBody input, #modalBody textarea, #modalBody select');
    if (first) setTimeout(() => first.focus(), 60);
  }

  function closeModal() {
    if ($('#modal').hidden) return;
    $('#modal').hidden = true;
    $('#modalBody').innerHTML = '';
    $('#modalFoot').innerHTML = '';
    document.body.style.overflow = '';
    state.modal = { kind: null, id: null, isNew: false };
  }

  function imagePicker(selected) {
    return `<div class="field-admin"><label>Обложка</label>
      <input type="hidden" name="image" id="f-image" value="${esc(selected || '')}">
      <div class="image-picker">
        ${IMAGE_KEYS.map((key) => `<button class="image-option ${selected === key ? 'is-selected' : ''}" type="button" data-pick-image="${key}" title="${esc(key)} · ${esc(imageSize(key))}">
          <img src="${imgPath(key, true)}" alt="" loading="lazy"><span>${esc(key)}</span>
        </button>`).join('')}
      </div>
      <span class="hint">В продакшене здесь будет загрузка и медиатека CMS. Сейчас — выбор из демонстрационных фото.</span>
    </div>`;
  }

  function openEventEditor(id) {
    const isNew = !id;
    const ev = isNew ? {
      id: 'ev-' + Date.now(), slug: '', title: '', category: 'concerts', categoryName: 'Концерты',
      startsAt: new Date(Date.now() + 7 * 864e5).toISOString(), endsAt: new Date(Date.now() + 7 * 864e5 + 2 * 3600e3).toISOString(),
      venue: 'Лекторий', price: 'Вход свободный', image: 'courtyard', imageAlt: '',
      excerpt: '', body: [], details: [], featured: false, status: 'draft'
    } : state.events.find((e) => e.id === id);
    if (!ev) return;
    state.modal = { kind: 'event', id: ev.id, isNew };
    const cats = (state.content.eventCategories || []).filter((c) => c.slug !== 'all');
    openModal({
      title: isNew ? 'Новое событие' : 'Редактирование события',
      sub: isNew ? 'Заполните карточку — она появится в афише после публикации.' : `/${ev.slug} · ${ev.id}`,
      body: `<form id="editorForm">
        <div class="input-row"><div class="field-admin"><label>Название *</label><input class="input" name="title" required value="${esc(ev.title)}" placeholder="Например, «Тихий джаз в котельной»"></div>
        <div class="field-admin"><label>Slug (URL) *</label><input class="input" name="slug" id="f-slug" required value="${esc(ev.slug)}" placeholder="tihiy-dzhaz" ${isNew ? '' : 'data-touched="1"'}></div></div>
        <div class="input-row input-row--3"><div class="field-admin"><label>Категория</label><select class="select-admin" name="category">${cats.map((c) => `<option value="${esc(c.slug)}"${ev.category === c.slug ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field-admin"><label>Начало *</label><input class="input" type="datetime-local" name="startsAt" required value="${esc(toLocalInput(ev.startsAt))}"></div>
        <div class="field-admin"><label>Окончание</label><input class="input" type="datetime-local" name="endsAt" value="${esc(toLocalInput(ev.endsAt))}"></div></div>
        <div class="input-row"><div class="field-admin"><label>Место</label><input class="input" name="venue" value="${esc(ev.venue)}"></div>
        <div class="field-admin"><label>Цена</label><input class="input" name="price" value="${esc(ev.price)}"></div></div>
        <div class="field-admin"><label>Краткое описание</label><textarea class="textarea" name="excerpt" rows="3">${esc(ev.excerpt)}</textarea><span class="hint">Показывается в карточке афиши и в соцсетях. До 200 символов.</span></div>
        <div class="field-admin"><label>Описание</label><textarea class="textarea" name="body" rows="5" placeholder="Абзацы разделяйте пустой строкой">${esc((ev.body || []).join('\n\n'))}</textarea><span class="hint">В продакшене — блочный редактор: текст, фото, цитаты, списки.</span></div>
        ${imagePicker(ev.image)}
        <div class="field-admin"><label>Alt-текст изображения</label><input class="input" name="imageAlt" value="${esc(ev.imageAlt || '')}" placeholder="Что на фото — для доступности и SEO"></div>
        <div class="input-row"><div class="field-admin"><label>Статус</label><select class="select-admin" name="status">
          <option value="draft"${ev.status === 'draft' ? ' selected' : ''}>Черновик</option>
          <option value="published"${ev.status === 'published' ? ' selected' : ''}>Опубликовано</option>
          <option value="hidden"${ev.status === 'hidden' ? ' selected' : ''}>Скрыто</option>
        </select></div>
        <div class="field-admin"><label>На главной</label><label style="display:flex;align-items:center;gap:8px;font-size:11px;color:var(--muted);padding-top:9px"><input type="checkbox" name="featured" ${ev.featured ? 'checked' : ''}> Показывать в подборке</label></div></div>
        <div class="note-box">Публикация в продакшене запускает пересборку страницы и обновление sitemap.</div>
      </form>`
    });
  }

  function parseArticleBody(text) {
    return String(text).split(/\n{2,}/).map((block) => {
      const t = block.trim();
      if (!t) return null;
      if (t.startsWith('## ')) return { type: 'h2', text: t.slice(3).trim() };
      if (t.startsWith('> ')) return { type: 'quote', text: t.slice(2).trim() };
      if (/^\[Фото:.*\]$/.test(t)) return { type: 'figure', image: 'hero-factory', caption: t.slice(7, -1).trim() };
      if (t.split('\n').every((line) => line.startsWith('- '))) return { type: 'list', items: t.split('\n').map((line) => line.slice(2).trim()) };
      return { type: 'p', text: t.replace(/\n/g, ' ') };
    }).filter(Boolean);
  }

  function stringifyBody(body) {
    return (body || []).map((block) => {
      if (block.type === 'h2') return '## ' + block.text;
      if (block.type === 'quote') return '> ' + block.text;
      if (block.type === 'list') return (block.items || []).map((i) => '- ' + i).join('\n');
      if (block.type === 'figure') return '[Фото: ' + (block.caption || block.image || '') + ']';
      return block.text || '';
    }).join('\n\n');
  }

  function openArticleEditor(id) {
    const isNew = !id;
    const a = isNew ? {
      id: 'art-' + Date.now(), slug: '', type: 'news', typeName: 'Новости', title: '', excerpt: '',
      publishedAt: new Date().toISOString().slice(0, 10), cover: 'courtyard', coverAlt: '',
      author: state.user.name, readingTime: '3 минуты', status: 'draft', body: []
    } : state.articles.find((x) => x.id === id);
    if (!a) return;
    state.modal = { kind: 'article', id: a.id, isNew };
    openModal({
      title: isNew ? 'Новый материал' : 'Редактирование материала',
      sub: isNew ? 'Новость, объявление или статья в журнал.' : `/${a.slug} · ${a.id}`,
      body: `<form id="editorForm">
        <div class="field-admin"><label>Заголовок *</label><input class="input" name="title" required value="${esc(a.title)}"></div>
        <div class="input-row"><div class="field-admin"><label>Slug *</label><input class="input" name="slug" id="f-slug" required value="${esc(a.slug)}" ${isNew ? '' : 'data-touched="1"'}></div>
        <div class="field-admin"><label>Тип</label><select class="select-admin" name="type">
          <option value="news"${a.type === 'news' ? ' selected' : ''}>Новость</option>
          <option value="announcement"${a.type === 'announcement' ? ' selected' : ''}>Объявление</option>
          <option value="story"${a.type === 'story' ? ' selected' : ''}>Статья</option>
        </select></div></div>
        <div class="input-row input-row--3"><div class="field-admin"><label>Дата публикации</label><input class="input" type="date" name="publishedAt" value="${esc(a.publishedAt)}"></div>
        <div class="field-admin"><label>Автор</label><input class="input" name="author" value="${esc(a.author || '')}"></div>
        <div class="field-admin"><label>Время чтения</label><input class="input" name="readingTime" value="${esc(a.readingTime || '')}"></div></div>
        <div class="field-admin"><label>Краткое описание</label><textarea class="textarea" name="excerpt" rows="3">${esc(a.excerpt)}</textarea><span class="hint">Лид для карточки, соцсетей и поисковой выдачи.</span></div>
        <div class="field-admin"><label>Текст</label><textarea class="textarea" name="body" rows="9" placeholder="Абзацы разделяйте пустой строкой. ## — подзаголовок, > — цитата, - — список.">${esc(stringifyBody(a.body))}</textarea><span class="hint">В продакшене — Rich Text / Portable Text с фото и встраиваемыми блоками.</span></div>
        ${imagePicker(a.cover)}
        <div class="field-admin"><label>Alt-текст обложки</label><input class="input" name="coverAlt" value="${esc(a.coverAlt || '')}"></div>
        <div class="field-admin"><label>Статус</label><select class="select-admin" name="status">
          <option value="draft"${a.status === 'draft' ? ' selected' : ''}>Черновик</option>
          <option value="published"${(a.status || 'published') === 'published' ? ' selected' : ''}>Опубликовано</option>
          <option value="hidden"${a.status === 'hidden' ? ' selected' : ''}>Скрыто</option>
        </select></div>
      </form>`
    });
  }

  function openResidentEditor(id) {
    const isNew = !id;
    const r = isNew ? {
      id: 'res-' + Date.now(), slug: '', name: '', category: 'Ремёсла', tagline: '',
      description: '', image: 'courtyard', imageAlt: '', since: 'с ' + new Date().getFullYear(),
      sortOrder: state.residents.length + 1
    } : state.residents.find((x) => x.id === id);
    if (!r) return;
    state.modal = { kind: 'resident', id: r.id, isNew };
    openModal({
      title: isNew ? 'Новый резидент' : 'Редактирование резидента',
      sub: 'Карточка в разделе «Резиденты»',
      body: `<form id="editorForm">
        <div class="input-row"><div class="field-admin"><label>Название *</label><input class="input" name="name" required value="${esc(r.name)}"></div>
        <div class="field-admin"><label>Slug *</label><input class="input" name="slug" id="f-slug" required value="${esc(r.slug)}" ${isNew ? '' : 'data-touched="1"'}></div></div>
        <div class="input-row input-row--3"><div class="field-admin"><label>Категория</label><input class="input" name="category" value="${esc(r.category)}" placeholder="Ремёсла"></div>
        <div class="field-admin"><label>С нами</label><input class="input" name="since" value="${esc(r.since || '')}" placeholder="с 2020"></div>
        <div class="field-admin"><label>Порядок</label><input class="input" type="number" name="sortOrder" min="1" value="${esc(r.sortOrder || 1)}"></div></div>
        <div class="field-admin"><label>Короткая строка</label><input class="input" name="tagline" value="${esc(r.tagline || '')}" placeholder="Чем занимается резидент"></div>
        <div class="field-admin"><label>Описание</label><textarea class="textarea" name="description" rows="4">${esc(r.description || '')}</textarea></div>
        ${imagePicker(r.image)}
        <div class="field-admin"><label>Alt-текст</label><input class="input" name="imageAlt" value="${esc(r.imageAlt || '')}"></div>
      </form>`
    });
  }

  function openTextsEditor(group) {
    const t = state.content.texts;
    const groups = {
      home: {
        title: 'Тексты главной',
        keys: [['hero.title', 'Заголовок'], ['hero.titleAccent', 'Акцентное слово'], ['hero.lead', 'Лид'], ['hero.note', 'Строка под кнопками'], ['marquee', 'Бегущая строка'], ['about.title', 'О кластере: заголовок'], ['about.lead', 'О кластере: лид'], ['camping.title', 'Кемпинг: заголовок'], ['camping.lead', 'Кемпинг: лид'], ['rent.title', 'Аренда: заголовок']]
      },
      about: {
        title: 'Тексты страницы «О кластере»',
        keys: [['about.kicker', 'Надзаголовок'], ['about.title', 'Заголовок'], ['about.lead', 'Лид'], ['about.p1', 'Абзац 1'], ['about.p2', 'Абзац 2'], ['about.quote', 'Цитата'], ['about.quoteAuthor', 'Автор цитаты']]
      },
      contacts: {
        title: 'Тексты страницы «Контакты»',
        keys: [['contacts.kicker', 'Надзаголовок'], ['contacts.title', 'Заголовок'], ['contacts.lead', 'Лид'], ['footer.note', 'Примечание в подвале']]
      }
    };
    const g = groups[group] || groups.home;
    state.modal = { kind: 'texts', id: group, isNew: false };
    openModal({
      title: g.title,
      sub: 'Демо-редактор: простые текстовые поля вместо блочного редактора CMS.',
      body: `<form id="editorForm">
        ${g.keys.map(([key, label]) => `<div class="field-admin"><label>${esc(label)}</label><textarea class="textarea" name="text.${esc(key)}" rows="2">${esc(t[key] || '')}</textarea></div>`).join('')}
        <div class="note-box">В продакшене эти поля хранятся в таблице <code>settings</code> (JSONB) или в single type CMS и редактируются с превью.</div>
      </form>`
    });
  }

  /* ------------------------------------------------------------------- Save */

  function saveModal() {
    const form = $('#editorForm');
    if (!form) return;
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const kind = state.modal.kind;
    const isNew = state.modal.isNew;

    if (kind === 'event') {
      const cat = (state.content.eventCategories || []).find((c) => c.slug === fd.get('category'));
      const item = {
        id: state.modal.id, slug: String(fd.get('slug')).trim(), title: String(fd.get('title')).trim(),
        category: String(fd.get('category')), categoryName: cat ? cat.name : 'События',
        startsAt: fromLocalInput(String(fd.get('startsAt'))), endsAt: fromLocalInput(String(fd.get('endsAt'))),
        venue: String(fd.get('venue')).trim(), price: String(fd.get('price')).trim(),
        image: String(fd.get('image')), imageAlt: String(fd.get('imageAlt')).trim(),
        excerpt: String(fd.get('excerpt')).trim(),
        body: String(fd.get('body')).split(/\n{2,}/).map((s) => s.trim()).filter(Boolean),
        details: [], featured: fd.get('featured') === 'on', status: String(fd.get('status'))
      };
      if (isNew) state.events.push(item);
      else {
        const idx = state.events.findIndex((e) => e.id === item.id);
        if (idx >= 0) state.events[idx] = { ...state.events[idx], ...item };
      }
      addActivity(`<b>${esc(state.user.name)}</b> ${isNew ? 'создал(а)' : 'изменил(а)'} событие «${esc(item.title)}»`);
      toast(isNew ? 'Событие создано (демо)' : 'Событие сохранено (демо)');
    }

    if (kind === 'article') {
      const type = String(fd.get('type'));
      const item = {
        id: state.modal.id, slug: String(fd.get('slug')).trim(), title: String(fd.get('title')).trim(),
        type, typeName: ARTICLE_TYPES[type] || 'Статья', excerpt: String(fd.get('excerpt')).trim(),
        publishedAt: String(fd.get('publishedAt')), cover: String(fd.get('image')), coverAlt: String(fd.get('coverAlt')).trim(),
        author: String(fd.get('author')).trim(), readingTime: String(fd.get('readingTime')).trim(),
        status: String(fd.get('status')), body: parseArticleBody(String(fd.get('body')))
      };
      if (isNew) state.articles.unshift(item);
      else {
        const idx = state.articles.findIndex((a) => a.id === item.id);
        if (idx >= 0) state.articles[idx] = { ...state.articles[idx], ...item };
      }
      addActivity(`<b>${esc(state.user.name)}</b> ${isNew ? 'добавил(а)' : 'изменил(а)'} материал «${esc(item.title)}»`);
      toast(isNew ? 'Материал создан (демо)' : 'Материал сохранён (демо)');
    }

    if (kind === 'resident') {
      const item = {
        id: state.modal.id, slug: String(fd.get('slug')).trim(), name: String(fd.get('name')).trim(),
        category: String(fd.get('category')).trim(), tagline: String(fd.get('tagline')).trim(),
        description: String(fd.get('description')).trim(), image: String(fd.get('image')),
        imageAlt: String(fd.get('imageAlt')).trim(), since: String(fd.get('since')).trim(),
        sortOrder: Number(fd.get('sortOrder')) || 99
      };
      if (isNew) state.residents.push(item);
      else {
        const idx = state.residents.findIndex((r) => r.id === item.id);
        if (idx >= 0) state.residents[idx] = { ...state.residents[idx], ...item };
      }
      addActivity(`<b>${esc(state.user.name)}</b> ${isNew ? 'добавил(а)' : 'изменил(а)'} резидента «${esc(item.name)}»`);
      toast(isNew ? 'Резидент добавлен (демо)' : 'Резидент сохранён (демо)');
    }

    if (kind === 'texts') {
      const t = state.content.texts;
      fd.forEach((value, key) => {
        if (key.startsWith('text.')) t[key.slice(5)] = String(value).trim();
      });
      addActivity(`<b>${esc(state.user.name)}</b> обновил(а) тексты страницы`);
      toast('Тексты сохранены в демо-памяти');
    }

    closeModal();
    renderAll();
  }

  /* ------------------------------------------------------------------- Start */

  boot();
})();
