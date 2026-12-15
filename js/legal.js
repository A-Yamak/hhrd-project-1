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

// ---------- Tabs: the address decides which tab is open ----------
const TAB_NAMES = ['privacy', 'terms'];
const tabs = document.querySelectorAll('[role="tab"]');

// Opens one tab and hides the other panel. Any unknown name opens Privacy.
function openTab(name) {
  const tabName = TAB_NAMES.includes(name) ? name : 'privacy';
  tabs.forEach((tab) => {
    const isOpen = tab.dataset.tab === tabName;
    tab.setAttribute('aria-selected', isOpen);
    document.getElementById(tab.dataset.tab).hidden = !isOpen;
  });
  console.log('[tabs]', tabName);
}

// The panels have the ids privacy and terms, so the browser jumps down to the open panel
// and the tabs end up hidden under the sticky header. Going back to the top keeps them in view.
function showTabs() {
  window.scrollTo(0, 0);
  // The jump also focuses the panel (it has tabindex="0"), which draws a focus ring around
  // the whole text for mouse users. We drop that focus; the next Tab still starts from the panel.
  if (document.activeElement?.getAttribute('role') === 'tabpanel') {
    document.activeElement.blur();
  }
}

// A click only changes the address. The hashchange listener below then opens the tab.
tabs.forEach((tab) => tab.addEventListener('click', () => {
  location.hash = tab.dataset.tab;
  // Changing the address moves the focus away from the tab, so we put it back for keyboard users
  tab.focus();
}));

// Keyboard: Tab reaches both tabs, and Enter and Space work because the tabs are real buttons.
// The arrow keys move to the next or previous tab, and Home and End jump to the first and last.
tabs.forEach((tab, index) => {
  tab.addEventListener('keydown', (event) => {
    // In Arabic the tabs are mirrored, so the next tab is on the left
    const isRightToLeft = document.documentElement.dir === 'rtl';
    const nextKey = isRightToLeft ? 'ArrowLeft' : 'ArrowRight';
    const previousKey = isRightToLeft ? 'ArrowRight' : 'ArrowLeft';
    const lastIndex = tabs.length - 1;
    let newIndex;

    if (event.key === nextKey) {
      newIndex = index === lastIndex ? 0 : index + 1;
    } else if (event.key === previousKey) {
      newIndex = index === 0 ? lastIndex : index - 1;
    } else if (event.key === 'Home') {
      newIndex = 0;
    } else if (event.key === 'End') {
      newIndex = lastIndex;
    } else {
      return; // Any other key keeps its normal job (Tab, Enter, Space…)
    }

    event.preventDefault(); // Stops the arrow keys from scrolling the page
    // Moving to a tab opens it, exactly like clicking it
    tabs[newIndex].click();
  });
});

// Every change of the address (a tab, a footer link, the Back button) opens the matching tab
window.addEventListener('hashchange', () => {
  openTab(location.hash.slice(1));
  showTabs();
});

openTab(location.hash.slice(1));

// The browser jumps to #terms after the page has loaded, so we go back up once loading is done.
// Only when the address names a tab: a plain reload keeps the reader's place.
window.addEventListener('load', () => {
  if (TAB_NAMES.includes(location.hash.slice(1))) showTabs();
});
