// The same theme code, at the top of landing.js, store.js and legal.js
const THEME_KEY = 'company-theme';
const themeButton = document.querySelector('#theme-toggle');

// Puts the theme on the page and tells screen readers the button state
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute('aria-pressed', theme === 'dark');
}

const savedTheme = localStorage.getItem(THEME_KEY);
const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
applyTheme(savedTheme ?? (systemPrefersDark ? 'dark' : 'light'));

themeButton.addEventListener('click', () => {
  const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(nextTheme);
  localStorage.setItem(THEME_KEY, nextTheme);
  console.log('[theme]', nextTheme);
});

// The same menu and progress code, in landing.js, store.js and legal.js
// ---------- Mobile menu: under 768px the links hide behind the ☰ button ----------
const siteHeader = document.querySelector('.site-header');
const menuButton = document.querySelector('#menu-toggle');
const wideScreen = window.matchMedia('(min-width: 768px)');

function setMenuOpen(isOpen) {
  siteHeader.classList.toggle('is-menu-open', isOpen);
  menuButton.setAttribute('aria-expanded', isOpen);
}

menuButton.addEventListener('click', () => {
  setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true');
});

// Picking a link closes the menu (on the landing page the links jump down the same page)
document.querySelector('#main-nav').addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenuOpen(false);
});

// Escape closes the menu and gives the focus back to the ☰ button
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && siteHeader.classList.contains('is-menu-open')) {
    setMenuOpen(false);
    menuButton.focus();
  }
});

// A click anywhere outside the header closes it too
document.addEventListener('click', (event) => {
  if (!siteHeader.contains(event.target)) setMenuOpen(false);
});

// Turning a tablet sideways (or widening the window) shows the normal links, so the menu resets
wideScreen.addEventListener('change', () => setMenuOpen(false));

// ---------- Scroll progress: the bar at the top grows as the page is read ----------
const progressBar = document.querySelector('.scroll-progress');
const backdrop = document.querySelector('.backdrop');
let progressFrame = 0;

function updateProgress() {
  progressFrame = 0;
  const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
  const progress = scrollableHeight > 0 ? Math.min(window.scrollY / scrollableHeight, 1) : 0;
  progressBar.style.transform = `scaleX(${progress})`;
  // The background glows read this to move at different speeds (see .backdrop-layer).
  // It is set on .backdrop, not on <html>: a variable on <html> is inherited by every
  // element, so the browser would re-check the styles of the whole page on every scroll
  backdrop.style.setProperty('--scroll-progress', progress.toFixed(4));
}

// Scroll events can fire several times per frame: draw at most once per frame
window.addEventListener('scroll', () => {
  if (!progressFrame) progressFrame = requestAnimationFrame(updateProgress);
}, { passive: true });
// The page gets longer when content loads (the store products), so we watch its size too
new ResizeObserver(updateProgress).observe(document.body);
updateProgress();

// In landing.js and legal.js, under the theme code
const LANGUAGE_KEY = 'company-language';
const languageButton = document.querySelector('#language-toggle');

function applyLanguage(language) {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  localStorage.setItem(LANGUAGE_KEY, language);
}

applyLanguage(localStorage.getItem(LANGUAGE_KEY) ?? 'en');

languageButton.addEventListener('click', () => {
  applyLanguage(document.documentElement.lang === 'ar' ? 'en' : 'ar');
  console.log('[language]', document.documentElement.lang);
});

// ---------- The hero image's alt text follows the language ----------
// An alt attribute cannot hold two <span>s, so the two texts live in
// data-alt-en and data-alt-ar, and we copy the right one into alt.
const heroImage = document.querySelector('.hero-image');

function updateHeroAlt() {
  const isArabic = document.documentElement.lang === 'ar';
  heroImage.alt = isArabic ? heroImage.dataset.altAr : heroImage.dataset.altEn;
}

updateHeroAlt();
languageButton.addEventListener('click', updateHeroAlt);

// ---------- Headroom header ----------
// js/landing.js: compare where we are now with where we were
const header = document.querySelector('.site-header');
let lastScrollY = window.scrollY;
const SCROLL_TOLERANCE = 8;   // px: smaller movements (a trackpad wobble) change nothing

window.addEventListener('scroll', () => {
  const distance = window.scrollY - lastScrollY;
  if (Math.abs(distance) < SCROLL_TOLERANCE) return;
  const isScrollingDown = distance > 0;
  const isNearTop = window.scrollY < 80;
  header.classList.toggle('is-hidden', isScrollingDown && !isNearTop);
  lastScrollY = window.scrollY;
}, { passive: true });

// ---------- Scroll animations: each section appears once ----------
// threshold 0.2 = at least 20% of the section is on screen.
// No section is taller than 5 screens, so every one of them can reach 20%.
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('is-visible');
    console.log('[reveal]', entry.target.id);
    revealObserver.unobserve(entry.target);   // once only: stop watching it
  });
}, { threshold: 0.2 });

document.querySelectorAll('.reveal').forEach((section) => revealObserver.observe(section));

// ---------- Unavailable projects: a tap shows the tooltip ----------
// Hover and keyboard focus are handled in CSS. Phones have no hover,
// so a tap (a click) adds .show-tooltip for a moment.
const TOOLTIP_VISIBLE_MS = 1500;
const unavailableCards = document.querySelectorAll('.is-unavailable');

unavailableCards.forEach((card) => {
  let hideTimer;

  card.addEventListener('click', () => {
    // There is no link inside, so nothing opens: we only explain why
    card.classList.add('show-tooltip');
    console.log('[project]', card.id, 'is unavailable');

    // Start the countdown again if the card is tapped twice
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      card.classList.remove('show-tooltip');
    }, TOOLTIP_VISIBLE_MS);
  });
});

// A tap anywhere else hides an open tooltip straight away
document.addEventListener('click', (event) => {
  unavailableCards.forEach((card) => {
    if (!card.contains(event.target)) {
      card.classList.remove('show-tooltip');
    }
  });
});
