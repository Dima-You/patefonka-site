#!/usr/bin/env node
/**
 * Phase 1 static site generator.
 * Reads content.json + assets/img/images.json and writes plain HTML.
 * No dependencies. Node 22+.
 *
 * Usage: node tools/build.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const dir of ['articles', 'events', 'admin', 'legal']) fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
// CONTENT_FILE allows the Decap overlay (phase2b) to build from a merged file
// without touching this prototype's content.json.
const CONTENT_FILE = process.env.CONTENT_FILE || 'content.json';
const content = JSON.parse(fs.readFileSync(path.resolve(ROOT, CONTENT_FILE), 'utf8'));
const images = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/img/images.json'), 'utf8'));
const site = content.site;
const T = content.texts;
// noindex is a Phase 1 flag at the document root in content.json; keep supporting
// site.noindex for backward compatibility with older content files.
const NOINDEX = content.noindex ?? site.noindex ?? false;

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const jsonld = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

const moscowParts = (iso) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Moscow', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false
  }).formatToParts(new Date(iso));
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
};
const evDay = (iso) => Number(moscowParts(iso).day);
const evMonth = (iso) => Number(moscowParts(iso).month) - 1;
const evMonthShort = (iso) => MONTHS_SHORT[evMonth(iso)];
const evMonthFull = (iso) => MONTHS[evMonth(iso)];
const evWeekday = (iso) => {
  const map = { Sun: 'вс', Mon: 'пн', Tue: 'вт', Wed: 'ср', Thu: 'чт', Fri: 'пт', Sat: 'сб' };
  return map[moscowParts(iso).weekday] || '';
};
const evTime = (iso) => `${moscowParts(iso).hour}:${moscowParts(iso).minute}`;
const fmtLongDate = (iso) => `${evDay(iso)} ${evMonthFull(iso)}`;
const fmtWeekdayDate = (iso) => `${evWeekday(iso)}, ${evDay(iso)} ${evMonthFull(iso)}`;

const sortedEvents = [...content.events].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
const sortedArticles = [...content.articles].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
const categories = content.eventCategories.filter((c) => c.slug !== 'all');

function img(name, { alt = '', cls = '', sizes = '(max-width: 720px) 100vw, 50vw', eager = false } = {}) {
  const m = images[name];
  if (!m) throw new Error('Unknown image: ' + name);
  const srcset = m.sm ? ` srcset="${name}-sm.jpg ${m.sm.w}w, ${name}.jpg ${m.w}w"` : '';
  return `<img src="${name}.jpg"${srcset} sizes="${sizes}" width="${m.w}" height="${m.h}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${cls ? ` class="${cls}"` : ''}>`;
}

/** Image helper with path prefix for pages in subfolders. */
const pic = (p, name, opts = {}) => {
  // Decap/Strapi uploads come as site-relative paths, not manifest keys.
  if (name.startsWith('assets/') || name.startsWith('http')) {
    const src = name.startsWith('http') ? name : `${p}${name}`;
    return `<img src="${esc(src)}" alt="${esc(opts.alt || '')}" loading="lazy" decoding="async"${opts.cls ? ` class="${opts.cls}"` : ''}>`;
  }
  return img(name, opts).replace(/(src|srcset)="([^"]+)"/g, (mm, attr, val) => {
    const fixed = val.split(', ').map((part) => {
      const bits = part.trim().split(' ');
      return `${p}assets/img/${bits[0]}${bits[1] ? ' ' + bits[1] : ''}`;
    }).join(', ');
    return `${attr}="${fixed}"`;
  });
};

const icon = (name, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

/** Absolute image URL for OG/JSON-LD: manifest key or Decap/Strapi path. */
const absPic = (value) => {
  if (!value) return `${site.siteUrl}/assets/img/og-cover.jpg`;
  const v = String(value);
  if (/^https?:\/\//.test(v)) return v;
  if (v.startsWith('assets/')) return `${site.siteUrl}/${v}`;
  return `${site.siteUrl}/assets/img/${v.replace(/\.jpg$/, '')}.jpg`;
};

/** Accessible map viewer: the inline map opens into a pan/zoom dialog. */
function mapDialog(p) {
  return `
<dialog class="map-dialog" id="mapViewer" aria-labelledby="mapViewerTitle">
  <div class="map-dialog__bar">
    <div class="map-dialog__heading">
      <span class="map-dialog__kicker">Схема территории</span>
      <h2 id="mapViewerTitle">«Патефонка» на плане</h2>
    </div>
    <div class="map-dialog__tools" role="group" aria-label="Управление масштабом схемы">
      <button class="map-tool" type="button" data-map-zoom="out" aria-label="Уменьшить масштаб">−</button>
      <output class="map-dialog__scale" data-map-scale aria-live="polite">100%</output>
      <button class="map-tool" type="button" data-map-zoom="in" aria-label="Увеличить масштаб">+</button>
      <button class="map-tool map-tool--text" type="button" data-map-zoom="reset">Сбросить</button>
      <button class="map-tool map-tool--close" type="button" data-map-close aria-label="Закрыть схему">×</button>
    </div>
  </div>
  <div class="map-dialog__viewport" data-map-viewport tabindex="0" aria-label="Схема территории. Колесо мыши или кнопки плюс и минус меняют масштаб. Перетаскивание сдвигает изображение.">
    <div class="map-dialog__stage" data-map-stage>
      ${pic(p, 'map', { alt: 'Подробная схема территории арт-квартала «Патефонка»', sizes: '(max-width: 1400px) 95vw, 1400px' })}
    </div>
  </div>
  <p class="map-dialog__hint">Нажмите на схему или используйте колесо мыши, чтобы изменить масштаб. Перетаскивайте, чтобы сдвинуть изображение. <kbd>Esc</kbd> — закрыть.</p>
</dialog>`;
}

const NAV = content.navigation;
const header = (p, active) => `
<div class="topbar">
  <div class="container topbar__in">
    <span class="topbar__item">${icon('pin', 'icon icon--sm')}${esc(site.address)}</span>
    <span class="topbar__item topbar__item--muted">${icon('clock', 'icon icon--sm')}${esc(site.hours)}</span>
    <a class="topbar__phone" href="tel:${site.phone1Href}">${esc(site.phone1)}</a>
  </div>
</div>
<header class="header" id="header">
  <div class="container header__in">
    <a class="logo" href="${p}index.html" aria-label="Патефонка — на главную">
      <span class="logo__mark">${icon('logo', 'logo__svg')}</span>
      <span class="logo__text">
        <span class="logo__name">ПАТЕФОНКА</span>
        <span class="logo__sub">арт-квартал · Коломна</span>
      </span>
    </a>
    <nav class="nav" id="nav" aria-label="Основная навигация">
      <div class="nav__brand">
        <span class="nav__brand-mark">${icon('logo')}</span>
        <span><b>ПАТЕФОНКА</b><small>арт-квартал · Коломна</small></span>
      </div>
      ${NAV.map((n) => `<a class="nav__link${active === n.key ? ' is-active' : ''}" href="${p}${n.href}">${esc(n.label)}</a>`).join('')}
      <div class="nav__mobile">
        <a class="nav__phone" href="tel:${site.phone1Href}">${esc(site.phone1)}</a>
        <p>${esc(site.address)}<br>${esc(site.hours)}</p>
      </div>
    </nav>
    <div class="header__actions">
      <a class="btn btn--sm btn--brick header__cta" href="${p}afisha.html">Билеты</a>
      <button class="burger" id="burger" type="button" aria-label="Открыть меню" aria-expanded="false" aria-controls="nav"><span></span><span></span><span></span></button>
    </div>
  </div>
</header>`;

const footer = (p) => `
<footer class="footer">
  <div class="container">
    <div class="footer__top">
      <div class="footer__brand">
        <a class="logo logo--light" href="${p}index.html">
          <span class="logo__mark">${icon('logo', 'logo__svg')}</span>
          <span class="logo__text"><span class="logo__name">ПАТЕФОНКА</span><span class="logo__sub">арт-квартал · Коломна</span></span>
        </a>
        <p class="footer__tagline">200 лет шёлковой фабрики,<br>которая стала местом для музыки,<br>мастерских и путешествий.</p>
        <div class="footer__social">
          <a href="${site.vk}" aria-label="ВКонтакте" target="_blank" rel="noopener">${icon('vk')}</a>
          <a href="${site.telegram}" aria-label="Telegram" target="_blank" rel="noopener">${icon('tg')}</a>
        </div>
      </div>
      <div class="footer__cols">
        <div class="footer__col">
          <p class="footer__title">Навигация</p>
          ${NAV.map((n) => `<a href="${p}${n.href}">${esc(n.label)}</a>`).join('')}
        </div>
        <div class="footer__col">
          <p class="footer__title">Гостям</p>
          <a href="${p}afisha.html">События</a>
          <a href="${p}residents.html">Резиденты</a>
          <a href="${p}about.html#camping">Кемпинг</a>
          <a href="${p}about.html#rent">Аренда пространств</a>
          <a href="${p}contacts.html">Как добраться</a>
        </div>
        <div class="footer__col footer__col--contacts">
          <p class="footer__title">Контакты</p>
          <p>${esc(site.address)}</p>
          <p>${esc(site.hours)}</p>
          <a href="tel:${site.phone1Href}">${esc(site.phone1)}</a>
          <a href="tel:${site.phone2Href}">${esc(site.phone2)}</a>
        </div>
      </div>
    </div>
    <div class="footer__bottom">
      <span>© <span data-year>2026</span> ${esc(site.legalName)}</span>
      <a href="${p}legal/privacy.html">Политика конфиденциальности</a>
      <a href="${p}admin/index.html">Админ-панель · демо</a>
      <span class="footer__proto">Прототип · Фаза 1</span>
    </div>
  </div>
</footer>`;

const sprite = `<svg class="sprite" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
<symbol id="i-logo" viewBox="0 0 48 48"><path d="M8 41h25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="20" cy="26.5" r="11.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="20" cy="26.5" r="7" fill="none" stroke="currentColor" stroke-width=".9" opacity=".45"/><circle cx="20" cy="26.5" r="2.1" fill="currentColor"/><path d="M36.5 13.5 31.2 22.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="37.4" cy="12.2" r="2.4" fill="currentColor"/><path d="m31.2 22.6-2.1 3.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></symbol>
<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-arrow-up" viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7v5.2l3.4 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></symbol>
<symbol id="i-phone" viewBox="0 0 24 24"><path d="M6.6 3.5 9 8l-2 2.1a14 14 0 0 0 6.9 6.9l2.1-2 4.5 2.4-.6 2.6c-.2.9-1 1.5-1.9 1.4C10.6 20.7 3.3 13.4 2.6 5.9c-.1-.9.5-1.7 1.4-1.9l2.6-.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></symbol>
<symbol id="i-mail" viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m3.8 6.8 8.2 6 8.2-6" fill="none" stroke="currentColor" stroke-width="1.6"/></symbol>
<symbol id="i-vk" viewBox="0 0 24 24"><path d="M12.9 17.4c-5.2 0-8.8-3.6-9.4-9.5h3c.4 4.4 2.4 6.2 3.8 6.6V7.9h2.9v3.9c1.4-.2 2.8-1.8 3.3-3.9h2.9c-.4 2.4-1.9 4.1-3 4.8 1.1.6 2.8 2.1 3.4 4.7h-3.2c-.5-1.9-1.8-3.4-3.4-3.6v3.6h-.3Z" fill="currentColor"/></symbol>
<symbol id="i-tg" viewBox="0 0 24 24"><path d="M21 4.3 18.1 19c-.2 1-.8 1.2-1.6.8l-4.4-3.2-2.1 2c-.2.2-.4.4-.9.4l.3-4.5 8.2-7.4c.4-.3-.1-.5-.5-.2L6.9 12.4l-4.3-1.4c-1-.3-1-1 .2-1.4l16.5-6.4c.8-.3 1.5.2 1.2 1.1Z" fill="currentColor"/></symbol>
<symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></symbol>
<symbol id="i-paw" viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="4.3" ry="3.6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6.4" cy="10.2" r="1.7" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10.2" cy="6.8" r="1.7" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="14.6" cy="6.8" r="1.7" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="18.1" cy="10.4" r="1.7" fill="none" stroke="currentColor" stroke-width="1.5"/></symbol>
<symbol id="i-pitch" viewBox="0 0 24 24"><path d="M3 16h18M5 16V9l7-4 7 4v7M9 16v-4h6v4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></symbol>
<symbol id="i-house" viewBox="0 0 24 24"><path d="M4 11 12 4l8 7v9h-6v-5h-4v5H4v-9Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></symbol>
<symbol id="i-shower" viewBox="0 0 24 24"><path d="M5 21V7a4 4 0 0 1 8 0v2M13 5h6M17 9v.1M14 12v.1M19 13v.1M15 16v.1M20 17v.1M17 20v.1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></symbol>
<symbol id="i-play" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor"/></symbol>
<symbol id="i-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" fill="none" stroke="currentColor" stroke-width="1.5"/></symbol>
</svg>`;

function page({ p = '', title, description, active = '', body, bodyClass = '', canonical = '', og = 'og-cover', jsonLd = '' }) {
  const ogUrl = absPic(og);
  const canonicalUrl = canonical ? `${site.siteUrl}/${canonical}` : '';
  // Taste pass: the public pages no longer carry eyebrow labels or routine arrow icons.
  // Strip them once here so every template (including Decap rebuilds) stays consistent.
  const cleanBody = body
    .replace(/<p class="eyebrow[^"]*">[^\n]*?<\/p>\s*/g, '')
    .replace(/<svg class="icon" aria-hidden="true"><use href="#i-arrow"><\/use><\/svg>/g, '');
  const hasMap = cleanBody.includes('data-map-open');
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#171512">
${NOINDEX ? '<meta name="robots" content="noindex,nofollow">' : ''}
${canonicalUrl ? `<link rel="canonical" href="${canonicalUrl}">` : ''}
<meta property="og:locale" content="ru_RU">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${ogUrl}">
${canonicalUrl ? `<meta property="og:url" content="${canonicalUrl}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${p}favicon.svg" type="image/svg+xml">
<link rel="preload" href="${p}assets/fonts/unbounded-600-cyrillic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${p}assets/fonts/fonts.css">
<link rel="stylesheet" href="${p}assets/css/style.css?v=20261230map">
${jsonLd}
</head>
<body class="${bodyClass}">
<a class="skip" href="#main">Перейти к содержанию</a>
${sprite}
${header(p, active)}
<main id="main">
${cleanBody}
</main>
${footer(p)}
${hasMap ? mapDialog(p) : ''}
<button class="to-top" id="toTop" type="button" aria-label="Наверх">${icon('arrow-up')}</button>
<script src="${p}assets/js/main.js?v=20261230map" defer></script>
</body>
</html>`;
}

/* ------------------------------ cards ------------------------------ */

function eventCard(ev, p = '', wide = false) {
  return `<article class="event-card${wide ? ' event-card--wide' : ''}" data-category="${ev.category}">
  <a class="event-card__media" href="${p}events/${ev.slug}.html" aria-label="${esc(ev.title)}">
    ${pic(p, ev.image, { alt: ev.imageAlt, sizes: '(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 33vw' })}
  </a>
  <div class="event-card__body">
    <p class="event-card__meta"><span>${evDay(ev.startsAt)} ${evMonthFull(ev.startsAt)}, ${evWeekday(ev.startsAt)} · ${evTime(ev.startsAt)}</span><span>${esc(ev.categoryName)} · ${esc(ev.venue)}</span></p>
    <h3 class="event-card__title"><a href="${p}events/${ev.slug}.html">${esc(ev.title)}</a></h3>
    <p class="event-card__excerpt">${esc(ev.excerpt)}</p>
    <div class="event-card__foot">
      <span class="event-card__price">${esc(ev.price)}</span>
      <a class="event-card__more" href="${p}events/${ev.slug}.html">Подробнее</a>
    </div>
  </div>
</article>`;
}

function residentCard(r, p = '') {
  return `<article class="resident-card" data-category="${esc(r.category)}">
  <div class="resident-card__media">
    ${pic(p, r.image, { alt: r.imageAlt, sizes: '(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 25vw' })}
  </div>
  <div class="resident-card__body">
    <p class="resident-card__meta">${esc(r.category)} · ${esc(r.since)}</p>
    <h3 class="resident-card__name">${esc(r.name)}</h3>
    <p class="resident-card__tagline">${esc(r.tagline)}</p>
    <p class="resident-card__desc">${esc(r.description)}</p>
  </div>
</article>`;
}

function articleCard(a, p = '', lead = false) {
  return `<article class="post-card${lead ? ' post-card--lead' : ''}" data-category="${esc(a.typeName)}">
  <a class="post-card__media" href="${p}articles/${a.slug}.html" aria-label="${esc(a.title)}">
    ${pic(p, a.cover, { alt: a.coverAlt, sizes: lead ? '(max-width: 900px) 100vw, 60vw' : '(max-width: 640px) 100vw, 33vw' })}
  </a>
  <div class="post-card__body">
    <p class="post-card__meta"><span>${esc(a.typeName)}</span><span><time datetime="${a.publishedAt}">${esc(fmtLongDate(a.publishedAt + 'T12:00:00+03:00'))}</time> · ${esc(a.readingTime)}</span></p>
    <h3><a href="${p}articles/${a.slug}.html">${esc(a.title)}</a></h3>
    <p class="post-card__excerpt">${esc(a.excerpt)}</p>
    <a class="post-card__more" href="${p}articles/${a.slug}.html">Читать</a>
  </div>
</article>`;
}

const sectionHead = (title, lead, linkHref, linkText) => `
<div class="section-head">
  <div class="section-head__title">
    <h2 class="h2">${title}</h2>
  </div>
  <div class="section-head__side">
    <p class="section-head__lead">${esc(lead)}</p>
    ${linkHref ? `<a class="link-arrow" href="${linkHref}">${esc(linkText)}</a>` : ''}
  </div>
</div>`;

/* An editorial agenda for the home page: one large lead event and three compact rows. */
function agendaLead(ev, p = '') {
  return `<article class="agenda-lead">
  <a class="agenda-lead__media" href="${p}events/${ev.slug}.html" aria-label="${esc(ev.title)}">
    ${pic(p, ev.image, { alt: ev.imageAlt, sizes: '(max-width: 960px) 100vw, (max-width: 1320px) 58vw, 760px' })}
  </a>
  <p class="agenda-lead__when">${fmtWeekdayDate(ev.startsAt)} · ${evTime(ev.startsAt)} · ${esc(ev.venue)}</p>
  <h3 class="agenda-lead__title"><a href="${p}events/${ev.slug}.html">${esc(ev.title)}</a></h3>
  <p class="agenda-lead__excerpt">${esc(ev.excerpt)}</p>
  <p class="agenda-lead__foot"><span>${esc(ev.price)}</span><a class="text-link" href="${p}events/${ev.slug}.html">Подробнее о событии</a></p>
</article>`;
}

function agendaRow(ev, p = '') {
  return `<li class="agenda-row">
  <a class="agenda-row__link" href="${p}events/${ev.slug}.html">
    <time class="agenda-row__date" datetime="${ev.startsAt}"><b>${evDay(ev.startsAt)}</b><span>${evMonthShort(ev.startsAt)}</span></time>
    <span class="agenda-row__main">
      <span class="agenda-row__meta">${evWeekday(ev.startsAt)} · ${evTime(ev.startsAt)} · ${esc(ev.categoryName)}</span>
      <span class="agenda-row__title">${esc(ev.title)}</span>
      <span class="agenda-row__place">${esc(ev.venue)}</span>
    </span>
    <span class="agenda-row__price">${esc(ev.price)}</span>
  </a>
</li>`;
}

/* A resident feature + a quiet index instead of a fourth identical card. */
function residentFeature(r, p = '') {
  return `<article class="resident-feature">
  <div class="resident-feature__media">
    ${pic(p, r.image, { alt: r.imageAlt, sizes: '(max-width: 960px) 100vw, (max-width: 1320px) 56vw, 740px' })}
  </div>
  <p class="resident-feature__meta">${esc(r.category)} · ${esc(r.since)}</p>
  <h3 class="resident-feature__title">${esc(r.name)}</h3>
  <p class="resident-feature__tagline">${esc(r.tagline)}</p>
  <p class="resident-feature__desc">${esc(r.description)}</p>
</article>`;
}

function residentRow(r, p = '') {
  return `<article class="resident-row">
  <div class="resident-row__text">
    <p class="resident-row__meta">${esc(r.category)} · ${esc(r.since)}</p>
    <h3>${esc(r.name)}</h3>
    <p class="resident-row__tagline">${esc(r.tagline)}</p>
  </div>
  <div class="resident-row__thumb">
    ${pic(p, r.image, { alt: r.imageAlt, sizes: '128px' })}
  </div>
</article>`;
}

/* ------------------------------ home ------------------------------ */

const homeJsonLd = [
  {
    '@context': 'https://schema.org', '@type': ['Organization', 'TouristAttraction'], name: site.legalName,
    url: site.siteUrl, image: `${site.siteUrl}/assets/img/og-cover.jpg`,
    description: content.texts['hero.lead'],
    address: { '@type': 'PostalAddress', addressLocality: 'Коломна', streetAddress: 'ул. Уманская, 3Д', addressCountry: 'RU' },
    telephone: site.phone1, openingHours: 'Mo-Su 08:00-23:00', sameAs: [site.vk, site.telegram]
  },
  ...sortedEvents.slice(0, 3).map((ev) => ({
    '@context': 'https://schema.org', '@type': 'Event', name: ev.title, startDate: ev.startsAt, endDate: ev.endsAt,
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    image: absPic(ev.image), description: ev.excerpt,
    location: { '@type': 'Place', name: site.legalName, address: { '@type': 'PostalAddress', addressLocality: 'Коломна', streetAddress: 'ул. Уманская, 3Д', addressCountry: 'RU' } },
    offers: { '@type': 'Offer', price: ev.price.replace(/[^\d]/g, '') || undefined, priceCurrency: 'RUB', availability: 'https://schema.org/InStock', url: `${site.siteUrl}/events/${ev.slug}.html` }
  }))
];

/* Two feathered copies of the hero photo. Inside the tree canopy only, they drift by a
   fraction of a degree — the silhouette and the building stay perfectly still. */
const heroLeaf = (variant) => pic('', 'hero-factory', {
  alt: '',
  sizes: '100vw',
  eager: true,
  cls: `hero__leaves hero__leaves--${variant}`
}).replace('<img ', '<img aria-hidden="true" ');

const home = page({
  title: 'Патефонка — арт-квартал в Коломне: афиша, резиденты, кемпинг',
  description: 'Арт-квартал «Патефонка» в Коломне: 200 лет шёлковой фабрики, мастерские, галерея, сцена и кемпинг. Афиша событий, резиденты, экскурсии и аренда пространств.',
  active: 'home', canonical: '', og: 'hero-factory',
  jsonLd: jsonld(homeJsonLd),
  body: `
<section class="hero">
  <div class="hero__media">
    ${pic('', 'hero-factory', { alt: 'Вечерний вид на исторические корпуса «Патефонки»', sizes: '100vw', eager: true })}
    ${heroLeaf('a')}
    ${heroLeaf('b')}
  </div>
  <div class="hero__shade"></div>
  <div class="container hero__in">
    <div class="hero__content">
      <h1 class="hero__title">${esc(T['hero.title'])} <br><em>${esc(T['hero.titleAccent'])}</em><span class="hero__dot">.</span></h1>
      <p class="hero__lead">${esc(T['hero.lead'])}</p>
      <div class="hero__actions">
        <a class="btn btn--brick" href="afisha.html">${esc(T['hero.ctaPrimary'])}</a>
        <a class="btn btn--ghost" href="contacts.html#how">${esc(T['hero.ctaSecondary'])}</a>
      </div>
    </div>
  </div>
</section>

<section class="facts" aria-label="«Патефонка» в цифрах">
  <div class="container">
    <div class="hero__stats facts__stats">
      ${content.stats.map((s) => `<div class="stat"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}
    </div>
  </div>
</section>

<section class="section section--events">
  <div class="container">
    ${sectionHead('Ближайшие события', T['events.lead'], 'afisha.html', 'Вся афиша')}
    <div class="agenda">
      ${agendaLead(sortedEvents[0])}
      <ol class="agenda__list" aria-label="Следующие события">
        ${sortedEvents.slice(1, 4).map((ev) => agendaRow(ev)).join('')}
      </ol>
    </div>
  </div>
</section>

<section class="section section--about">
  <div class="container about">
    <div class="about__media">
      <figure class="about__figure about__figure--tall">${pic('', 'sign', { alt: 'Вывеска «Патефонка» на чёрной стене', sizes: '(max-width: 900px) 100vw, 40vw' })}</figure>
      <figure class="about__figure about__figure--small">${pic('', 'courtyard', { alt: 'Двор фабрики с деревянными столами', sizes: '(max-width: 900px) 50vw, 20vw' })}</figure>
    </div>
    <div class="about__text">
      <h2 class="h2">${esc(T['about.title'])}</h2>
      <p class="about__lead">${esc(T['about.lead'])}</p>
      <p>${esc(T['about.p1'])}</p>
      <p>${esc(T['about.p2'])}</p>
      <blockquote class="quote">
        <p>${esc(T['about.quote'])}</p>
        <cite>${esc(T['about.quoteAuthor'])}</cite>
      </blockquote>
      <a class="link-arrow" href="about.html">Подробнее о кластере</a>
    </div>
  </div>
</section>

<section class="section section--residents">
  <div class="container">
    ${sectionHead('Кто живёт на «Патефонке»', T['residents.lead'], 'residents.html', 'Все резиденты')}
    <div class="resident-mosaic">
      ${residentFeature(content.residents[0])}
      <div class="resident-roll">
        ${content.residents.slice(1, 4).map((r) => residentRow(r)).join('')}
      </div>
    </div>
  </div>
</section>

<section class="section section--journal">
  <div class="container">
    ${sectionHead('Новости и истории', T['articles.lead'], 'articles.html', 'Все материалы')}
    <div class="journal-grid">
      ${articleCard(sortedArticles[0], '', true)}
      <div class="journal-side">${sortedArticles.slice(1, 3).map((a) => articleCard(a)).join('')}</div>
    </div>
  </div>
</section>

<section class="camping" id="camping">
  <div class="camping__media">${pic('', 'cabins', { alt: 'Разноцветные домики кемпинга', sizes: '(max-width: 1000px) 100vw, 55vw' })}</div>
  <div class="camping__body">
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>${esc(T['camping.kicker'])}</p>
    <h2 class="h2 h2--light">${esc(T['camping.title'])}</h2>
    <p class="camping__lead">${esc(T['camping.lead'])}</p>
    <div class="features">
      ${content.features.map((f) => `<div class="feature">${icon(f.icon, 'feature__icon')}<div><b>${esc(f.title)}</b><span>${esc(f.text)}</span></div></div>`).join('')}
    </div>
    <div class="camping__actions">
      <a class="btn btn--paper" href="contacts.html?topic=camping">${esc(T['camping.cta'])}</a>
      <a class="link-arrow link-arrow--light" href="about.html#camping">Подробнее о кемпинге</a>
    </div>
  </div>
</section>

<section class="rent" id="rent">
  <div class="rent__media">${pic('', 'festival', { alt: 'Фестиваль во дворе «Патефонки»', sizes: '100vw' })}</div>
  <div class="rent__shade"></div>
  <div class="container rent__in">
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>${esc(T['rent.kicker'])}</p>
    <h2 class="h2 h2--light">${esc(T['rent.title'])}</h2>
    <p class="rent__lead">${esc(T['rent.lead'])}</p>
    <div class="rent__actions">
      <a class="btn btn--brick" href="contacts.html?topic=rent">${esc(T['rent.cta'])}</a>
      <a class="btn btn--ghost" href="about.html#rent">Площадки и залы</a>
    </div>
  </div>
</section>

<section class="section section--contacts">
  <div class="container contacts-strip">
    <div>
      <p class="eyebrow"><span class="eyebrow__num">05</span>Контакты</p>
      <h2 class="h2">${esc(T['contacts.title'])}</h2>
      <p class="contacts-strip__lead">${esc(T['contacts.lead'])}</p>
    </div>
    <div class="contacts-strip__info">
      <a class="contact-line" href="${site.mapUrl}" target="_blank" rel="noopener">${icon('pin')}<span><b>${esc(site.address)}</b><small>Открыть в Яндекс Картах</small></span></a>
      <div class="contact-line">${icon('clock')}<span><b>${esc(site.hours)}</b><small>Вход на территорию свободный</small></span></div>
      <a class="contact-line" href="tel:${site.phone1Href}">${icon('phone')}<span><b>${esc(site.phone1)}</b><small>Администрация кластера</small></span></a>
      <a class="contact-line" href="tel:${site.phone2Href}">${icon('phone')}<span><b>${esc(site.phone2)}</b><small>Кемпинг и бронирования</small></span></a>
    </div>
  </div>
</section>`
});

/* ------------------------------ afisha ------------------------------ */

const afisha = page({
  p: '', title: 'Афиша событий — Патефонка, Коломна', description: 'Афиша арт-квартала «Патефонка»: концерты, экскурсии, ярмарки, мастер-классы и лекции в Коломне. Выбирайте событие и бронируйте.', active: 'afisha', canonical: 'afisha.html', og: 'festival',
  jsonLd: jsonld({ '@context': 'https://schema.org', '@type': 'ItemList', name: 'Афиша «Патефонки»', itemListElement: sortedEvents.map((ev, i) => ({ '@type': 'ListItem', position: i + 1, url: `${site.siteUrl}/events/${ev.slug}.html`, name: ev.title })) }),
  body: `
<section class="page-hero" data-word="АФИША">
  <div class="container">
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="index.html">Главная</a><span>/</span><span>Афиша</span></nav>
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>${esc(T['events.kicker'])}</p>
    <h1 class="page-title">Все <em>события</em></h1>
    <p class="page-lead">${esc(T['events.lead'])} Вход на территорию свободный, билеты нужны только на отдельные события.</p>
  </div>
</section>
<section class="section section--list">
  <div class="container">
    <div class="filters" data-filters>
      ${content.eventCategories.map((c) => {
        const n = c.slug === 'all' ? sortedEvents.length : sortedEvents.filter((e) => e.category === c.slug).length;
        return `<button class="filter${c.slug === 'all' ? ' is-active' : ''}" type="button" data-filter="${c.slug}">${esc(c.name)} <span>${n}</span></button>`;
      }).join('')}
    </div>
    <div class="list-meta"><p>Показано: <span data-count>${sortedEvents.length}</span></p><p>Ближайшие — сверху</p></div>
    <div class="events-grid events-grid--all" data-grid>${sortedEvents.map((ev) => eventCard(ev)).join('')}</div>
    <div class="empty" data-empty hidden><p>В этой категории пока нет событий.</p><button class="btn btn--outline" type="button" data-reset>Показать все</button></div>
  </div>
</section>
<section class="cta-band">
  <div class="container cta-band__in">
    <div><p class="eyebrow eyebrow--light">Своё событие</p><h2 class="h2 h2--light">Проведите его на «Патефонке»</h2></div>
    <a class="btn btn--paper" href="contacts.html?topic=rent">Оставить заявку ${icon('arrow')}</a>
  </div>
</section>`
});

/* ------------------------------ residents ------------------------------ */

const residentCats = ['Все', ...new Set(content.residents.map((r) => r.category))];
const residents = page({
  p: '', title: 'Резиденты — Патефонка, Коломна', description: 'Мастерские, производства, галереи и кофейни арт-квартала «Патефонка»: больше ста резидентов в историческом центре Коломны.', active: 'residents', canonical: 'residents.html', og: 'courtyard',
  body: `
<section class="page-hero" data-word="РЕЗИДЕНТЫ">
  <div class="container">
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="index.html">Главная</a><span>/</span><span>Резиденты</span></nav>
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>${esc(T['residents.kicker'])}</p>
    <h1 class="page-title">Кто здесь <em>работает</em></h1>
    <p class="page-lead">${esc(T['residents.lead'])} Восемь историй из ста — чтобы понять, чем живёт квартал.</p>
  </div>
</section>
<section class="section section--list">
  <div class="container">
    <div class="filters" data-filters>
      ${residentCats.map((c) => `<button class="filter${c === 'Все' ? ' is-active' : ''}" type="button" data-filter="${esc(c)}">${esc(c)} <span>${c === 'Все' ? content.residents.length : content.residents.filter((r) => r.category === c).length}</span></button>`).join('')}
    </div>
    <div class="residents-grid residents-grid--all" data-grid>${content.residents.map((r) => residentCard(r)).join('')}</div>
    <div class="empty" data-empty hidden><p>В этой категории пока никого нет.</p><button class="btn btn--outline" type="button" data-reset>Показать всех</button></div>
  </div>
</section>
<section class="resident-cta">
  <div class="container resident-cta__in">
    <div><p class="eyebrow">Свободные помещения</p><h2 class="h2">Стать резидентом</h2><p>Расскажите о проекте — покажем подходящие помещения и условия.</p></div>
    <a class="btn btn--brick" href="contacts.html?topic=resident">Подать заявку ${icon('arrow')}</a>
  </div>
</section>`
});

/* ------------------------------ journal ------------------------------ */

const types = ['Все', ...new Set(content.articles.map((a) => a.typeName))];
const articles = page({
  p: '', title: 'Журнал — новости и истории Патефонки', description: 'Новости арт-квартала, объявления для резидентов и материалы о Коломне: что посмотреть, как добраться и как устроена «Патефонка».', active: 'articles', canonical: 'articles.html', og: 'aerial-town',
  body: `
<section class="page-hero" data-word="ЖУРНАЛ">
  <div class="container">
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="index.html">Главная</a><span>/</span><span>Журнал</span></nav>
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>${esc(T['articles.kicker'])}</p>
    <h1 class="page-title">Новости и <em>истории</em></h1>
    <p class="page-lead">${esc(T['articles.lead'])}</p>
  </div>
</section>
<section class="section section--list">
  <div class="container">
    <div class="filters" data-filters>
      ${types.map((t) => `<button class="filter${t === 'Все' ? ' is-active' : ''}" type="button" data-filter="${esc(t)}">${esc(t)} <span>${t === 'Все' ? content.articles.length : content.articles.filter((a) => a.typeName === t).length}</span></button>`).join('')}
    </div>
    <div class="posts-grid" data-grid>${sortedArticles.map((a) => articleCard(a)).join('')}</div>
    <div class="empty" data-empty hidden><p>Здесь пока нет материалов.</p><button class="btn btn--outline" type="button" data-reset>Показать все</button></div>
  </div>
</section>`
});

/* ------------------------------ article pages ------------------------------ */

function prose(blocks, p) {
  return blocks.map((b) => {
    if (b.type === 'p') return `<p>${esc(b.text)}</p>`;
    if (b.type === 'h2') return `<h2>${esc(b.text)}</h2>`;
    if (b.type === 'quote') return `<blockquote><p>${esc(b.text)}</p>${b.author ? `<cite>${esc(b.author)}</cite>` : ''}</blockquote>`;
    if (b.type === 'list') return `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    if (b.type === 'figure') return `<figure>${pic(p, b.image, { alt: b.caption || '', sizes: '(max-width: 800px) 100vw, 760px' })}<figcaption>${esc(b.caption)}</figcaption></figure>`;
    return '';
  }).join('\n');
}

for (const a of sortedArticles) {
  const idx = sortedArticles.indexOf(a);
  const related = sortedArticles.filter((x) => x.slug !== a.slug).slice(0, 3);
  const jsonLd = jsonld({
    '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.excerpt,
    datePublished: a.publishedAt, dateModified: a.publishedAt, author: { '@type': 'Organization', name: a.author },
    publisher: { '@type': 'Organization', name: site.legalName }, image: absPic(a.cover),
    mainEntityOfPage: `${site.siteUrl}/articles/${a.slug}.html`
  });
  const html = page({
    p: '../', title: `${a.title} — Патефонка`, description: a.excerpt, active: 'articles', canonical: `articles/${a.slug}.html`, og: a.cover, jsonLd,
    body: `
<div class="progress" data-progress></div>
<article class="article">
  <div class="container article__head">
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="../index.html">Главная</a><span>/</span><a href="../articles.html">Журнал</a><span>/</span><span>${esc(a.typeName)}</span></nav>
    <h1 class="article__title">${esc(a.title)}</h1>
    <p class="article__lead">${esc(a.excerpt)}</p>
    <div class="article__meta">
      <span>${esc(a.author)}</span><span>·</span>
      <time datetime="${a.publishedAt}">${esc(fmtLongDate(a.publishedAt + 'T12:00:00+03:00'))}</time><span>·</span>
      <span>${esc(a.readingTime)} чтения</span>
    </div>
  </div>
  <div class="container">
    <figure class="article__cover">${pic('../', a.cover, { alt: a.coverAlt, sizes: '(max-width: 1200px) 100vw, 1200px', eager: true })}</figure>
  </div>
  <div class="container article__layout">
    <div class="prose">${prose(a.body, '../')}
      <div class="share">
        <span>Поделиться</span>
        <button type="button" data-share="copy">${icon('copy')} Скопировать ссылку</button>
        <a href="https://vk.com/share.php?url=${encodeURIComponent(site.siteUrl + '/articles/' + a.slug + '.html')}" target="_blank" rel="noopener">ВКонтакте</a>
        <a href="https://t.me/share/url?url=${encodeURIComponent(site.siteUrl + '/articles/' + a.slug + '.html')}" target="_blank" rel="noopener">Telegram</a>
      </div>
    </div>
    <aside class="article__aside">
      <p class="aside-title">Читайте также</p>
      ${related.map((r) => `<a class="mini-post" href="../articles/${r.slug}.html"><span>${esc(r.typeName)}</span><b>${esc(r.title)}</b></a>`).join('')}
      <div class="aside-card">
        <p class="eyebrow">Афиша</p>
        <p>События каждую неделю — от экскурсий до концертов.</p>
        <a class="link-arrow" href="../afisha.html">Смотреть афишу ${icon('arrow')}</a>
      </div>
    </aside>
  </div>
  <div class="container article__nav">
    ${idx > 0 ? `<a class="article__nav-link" href="../articles/${sortedArticles[idx - 1].slug}.html"><span>Предыдущий материал</span><b>${esc(sortedArticles[idx - 1].title)}</b></a>` : '<span></span>'}
    ${idx < sortedArticles.length - 1 ? `<a class="article__nav-link article__nav-link--next" href="../articles/${sortedArticles[idx + 1].slug}.html"><span>Следующий материал</span><b>${esc(sortedArticles[idx + 1].title)}</b></a>` : ''}
  </div>
</article>`
  });
  fs.writeFileSync(path.join(ROOT, 'articles', `${a.slug}.html`), html);
}

/* ------------------------------ event pages ------------------------------ */

for (const ev of sortedEvents) {
  const related = sortedEvents.filter((x) => x.slug !== ev.slug).slice(0, 3);
  const jsonLd = jsonld({
    '@context': 'https://schema.org', '@type': 'Event', name: ev.title, startDate: ev.startsAt, endDate: ev.endsAt,
    description: ev.excerpt, image: absPic(ev.image),
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: site.legalName, address: { '@type': 'PostalAddress', addressLocality: 'Коломна', streetAddress: 'ул. Уманская, 3Д', addressCountry: 'RU' } },
    offers: { '@type': 'Offer', price: ev.price.replace(/[^\d]/g, '') || undefined, priceCurrency: 'RUB', availability: 'https://schema.org/InStock', url: `${site.siteUrl}/events/${ev.slug}.html` }
  });
  const html = page({
    p: '../', title: `${ev.title} — ${fmtLongDate(ev.startsAt)}, Патефонка`, description: ev.excerpt, active: 'afisha', canonical: `events/${ev.slug}.html`, og: ev.image, jsonLd,
    body: `
<article class="event-page">
  <div class="container">
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="../index.html">Главная</a><span>/</span><a href="../afisha.html">Афиша</a><span>/</span><span>${esc(ev.categoryName)}</span></nav>
    <div class="event-page__head">
      <div>
        <h1 class="event-page__title">${esc(ev.title)}</h1>
        <p class="event-page__lead">${esc(ev.excerpt)}</p>
        <div class="event-page__meta">
          <span>${icon('pin')}${esc(ev.venue)}</span>
          <span>${icon('clock')}${fmtWeekdayDate(ev.startsAt)} · ${evTime(ev.startsAt)}</span>
        </div>
      </div>
      <div class="event-page__date"><b>${evDay(ev.startsAt)}</b><span>${evMonthFull(ev.startsAt)}</span><small>${evWeekday(ev.startsAt)}</small></div>
    </div>
  </div>
  <div class="container">
    <figure class="event-page__cover">${pic('../', ev.image, { alt: ev.imageAlt, sizes: '(max-width: 1200px) 100vw, 1200px', eager: true })}</figure>
  </div>
  <div class="container event-page__layout">
    <div class="event-page__body">
      <h2>О событии</h2>
      ${ev.body.map((par) => `<p>${esc(par)}</p>`).join('')}
      <h2>Что важно знать</h2>
      <ul class="check-list">${ev.details.map((d) => `<li>${icon('check')}<span><b>${esc(d.label)}:</b> ${esc(d.value)}</span></li>`).join('')}</ul>
      <p class="event-page__note">Билеты и бронирование — через администрацию кластера. Напишите нам или позвоните, мы подтвердим участие.</p>
    </div>
    <aside class="event-aside">
      <div class="ticket">
        <p class="ticket__kicker">${esc(ev.categoryName)}</p>
        <p class="ticket__date">${fmtLongDate(ev.startsAt)} · ${evWeekday(ev.startsAt)}</p>
        <p class="ticket__time">${evTime(ev.startsAt)}${ev.endsAt ? '–' + evTime(ev.endsAt) : ''}</p>
        <dl class="ticket__list">
          <div><dt>Место</dt><dd>${esc(ev.venue)}</dd></div>
          <div><dt>Адрес</dt><dd>${esc(site.addressShort)}</dd></div>
          <div><dt>Стоимость</dt><dd>${esc(ev.price)}</dd></div>
        </dl>
        <a class="btn btn--brick btn--full" href="../contacts.html?topic=event&event=${encodeURIComponent(ev.title)}">Забронировать ${icon('arrow')}</a>
        <p class="ticket__note">Оплата на месте или по ссылке от администратора. Бронь держим 24 часа.</p>
      </div>
      <a class="aside-map" href="${site.mapUrl}" target="_blank" rel="noopener">${icon('pin')} Как добраться <span>${icon('arrow')}</span></a>
    </aside>
  </div>
  <div class="container section">
${sectionHead('Похожие события', 'Ближайшие события кластера — выбирайте следующее.', '../afisha.html', 'Вся афиша')}
    <div class="events-grid">${related.map((x) => eventCard(x, '../')).join('')}</div>
  </div>
</article>`
  });
  fs.writeFileSync(path.join(ROOT, 'events', `${ev.slug}.html`), html);
}

/* ------------------------------ about ------------------------------ */

const about = page({
  p: '', title: 'О кластере — Патефонка, Коломна', description: 'История шёлковой фабрики, ставшей креативным кластером: 200 лет, 100+ резидентов, кемпинг, аренда пространств и события в Коломне.', active: 'about', canonical: 'about.html', og: 'sign',
  jsonLd: jsonld({ '@context': 'https://schema.org', '@type': 'AboutPage', name: 'О кластере «Патефонка»', description: 'История и устройство арт-квартала «Патефонка» в Коломне.' }),
  body: `
<section class="page-hero page-hero--about" data-word="ПАТЕФОНКА">
  <div class="container">
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="index.html">Главная</a><span>/</span><span>О кластере</span></nav>
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>${esc(T['about.kicker'])}</p>
    <h1 class="page-title">Город внутри <em>города</em></h1>
    <p class="page-lead">${esc(T['about.lead'])}</p>
  </div>
</section>

<section class="section">
  <div class="container about about--page">
    <div class="about__media">
      <figure class="about__figure about__figure--tall">${pic('', 'hero-factory', { alt: 'Исторические корпуса фабрики вечером', sizes: '(max-width: 900px) 100vw, 45vw' })}</figure>
      <figure class="about__figure about__figure--small">${pic('', 'lawn', { alt: 'Прогулка у кирпичного корпуса', sizes: '(max-width: 900px) 50vw, 20vw' })}</figure>
      <span class="about__stamp">100+<br><small>резидентов</small></span>
    </div>
    <div class="about__text">
      <p class="eyebrow"><span class="eyebrow__num">01</span>Что это</p>
      <h2 class="h2">Фабрика, которая не остановилась</h2>
      <p>${esc(T['about.p1'])}</p>
      <p>${esc(T['about.p2'])}</p>
      <p>Сегодня «Патефонка» — это мастерские и небольшие производства, галерея, лекторий, кофейни, кемпинг и событийная программа. Территория открыта каждый день, вход свободный.</p>
      <blockquote class="quote"><p>${esc(T['about.quote'])}</p><cite>${esc(T['about.quoteAuthor'])}</cite></blockquote>
    </div>
  </div>
</section>

<section class="stats-band">
  <div class="container stats-band__in">
    ${content.stats.map((s) => `<div class="stat stat--dark"><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}
  </div>
</section>

<section class="section">
  <div class="container">
${sectionHead('Двести лет в одном квартале', 'Мы не восстанавливаем музей — мы продолжаем историю места, сохраняя его материал и масштаб.', '', '')}
    <div class="timeline">
      ${content.timeline.map((t) => `<div class="timeline__row"><span class="timeline__year">${esc(t.year)}</span><div class="timeline__body"><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></div></div>`).join('')}
    </div>
  </div>
</section>

<section class="section section--map">
  <div class="container map-block">
    <div>
      <p class="eyebrow"><span class="eyebrow__num">03</span>Территория</p>
      <h2 class="h2">Как устроено <em>пространство</em></h2>
      <p>Корпуса, дворы, сцена, галерея и кемпинг — всё в пешей доступности. Схема поможет сориентироваться на месте.</p>
      <ul class="check-list">
        <li>${icon('check')}<span><b>Главный двор</b> — ярмарки, концерты, вход на территорию</li>
        <li>${icon('check')}<span><b>Корпуса</b> — мастерские и резиденты</li>
        <li>${icon('check')}<span><b>Котельная</b> — галерея и камерная сцена</li>
        <li>${icon('check')}<span><b>Кемпинг</b> — домики и питчи для автодомов</li>
      </ul>
      <a class="link-arrow" href="${site.mapUrl}" target="_blank" rel="noopener">Открыть на карте ${icon('arrow')}</a>
    </div>
    <figure class="map-block__figure">
      <button class="map-open" type="button" data-map-open aria-haspopup="dialog" aria-controls="mapViewer" aria-label="Открыть схему территории крупно">
        ${pic('', 'map', { alt: 'Схема территории арт-квартала «Патефонка»', sizes: '(max-width: 900px) 100vw, 55vw' })}
        <span class="map-open__hint" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="m15.5 15.5 4.5 4.5M10.5 7.5v6M7.5 10.5h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>Увеличить</span>
      </button>
      <figcaption>Схема территории. Нажмите на изображение, чтобы увеличить. Актуальную версию уточняйте у администрации.</figcaption>
    </figure>
  </div>
</section>

<section class="camping camping--page" id="camping">
  <div class="camping__media">${pic('', 'campground', { alt: 'Автодома на площадке кемпинга', sizes: '(max-width: 1000px) 100vw, 55vw' })}</div>
  <div class="camping__body">
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>${esc(T['camping.kicker'])}</p>
    <h2 class="h2 h2--light">${esc(T['camping.title'])}</h2>
    <p class="camping__lead">${esc(T['camping.lead'])}</p>
    <div class="features">
      ${content.features.map((f) => `<div class="feature">${icon(f.icon, 'feature__icon')}<div><b>${esc(f.title)}</b><span>${esc(f.text)}</span></div></div>`).join('')}
    </div>
    <div class="camping__actions"><a class="btn btn--paper" href="contacts.html?topic=camping">${esc(T['camping.cta'])} ${icon('arrow')}</a></div>
  </div>
</section>

<section class="section" id="rent">
  <div class="container">
${sectionHead('Пространства для события', T['rent.lead'], 'contacts.html?topic=rent', 'Оставить заявку')}
    <div class="rent-grid">
      <div class="rent-card"><span>01</span><h3>Галерея «Котельная»</h3><p>Кирпичные стены, высокий потолок, естественный свет. Выставки, презентации, камерные концерты.</p><b>до 120 человек</b></div>
      <div class="rent-card"><span>02</span><h3>Лекторий</h3><p>Проектор, экран, звук и 80 мест. Лекции, кинопоказы, конференции и съёмки.</p><b>до 80 человек</b></div>
      <div class="rent-card"><span>03</span><h3>Главный двор</h3><p>Открытая площадка для ярмарок, фестивалей и корпоративных мероприятий.</p><b>до 300 человек</b></div>
      <div class="rent-card"><span>04</span><h3>Цеха и мастерские</h3><p>Помещения от 15 до 120 м² для мастер-классов, производств и студий.</p><b>от 15 м²</b></div>
    </div>
    <p class="rent-note">Помогаем организовать мероприятие под ключ: от мастер-класса до фестиваля. Напишите на <a href="mailto:${site.email}">${site.email}</a> или оставьте заявку в форме.</p>
  </div>
</section>`
});

/* ------------------------------ contacts ------------------------------ */

const faq = content.faq.map((f, i) => `<details class="faq"${i === 0 ? ' open' : ''}><summary>${esc(f.q)}<span class="faq__icon">${icon('plus')}</span></summary><div class="faq__body"><p>${esc(f.a)}</p></div></details>`).join('');

const contacts = page({
  p: '', title: 'Контакты и как добраться — Патефонка, Коломна', description: 'Арт-квартал «Патефонка»: Коломна, ул. Уманская, 3Д. Часы работы, телефоны, форма заявки и три маршрута из Москвы.', active: 'contacts', canonical: 'contacts.html', og: 'courtyard',
  jsonLd: jsonld({ '@context': 'https://schema.org', '@type': 'ContactPage', name: 'Контакты «Патефонки»', mainEntity: { '@type': 'Organization', name: site.legalName, telephone: site.phone1, email: site.email, address: { '@type': 'PostalAddress', addressLocality: 'Коломна', streetAddress: 'ул. Уманская, 3Д', addressCountry: 'RU' } } }),
  body: `
<section class="page-hero" data-word="КОНТАКТЫ">
  <div class="container">
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="index.html">Главная</a><span>/</span><span>Контакты</span></nav>
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>${esc(T['contacts.kicker'])}</p>
    <h1 class="page-title">Приезжайте <em>в гости</em></h1>
    <p class="page-lead">${esc(T['contacts.lead'])}</p>
  </div>
</section>

<section class="section">
  <div class="container contact-grid">
    <div class="contact-info">
      <p class="eyebrow"><span class="eyebrow__num">01</span>Адрес и связь</p>
      <h2 class="h2">Найти нас <em>просто</em></h2>
      <a class="contact-line contact-line--big" href="${site.mapUrl}" target="_blank" rel="noopener">${icon('pin')}<span><b>${esc(site.address)}</b><small>Открыть в Яндекс Картах</small></span></a>
      <div class="contact-line contact-line--big">${icon('clock')}<span><b>${esc(site.hours)}</b><small>Вход на территорию свободный</small></span></div>
      <a class="contact-line contact-line--big" href="tel:${site.phone1Href}">${icon('phone')}<span><b>${esc(site.phone1)}</b><small>Администрация кластера</small></span></a>
      <a class="contact-line contact-line--big" href="tel:${site.phone2Href}">${icon('phone')}<span><b>${esc(site.phone2)}</b><small>Кемпинг и бронирования</small></span></a>
      <a class="contact-line contact-line--big" href="mailto:${site.email}">${icon('mail')}<span><b>${esc(site.email)}</b><small>Общие вопросы и заявки</small></span></a>
      <div class="contact-note">
        <p><b>Для СМИ и партнёров.</b> Пишите на почту с темой «Партнёрство» — отвечаем в течение рабочего дня.</p>
      </div>
    </div>
    <div class="form-card" id="form">
      <p class="eyebrow">Заявка</p>
      <h2 class="h2">Напишите нам</h2>
      <p class="form-card__lead">Экскурсия, кемпинг, аренда площадки или резидентство — выберите тему и оставьте контакты.</p>
      <form class="form" data-form="lead" action="${site.formspreeEndpoint}" method="POST" novalidate>
        <input type="hidden" name="_subject" value="Заявка с сайта «Патефонка»">
        <input type="hidden" name="page" value="contacts">
        <div class="field field--full"><label for="topic">Тема</label><select id="topic" name="topic"><option value="excursion">Экскурсия</option><option value="camping">Кемпинг</option><option value="rent">Аренда площадки</option><option value="resident">Резидентство</option><option value="other">Другое</option></select></div>
        <div class="field"><label for="name">Имя *</label><input id="name" name="name" type="text" autocomplete="name" required placeholder="Как к вам обращаться"></div>
        <div class="field"><label for="phone">Телефон *</label><input id="phone" name="phone" type="tel" autocomplete="tel" required placeholder="+7 (___) ___-__-__"></div>
        <div class="field field--full"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" placeholder="name@example.ru"></div>
        <div class="field field--full"><label for="message">Сообщение *</label><textarea id="message" name="message" rows="5" required placeholder="Дата, количество гостей, что хотите организовать"></textarea></div>
        <label class="checkbox field--full"><input type="checkbox" name="consent" required><span>Согласен с <a href="legal/privacy.html" target="_blank">политикой конфиденциальности</a> и обработкой персональных данных</span></label>
        <input type="text" name="_gotcha" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button class="btn btn--brick btn--full" type="submit">Отправить заявку ${icon('arrow')}</button>
        <p class="form__note" data-form-note>Нажимая «Отправить», вы соглашаетесь на обработку персональных данных. В прототипе форма работает в демо-режиме.</p>
        <div class="form__status" data-form-status role="status" aria-live="polite"></div>
      </form>
    </div>
  </div>
</section>

<section class="section section--how" id="how">
  <div class="container">
${sectionHead('Три маршрута из Москвы', 'Электричка, машина или автобус — до Коломны можно добраться за 1,5–2,5 часа.', 'articles/kak-dobratsya.html', 'Подробный гид')}
    <div class="route-grid">
      <div class="route-card"><span class="route-card__num">01</span><h3>Электричка</h3><p>С Казанского вокзала до станции «Коломна» — около 1 ч 50 мин. Далее 15–20 минут пешком или 5 минут на такси.</p><b>~2 часа</b></div>
      <div class="route-card"><span class="route-card__num">02</span><h3>На машине</h3><p>По Новорязанскому шоссе (М5) — около 100 км. На территории есть парковка, для автодомов — 45 питчей.</p><b>1,5–2,5 часа</b></div>
      <div class="route-card"><span class="route-card__num">03</span><h3>Автобус</h3><p>От автовокзала «Котельники» до Коломны — около 1,5 часа. Автобусы каждые 20–30 минут.</p><b>~1,5 часа</b></div>
    </div>
  </div>
</section>

<section class="section section--faq">
  <div class="container faq-layout">
    <div>
      <p class="eyebrow"><span class="eyebrow__num">03</span>Вопросы</p>
      <h2 class="h2">Частые <em>вопросы</em></h2>
      <p class="faq-layout__lead">Не нашли ответ? Позвоните или напишите — мы на связи каждый день.</p>
      <a class="btn btn--outline" href="tel:${site.phone1Href}">${icon('phone')} ${esc(site.phone1)}</a>
    </div>
    <div class="faq-list">${faq}</div>
  </div>
</section>`
});

/* ------------------------------ privacy ------------------------------ */

const privacy = page({
  p: '../', title: 'Политика конфиденциальности — Патефонка', description: 'Политика обработки персональных данных арт-квартала «Патефонка». Шаблон для продакшена, требует юридической проверки.', active: '', canonical: 'legal/privacy.html', og: 'sign',
  body: `
<section class="page-hero page-hero--small" data-word="LEGAL">
  <div class="container">
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="../index.html">Главная</a><span>/</span><span>Политика конфиденциальности</span></nav>
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>Документы</p>
    <h1 class="page-title page-title--sm">Политика <em>конфиденциальности</em></h1>
    <p class="page-lead">Шаблон для продакшена. Перед публикацией проверьте документ с юристом и укажите реальные данные оператора.</p>
  </div>
</section>
<section class="section">
  <div class="container prose prose--legal">
    <p class="legal-note">Это демонстрационный текст. Он не является юридической консультацией и не готов к публикации без проверки. Оператор: [ООО «…», ИНН …, адрес …].</p>
    <h2>1. Общие положения</h2>
    <p>Настоящая политика описывает порядок обработки персональных данных посетителей сайта арт-квартала «Патефонка» (далее — Сайт). Политика составлена в соответствии с Федеральным законом от 27.07.2006 № 152-ФЗ «О персональных данных».</p>
    <p>Оператор: [наименование юридического лица], адрес: [адрес], email: [email]. Оператор обрабатывает персональные данные для обработки заявок, бронирования, обратной связи и исполнения договоров.</p>
    <h2>2. Какие данные мы собираем</h2>
    <ul><li>имя, телефон, email, указанные в форме;</li><li>содержание сообщения и тема обращения;</li><li>технические данные: IP-адрес, cookies, сведения о браузере и устройстве;</li><li>обезличенная статистика посещений (Яндекс Метрика).</li></ul>
    <h2>3. Зачем мы их обрабатываем</h2>
    <ul><li>ответ на обращение и обработка заявки;</li><li>бронирование экскурсий, кемпинга и площадок;</li><li>улучшение работы Сайта и качества сервиса;</li><li>исполнение требований законодательства.</li></ul>
    <h2>4. Правовые основания</h2>
    <p>Обработка осуществляется на основании согласия субъекта персональных данных, выраженного при отправке формы, а также в целях исполнения договора, стороной которого является субъект.</p>
    <h2>5. Сроки и передача</h2>
    <p>Данные хранятся не дольше, чем это необходимо для целей обработки, и уничтожаются по достижении целей или отзыве согласия. Данные могут передаваться подрядчикам, обеспечивающим работу Сайта и связь с клиентами, на условиях конфиденциальности. Трансграничная передача не осуществляется без отдельного согласия.</p>
    <h2>6. Cookies</h2>
    <p>Сайт использует cookies для корректной работы интерфейса и статистики. Вы можете отключить cookies в настройках браузера; часть функций при этом может работать некорректно.</p>
    <h2>7. Права субъекта</h2>
    <p>Вы вправе запросить сведения об обработке, потребовать уточнения, блокирования или уничтожения данных, отозвать согласие. Для этого напишите на <a href="mailto:${site.email}">${site.email}</a>.</p>
    <h2>8. Изменения</h2>
    <p>Оператор вправе изменять политику. Актуальная версия публикуется на этой странице. Дата последнего обновления: 11 декабря 2026 года.</p>
    <p><a class="link-arrow" href="../contacts.html">Вернуться к контактам ${icon('arrow')}</a></p>
  </div>
</section>`
});

/* ------------------------------ 404 ------------------------------ */

const notFound = page({
  p: '', title: '404 — страница не найдена | Патефонка', description: 'Такой страницы нет. Вернитесь на главную или посмотрите афишу событий «Патефонки».',
  body: `
<section class="notfound">
  <div class="container notfound__in">
    <p class="eyebrow eyebrow--light"><span class="eyebrow__line"></span>404</p>
    <h1 class="notfound__title">Кажется, эта страница <br><em>уехала в автодом</em></h1>
    <p class="notfound__lead">Но мы знаем, где её искать: на главной, в афише или в журнале.</p>
    <div class="notfound__actions">
      <a class="btn btn--brick" href="index.html">На главную ${icon('arrow')}</a>
      <a class="btn btn--ghost" href="afisha.html">Смотреть афишу</a>
    </div>
  </div>
</section>`
});

/* ------------------------------ write ------------------------------ */

const files = {
  'index.html': home,
  'afisha.html': afisha,
  'residents.html': residents,
  'articles.html': articles,
  'about.html': about,
  'contacts.html': contacts,
  '404.html': notFound,
  'legal/privacy.html': privacy
};
for (const [name, html] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(path.join(ROOT, name)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, name), html);
}

const urls = [
  '', 'afisha.html', 'residents.html', 'articles.html', 'about.html', 'contacts.html',
  ...sortedEvents.map((e) => `events/${e.slug}.html`),
  ...sortedArticles.map((a) => `articles/${a.slug}.html`)
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${site.siteUrl}/${u}</loc></url>`).join('\n')}
</urlset>`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);

const robots = NOINDEX
  ? `# Phase 1 prototype: keep search engines away from the demo site.\n# Flip to the Phase 2 robots.txt before the production launch.\nUser-agent: *\nDisallow: /\n`
  : `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: ${site.siteUrl}/sitemap.xml\n`;
fs.writeFileSync(path.join(ROOT, 'robots.txt'), robots);

fs.writeFileSync(path.join(ROOT, 'CNAME.example'), 'test.patefonka.rf\n');
fs.writeFileSync(path.join(ROOT, 'admin/robots.txt'), 'User-agent: *\nDisallow: /\n');
fs.writeFileSync(path.join(ROOT, '.nojekyll'), '');
fs.writeFileSync(path.join(ROOT, 'README.md'), buildReadme());

function buildReadme() {
  return `# «Патефонка» — Фаза 1 (GitHub Pages)

Статический прототип: 8 основных страниц, 8 событий, 8 резидентов, 6 материалов и демо-админка.

## Локальный запуск

\`\`\`bash
npx serve .          # или: python -m http.server 8080
\`\`\`

Откройте \`http://localhost:8080\`. Админка — \`/admin/\` (демо, без реальной аутентификации).

## Сборка страниц

Весь HTML уже сгенерирован. После правки \`content.json\` или \`tools/build.mjs\`:

\`\`\`bash
node tools/build.mjs
\`\`\`

Генератор не нужен на GitHub Pages: на хостинг уходят готовые файлы.

## Оформление и анимация

- Герой главной — фотография двора с двумя мягкими масками кроны справа: 
  \`assets/img/hero-leaves-a.png\` и \`hero-leaves-b.png\`. CSS-анимации
  \`canopy-sway-a\` / \`canopy-sway-b\` в \`assets/css/style.css\` чуть покачивают
  только листву; фон и здания остаются неподвижны.
- \`assets/js/main.js\` ставит анимацию на паузу, когда герой ушёл за пределы
  экрана или вкладка скрыта. При \`prefers-reduced-motion: reduce\` слои листвы
  не показываются и не анимируются.
- Маски вырезаны из того же кадра \`hero-factory.jpg\` (911×500) и совпадают с ним
  пиксель в пиксель. Если меняете фотографию героя на другую по композиции,
  перегенерируйте обе маски под новый кадр; для простой замены на кадр той же
  композиции достаточно сохранить пропорции и положение дерева.
- Редакционный проход по мотивам Taste Skill: один герой и одна мысль в первом
  экране, показатели вынесены на бумажную полосу под фото, афиша собрана как
  ведущее событие + три строки, резиденты — как крупная карточка + индекс.

## Публикация

См. \`../docs/DEPLOY-GITHUB-PAGES.md\`. Коротко:

1. Создайте публичный репозиторий и загрузите **содержимое** этой папки.
2. Settings → Pages → Deploy from a branch → \`main\` → \`/ (root)\`.
3. URL: \`https://<user>.github.io/<repo>/\`.
4. Домен \`test.patefonka.rf\`: скопируйте \`CNAME.example\` в \`CNAME\` и настройте DNS.
5. Не переключайте apex \`patefonka.rf\` с Tilda, пока продакшен не готов.

## Важно

- \`noindex\` включён: прототип не конкурирует с живым сайтом в поиске.
- Относительные пути: сайт работает и в подпапке GitHub Pages, и на своём домене.
- Формы: замените \`site.formspreeEndpoint\` в \`content.json\`. Пока endpoint пуст, отправка показывает демо-сообщение.
- E-mail \`info@patefonka.rf\` и ссылки на соцсети — заглушки. Замените их в \`content.json\` (\`site.email\`, \`site.vk\`, \`site.telegram\`).
- Фото: оптимизированы в \`assets/img\`, исходники в поставку не входят. Источники и порядок замены — \`CREDITS.md\`.
`;
}

console.log('Built:', Object.keys(files).length, 'pages +', sortedEvents.length, 'events +', sortedArticles.length, 'articles');
console.log('Open:', path.join(ROOT, 'index.html'));
