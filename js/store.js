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

// When the theme changes on another page (the home page's live preview of this store),
// follow it, so the preview never shows the opposite theme.
window.addEventListener('storage', (event) => {
  if (event.key === THEME_KEY && event.newValue) applyTheme(event.newValue);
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

// =========================================================
// js/store.js: the e-store
// fetch once → state → filter → search → sort → page → render() → cards
// =========================================================

// ---------- 1. Constants ----------
const API_URL = 'https://fakestoreapi.com';
// Products per page: the grid shows 8; list rows are tall, so the list shows 4 (more pages)
const PAGE_SIZE = { grid: 8, list: 4 };
const SEARCH_DEBOUNCE_MS = 300;    // wait this long after the last key before searching
const LOADING_DELAY_MS = 500;      // the API is fast: wait a little so the skeletons can be seen
const ADDED_FEEDBACK_MS = 1000;    // how long "Added ✓" stays on the button
const FLY_DURATION_MS = 750;       // how long the product picture takes to fly into the cart
const REMOVE_DURATION_MS = 450;    // how long a removed cart line takes to slide out and fold away
const CART_KEY = 'company-cart';
const VIEW_KEY = 'company-view';

// ---------- 2. State: everything the page needs to draw itself ----------
const state = {
  products: [],
  categories: [],
  status: 'loading',   // 'loading', 'success' or 'error'
  search: '',
  category: 'all',
  sort: 'default',
  page: 1,
  view: 'grid',        // 'grid' or 'list'
};

// How many products fit on one page in the current view
function getPageSize() {
  return PAGE_SIZE[state.view];
}

// ---------- 3. DOM references ----------
const productGrid = document.querySelector('#products');
const searchInput = document.querySelector('#search');
const categorySelect = document.querySelector('#category');
const categoryField = document.querySelector('#category-field');
const sortSelect = document.querySelector('#sort');
const gridButton = document.querySelector('#grid-view');
const listButton = document.querySelector('#list-view');
const resultsSummary = document.querySelector('#results-summary');
const paginationNav = document.querySelector('#pagination');
const storeStatus = document.querySelector('#store-status');

const cartButton = document.querySelector('#cart-button');
const cartCount = document.querySelector('#cart-count');
const productDialog = document.querySelector('#product-dialog');
const productDialogTitle = document.querySelector('#product-dialog-title');
const productDialogBody = document.querySelector('#product-dialog-body');
const cartDialog = document.querySelector('#cart-dialog');
const cartDialogBody = document.querySelector('#cart-dialog-body');
const cartSummary = document.querySelector('#cart-summary');
const cartTotal = document.querySelector('#cart-total');
const confirmDialog = document.querySelector('#confirm-dialog');
const confirmImage = document.querySelector('#confirm-image');
const confirmProductTitle = document.querySelector('#confirm-product-title');
const confirmProductMeta = document.querySelector('#confirm-product-meta');

// ---------- 4. Small helpers ----------
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function formatPrice(price) {
  return `$${price.toFixed(2)}`;
}

// "men's clothing" → "Men's clothing" (only for what we show; the value stays the same)
function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function findProduct(productId) {
  return state.products.find((product) => product.id === productId);
}

// Builds an element with a class and some text in one go (always textContent, never HTML)
function makeElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// "1 item", "3 items"
function countItems(quantity) {
  return `${quantity} ${quantity === 1 ? 'item' : 'items'}`;
}

// Tells screen readers what just happened
function announce(message) {
  storeStatus.textContent = message;
}

// ---------- 5. Loading the data (once) ----------

// Fetches one URL and returns its JSON. A 404 or 500 does not throw by itself, so we check response.ok
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// Gets the products and the categories once each, then draws the page
async function loadStore() {
  state.status = 'loading';
  showSkeletons(8);
  setCategoryLoading(true);
  productGrid.setAttribute('aria-busy', 'true');
  resultsSummary.textContent = 'Loading products…';
  paginationNav.replaceChildren();
  console.log('[store] ⏳ loading started');

  try {
    // Both requests start together; each one is made exactly once
    const [products, categories] = await Promise.all([
      fetchJson(`${API_URL}/products`),
      fetchJson(`${API_URL}/products/categories`),
    ]);
    state.products = products;
    state.categories = categories;
    console.log('[store] 📦 data arrived, waiting', LOADING_DELAY_MS, 'ms');
    await wait(LOADING_DELAY_MS);

    fillCategories();
    removeUnknownCartItems();
    state.status = 'success';
    render();   // render() shows the empty message when nothing matches
    console.log('[store] ✅ success:', state.products.length, 'products');
    return true;
  } catch (error) {
    state.status = 'error';
    console.error('[store] ❌ error:', error.message);
    showError();   // a message and a "Try again" button that calls loadStore()
    return false;
  } finally {
    productGrid.setAttribute('aria-busy', 'false');
    setCategoryLoading(false);
    // If the cart was opened while we were loading, draw it again with the real products
    if (cartDialog.open) renderCart();
  }
}

// The category select shows a skeleton while the categories are loading
function setCategoryLoading(isLoading) {
  categoryField.classList.toggle('is-loading', isLoading);
  categorySelect.disabled = isLoading;
}

// "All" first, then one option per category from the API
function fillCategories() {
  const options = state.categories.map((name) => new Option(capitalize(name), name));
  categorySelect.replaceChildren(new Option('All', 'all'), ...options);
  categorySelect.value = state.category;
}

// ---------- 6. Loading, empty and error states ----------

// Grey placeholders with the same shape as a real card
function showSkeletons(count) {
  const skeletons = Array.from({ length: count }, () => {
    const card = makeElement('div', 'skeleton-card');
    card.setAttribute('aria-hidden', 'true');

    const image = makeElement('div', 'skeleton skeleton-image');
    const body = makeElement('div', 'skeleton-body');
    ['skeleton-line is-category', 'skeleton-line is-title', 'skeleton-line short is-meta', 'skeleton-line is-actions'].forEach((shape) => {
      body.append(makeElement('div', 'skeleton ' + shape));
    });

    card.append(image, body);
    return card;
  });
  productGrid.replaceChildren(...skeletons);
}

// The request failed: a message and a button that tries again
function showError() {
  const box = makeElement('div', 'store-message is-error');
  const title = makeElement('p', 'store-message-title', 'Could not load products');
  const text = makeElement('p', 'store-message-text', 'Check your internet connection, then try again.');
  const retryButton = makeElement('button', 'button button-primary store-retry', 'Try again');
  retryButton.type = 'button';

  retryButton.addEventListener('click', async () => {
    console.log('[store] trying again');
    const isLoaded = await loadStore();
    // Put focus somewhere useful: the results, or the new "Try again" button
    if (isLoaded) resultsSummary.focus();
    else productGrid.querySelector('.store-retry')?.focus();
  });

  box.append(title, text, retryButton);
  productGrid.replaceChildren(box);
  resultsSummary.textContent = 'Products are not available right now';
  paginationNav.replaceChildren();
}

// Nothing matches: say what was searched (with textContent) and offer to clear the filters
function showEmpty() {
  const searchText = state.search;   // the search that was really applied, not what is still being typed
  const box = makeElement('div', 'store-message');
  const message = searchText ? `No products match "${searchText}"` : 'No products match these filters';
  const title = makeElement('p', 'store-message-title', message);
  const text = makeElement('p', 'store-message-text', 'Try another word, or clear the filters to see every product.');
  const clearButton = makeElement('button', 'button button-primary', 'Clear filters');
  clearButton.type = 'button';
  clearButton.addEventListener('click', clearFilters);

  box.append(title, text, clearButton);
  productGrid.replaceChildren(box);
}

// ---------- 7. Rendering the products ----------

// One product → one card, always with createElement and textContent
function createProductCard(product) {
  const card = makeElement('article', 'product-card');
  card.dataset.id = product.id;

  // Image on a light tile; width and height stop the page from jumping while it loads
  const media = makeElement('div', 'product-media');
  const image = document.createElement('img');
  image.src = product.image;
  image.alt = product.title;
  image.width = 300;
  image.height = 300;
  image.loading = 'lazy';
  media.append(image);

  const body = makeElement('div', 'product-body');
  const category = makeElement('p', 'product-category', product.category);

  // The title is a button too, so clicking the product name opens its details
  const title = makeElement('h3', 'product-title');
  const titleButton = makeElement('button', 'product-title-button', product.title);
  titleButton.type = 'button';
  titleButton.dataset.action = 'details';
  titleButton.dataset.productId = product.id;
  title.append(titleButton);

  // Watch the nested field: it is product.rating.rate, not product.rate
  const meta = makeElement('div', 'product-meta');
  const price = makeElement('p', 'product-price', formatPrice(product.price));
  const rating = makeElement('p', 'product-rating');
  const stars = makeElement('span', '', `★ ${product.rating.rate} (${product.rating.count})`);
  stars.setAttribute('aria-hidden', 'true');
  const ratingText = makeElement('span', 'visually-hidden', `Rated ${product.rating.rate} out of 5 by ${product.rating.count} people`);
  rating.append(stars, ratingText);
  meta.append(price, rating);

  const actions = makeElement('div', 'product-actions');
  const detailsButton = makeElement('button', 'button', 'Details');
  detailsButton.type = 'button';
  detailsButton.dataset.action = 'details';
  detailsButton.dataset.productId = product.id;
  const addButton = createAddButton(product.id);
  actions.append(detailsButton, addButton);

  body.append(category, title, meta, actions);
  card.append(media, body);
  return card;
}

// The "Add to cart" button is used on the cards and in the details dialog
function createAddButton(productId) {
  const addButton = makeElement('button', 'button button-primary add-button', 'Add to cart');
  addButton.type = 'button';
  addButton.dataset.action = 'add';
  addButton.dataset.productId = productId;
  return addButton;
}

// Draws the current page of products, the "Showing …" text and the page buttons
function render() {
  if (state.status !== 'success') return;   // nothing to draw before the products arrive

  const visibleProducts = getVisibleProducts();
  const pageCount = Math.ceil(visibleProducts.length / getPageSize());
  // Never stay on a page that no longer exists
  state.page = Math.min(Math.max(state.page, 1), Math.max(pageCount, 1));
  productGrid.setAttribute('aria-busy', 'false');

  if (visibleProducts.length === 0) {
    showEmpty();
    resultsSummary.textContent = 'Showing 0 of 0';
    renderPagination(0);
    return;
  }

  const pageProducts = getPageProducts(visibleProducts);
  productGrid.replaceChildren(...pageProducts.map(createProductCard));

  const first = (state.page - 1) * getPageSize() + 1;
  const last = first + pageProducts.length - 1;
  resultsSummary.textContent = `Showing ${first}–${last} of ${visibleProducts.length}`;
  renderPagination(pageCount);
}

// ---------- 8. Filter → search → sort → page ----------

// filter → search → sort, in this order, on the products we fetched once
function getVisibleProducts() {
  let products = state.products;
  if (state.category !== 'all') products = products.filter((product) => product.category === state.category);
  if (state.search) products = products.filter((product) => product.title.toLowerCase().includes(state.search));
  // toSorted sorts a copy, so state.products keeps its original order
  if (state.sort === 'price-asc') products = products.toSorted((first, second) => first.price - second.price);
  if (state.sort === 'price-desc') products = products.toSorted((first, second) => second.price - first.price);
  return products;
}

// → page: cut out only the products of the current page
function getPageProducts(products) {
  const start = (state.page - 1) * getPageSize();
  return products.slice(start, start + getPageSize());
}

// Search with a debounce written by hand
let searchTimer;
searchInput.addEventListener('input', () => {
  if (state.status === 'success') {
    showSkeletons(4);                  // the user sees that something is coming
    productGrid.setAttribute('aria-busy', 'true');
    resultsSummary.textContent = 'Searching…';
    paginationNav.replaceChildren();   // the old page numbers would not be true any more
  }
  clearTimeout(searchTimer);           // cancel the search that was waiting
  searchTimer = setTimeout(runSearch, SEARCH_DEBOUNCE_MS);
});

// Runs once the user has stopped typing for SEARCH_DEBOUNCE_MS
function runSearch() {
  state.search = searchInput.value.trim().toLowerCase();
  state.page = 1;                      // a new search starts from page 1
  console.log(`[search] running for "${state.search}"`);
  render();   // render() filters by state.search before sorting
}

categorySelect.addEventListener('change', () => {
  state.category = categorySelect.value;
  state.page = 1;
  console.log(`[filter] category = ${state.category}`);
  render();
});

sortSelect.addEventListener('change', () => {
  state.sort = sortSelect.value;
  state.page = 1;
  console.log(`[sort] ${state.sort}`);
  render();
});

// Used by the "Clear filters" button of the empty state
function clearFilters() {
  clearTimeout(searchTimer);
  searchInput.value = '';
  categorySelect.value = 'all';
  sortSelect.value = 'default';
  state.search = '';
  state.category = 'all';
  state.sort = 'default';
  state.page = 1;
  console.log('[filter] cleared: search, category and sort reset, page = 1');
  render();
  searchInput.focus();   // the button is gone now, so focus goes back to the search box
}

// Previous, the page numbers, and Next
function renderPagination(pageCount) {
  if (pageCount === 0) {
    paginationNav.replaceChildren();
    return;
  }

  const buttons = [];
  buttons.push(createPageButton('Previous', state.page - 1, state.page === 1));
  for (let page = 1; page <= pageCount; page += 1) {
    const pageButton = createPageButton(String(page), page, false);
    pageButton.classList.add('pagination-number');
    pageButton.setAttribute('aria-label', `Page ${page}`);
    if (page === state.page) pageButton.setAttribute('aria-current', 'page');
    buttons.push(pageButton);
  }
  buttons.push(createPageButton('Next', state.page + 1, state.page === pageCount));

  paginationNav.replaceChildren(...buttons);
}

function createPageButton(label, page, isDisabled) {
  const button = makeElement('button', 'button pagination-button', label);
  button.type = 'button';
  button.dataset.page = page;
  button.disabled = isDisabled;
  return button;
}

paginationNav.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-page]');
  if (!button || button.disabled) return;

  state.page = Number(button.dataset.page);
  console.log('[page]', state.page);
  render();

  // The page buttons were drawn again, so move focus to the "Showing …" text at the top
  // and scroll the products back into view
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  resultsSummary.focus({ preventScroll: true });
  resultsSummary.scrollIntoView({ block: 'start', behavior: prefersReducedMotion ? 'auto' : 'smooth' });
});

// ---------- 9. Grid and list views: one class on the container ----------
// The page size changes with the view, so we keep the first product on screen in view:
// for example product 9 is on grid page 2 and on list page 3
function applyView(view) {
  const firstShown = (state.page - 1) * getPageSize();
  state.view = view;
  state.page = Math.floor(firstShown / getPageSize()) + 1;
  const isList = view === 'list';
  productGrid.classList.toggle('is-list', isList);
  gridButton.setAttribute('aria-pressed', !isList);
  listButton.setAttribute('aria-pressed', isList);
  localStorage.setItem(VIEW_KEY, view);
  render();
}

applyView(localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid');

gridButton.addEventListener('click', () => {
  applyView('grid');
  console.log('[view] grid');
});

listButton.addEventListener('click', () => {
  applyView('list');
  console.log('[view] list');
});

// ---------- 10. Dialogs ----------
let lastOpener = null;

function openDialog(dialog, opener) {
  lastOpener = opener;
  dialog.showModal();                          // Esc closes it by itself
  document.body.classList.add('no-scroll');    // the page behind does not scroll
  console.log('[dialog] opened', dialog.id);
}

document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();   // the click landed on the backdrop
  });
  // The confirm dialog sits on top of the cart: closing it must not unlock the page
  // or jump to the cart button, so it has its own "close" listener in the cart section
  if (dialog === confirmDialog) return;
  dialog.addEventListener('close', () => {
    document.body.classList.remove('no-scroll');
    lastOpener?.focus();                           // back to the button that opened it
    console.log('[dialog] closed', dialog.id);
  });
});

document.querySelectorAll('.dialog-close').forEach((closeButton) => {
  closeButton.addEventListener('click', () => closeButton.closest('dialog').close());
});

// Product details come from the products we already fetched: no new request
function showProductDetails(productId, opener) {
  const product = findProduct(productId);
  if (!product) return;

  productDialogTitle.textContent = product.title;

  const layout = makeElement('div', 'product-details');

  const media = makeElement('div', 'product-details-media');
  const image = document.createElement('img');
  image.src = product.image;
  image.alt = product.title;
  image.width = 300;
  image.height = 300;
  media.append(image);

  const info = makeElement('div', 'product-details-info');
  const category = makeElement('p', 'product-category', product.category);
  const price = makeElement('p', 'product-details-price', formatPrice(product.price));
  const rating = makeElement('p', 'product-rating', `★ ${product.rating.rate} (${product.rating.count} ratings)`);
  const description = makeElement('p', 'product-details-description', product.description);
  const addButton = createAddButton(product.id);
  info.append(category, price, rating, description, addButton);

  layout.append(media, info);
  productDialogBody.replaceChildren(layout);
  productDialogBody.scrollTop = 0;
  openDialog(productDialog, opener);
}

// One listener on the grid handles the buttons of every card
productGrid.addEventListener('click', (event) => {
  // Clicking the product picture opens its details too; focus comes back to its Details button
  const picture = event.target.closest('.product-media');
  if (picture) {
    const card = picture.closest('.product-card');
    showProductDetails(Number(card.dataset.id), card.querySelector('button[data-action="details"]'));
    return;
  }
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const productId = Number(button.dataset.productId);
  if (button.dataset.action === 'details') showProductDetails(productId, button);
  if (button.dataset.action === 'add') handleAddClick(button, productId);
});

productDialogBody.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action="add"]');
  if (button) handleAddClick(button, Number(button.dataset.productId));
});

// ---------- 11. The cart: [{ productId, quantity }] saved in localStorage ----------

// Reads the saved cart. Broken or strange data gives an empty cart instead of an error
function readCart() {
  try {
    const savedCart = JSON.parse(localStorage.getItem(CART_KEY) ?? '[]');
    if (!Array.isArray(savedCart)) return [];
    return savedCart.filter((item) => Number.isInteger(item?.productId) && Number.isInteger(item?.quantity) && item.quantity > 0);
  } catch {
    console.warn('[cart] the saved cart was not valid JSON, starting with an empty cart');
    return [];
  }
}

let cart = readCart();

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));   // localStorage keeps text only
}

// A saved product id the API does not have (an old or edited cart) would be counted but never shown,
// so once the products arrive we keep only the ids we know
function removeUnknownCartItems() {
  const knownItems = cart.filter((item) => findProduct(item.productId));
  if (knownItems.length === cart.length) return;
  cart = knownItems;
  saveCart();
  renderCartCount();
  console.log('[cart] removed products the store does not have');
}

function getCartQuantity() {
  return cart.reduce((total, item) => total + item.quantity, 0);
}

// The number in the header, and the button's name for screen readers
function renderCartCount() {
  const quantity = getCartQuantity();
  cartCount.textContent = quantity;
  cartButton.setAttribute('aria-label', `Cart, ${countItems(quantity)}`);
}

// Restarts a CSS animation by taking its class off and putting it back
function replayAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;   // reading the size makes the browser notice the class was removed
  element.classList.add(className);
}

// The product has landed: the count updates and bumps, the cart pops and sends out a ring.
// prefers-reduced-motion turns these animations off in the CSS
function landInCart() {
  renderCartCount();
  replayAnimation(cartCount, 'is-bumping');
  replayAnimation(cartButton, 'is-receiving');
}

cartCount.addEventListener('animationend', () => cartCount.classList.remove('is-bumping'));
cartButton.addEventListener('animationend', (event) => {
  if (event.animationName === 'cart-ripple') cartButton.classList.remove('is-receiving');
});

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// A copy of the product picture flies in an arc from the product to the floating cart.
// Two boxes share the work: the outer one moves sideways at an even speed, the inner one
// moves up and down with an easing that first goes UP, so together they draw an arc.
// Resolves when the picture has landed (at once when motion is reduced or there is no picture).
function flyToCart(button) {
  const picture = button.closest('.product-card, dialog')?.querySelector('img');
  if (reducedMotion.matches || !picture) return Promise.resolve();

  const from = picture.getBoundingClientRect();
  const to = cartButton.getBoundingClientRect();
  const moveX = (to.left + to.width / 2) - (from.left + from.width / 2);
  const moveY = (to.top + to.height / 2) - (from.top + from.height / 2);

  const flyer = makeElement('div', 'cart-flyer');
  flyer.style.left = `${from.left}px`;
  flyer.style.top = `${from.top}px`;
  flyer.style.width = `${from.width}px`;
  flyer.style.height = `${from.height}px`;
  const inner = makeElement('div', 'cart-flyer-inner');
  inner.style.width = '100%';
  inner.style.height = '100%';
  const copy = picture.cloneNode();
  copy.alt = '';             // only decoration: screen readers hear "Added to the cart" instead
  inner.append(copy);
  flyer.append(inner);
  // Inside the details dialog the copy must live in the dialog too, or the dialog would cover it
  (button.closest('dialog') ?? document.body).append(flyer);

  const timing = { duration: FLY_DURATION_MS, fill: 'forwards' };
  flyer.animate(
    [{ transform: 'translateX(0)' }, { transform: `translateX(${moveX}px)` }],
    { ...timing, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
  );
  const landing = inner.animate(
    [{ transform: 'translateY(0)' }, { transform: `translateY(${moveY}px)` }],
    { ...timing, easing: 'cubic-bezier(0.5, -0.45, 0.75, 0.6)' },   // the -0.45 lifts it first
  );
  // The picture itself shrinks steadily on a third level, so the arc does not change its size
  copy.animate(
    [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.12)', opacity: 0.6 }],
    { ...timing, easing: 'ease-in' },
  );
  return landing.finished.then(() => flyer.remove());
}

// The cart is saved at once (a reload straight after still keeps it);
// the number changes when the flying picture lands
function addToCart(productId, button) {
  const cartItem = cart.find((item) => item.productId === productId);
  if (cartItem) cartItem.quantity += 1;
  else cart.push({ productId, quantity: 1 });
  saveCart();
  console.log('[cart] added product', productId);
  flyToCart(button).then(landInCart);
}

// "Add to cart" → "Added ✓" for a second. aria-disabled (not disabled) blocks a double click
// but keeps the keyboard focus on the button
function handleAddClick(button, productId) {
  if (button.getAttribute('aria-disabled') === 'true') return;

  addToCart(productId, button);
  const product = findProduct(productId);
  announce(`Added ${product ? product.title : 'the product'} to the cart. The cart has ${countItems(getCartQuantity())}.`);

  button.textContent = 'Added ✓';
  button.setAttribute('aria-disabled', 'true');
  button.classList.add('is-added');
  setTimeout(() => {
    button.textContent = 'Add to cart';
    button.removeAttribute('aria-disabled');
    button.classList.remove('is-added');
  }, ADDED_FEEDBACK_MS);
}

function changeQuantity(productId, change) {
  const cartItem = cart.find((item) => item.productId === productId);
  if (!cartItem) return;
  cartItem.quantity = Math.max(1, cartItem.quantity + change);   // "−" stops at 1; "Remove" removes
  saveCart();
  renderCartCount();
  console.log(`[cart] product ${productId} quantity = ${cartItem.quantity}`);
  announce(`Quantity is now ${cartItem.quantity}.`);
}

function removeFromCart(productId) {
  cart = cart.filter((item) => item.productId !== productId);
  saveCart();
  renderCartCount();
  console.log(`[cart] removed product ${productId}`);
  announce('Removed from the cart.');
}

// A short message inside the cart dialog (empty, loading or unavailable)
function showCartMessage(title, text) {
  const box = makeElement('div', 'cart-message');
  box.append(makeElement('p', 'cart-message-title', title), makeElement('p', 'cart-message-text', text));
  cartDialogBody.replaceChildren(box);
  cartSummary.hidden = true;
}

// Draws every cart line with its quantity buttons, and the total
function renderCart() {
  if (cart.length === 0) {
    showCartMessage('Your cart is empty', 'Add a product from the store and it will appear here.');
    return;
  }
  if (state.status === 'loading') {
    showCartMessage('Loading your cart…', 'The product details are on their way.');
    return;
  }
  if (state.status === 'error') {
    showCartMessage('Your cart cannot be shown right now', 'The products could not be loaded. Close this window and press “Try again”.');
    return;
  }

  const list = makeElement('ul', 'cart-list');
  let total = 0;

  cart.forEach((item) => {
    const product = findProduct(item.productId);
    if (!product) return;   // a product the API no longer has: skip it
    const lineTotal = product.price * item.quantity;
    total += lineTotal;
    list.append(createCartItem(product, item.quantity, lineTotal));
  });

  cartDialogBody.replaceChildren(list);
  cartTotal.textContent = formatPrice(total);
  cartSummary.hidden = false;
}

function createCartItem(product, quantity, lineTotal) {
  const row = makeElement('li', 'cart-item');

  const image = document.createElement('img');
  image.className = 'cart-item-image';
  image.src = product.image;
  image.alt = '';   // the title right next to it already says what it is
  image.width = 64;
  image.height = 64;

  const info = makeElement('div', 'cart-item-info');
  info.append(
    makeElement('p', 'cart-item-title', product.title),
    makeElement('p', 'cart-item-price', `${formatPrice(product.price)} each`),
  );

  const controls = makeElement('div', 'cart-item-controls');

  const quantityGroup = makeElement('div', 'cart-quantity');
  quantityGroup.setAttribute('role', 'group');
  quantityGroup.setAttribute('aria-label', `Quantity of ${product.title}`);
  const decreaseButton = createCartButton('−', 'decrease', product, `Decrease quantity of ${product.title}`);
  decreaseButton.disabled = quantity === 1;   // at 1, use "Remove" instead
  const quantityText = makeElement('span', 'cart-quantity-value', quantity);
  const increaseButton = createCartButton('+', 'increase', product, `Increase quantity of ${product.title}`);
  quantityGroup.append(decreaseButton, quantityText, increaseButton);

  const lineTotalText = makeElement('p', 'cart-item-total', formatPrice(lineTotal));
  const removeButton = createCartButton('Remove', 'remove', product, `Remove ${product.title} from the cart`);
  removeButton.classList.add('cart-remove');

  controls.append(quantityGroup, lineTotalText, removeButton);
  row.append(image, info, controls);
  return row;
}

function createCartButton(label, action, product, accessibleName) {
  const button = makeElement('button', action === 'remove' ? 'button' : 'icon-button', label);
  button.type = 'button';
  button.dataset.action = action;
  button.dataset.productId = product.id;
  button.setAttribute('aria-label', accessibleName);
  return button;
}

// After the cart is drawn again, put focus back on a button that still makes sense
function restoreCartFocus(action, productId, rowIndex) {
  const closeButton = cartDialog.querySelector('.dialog-close');

  if (action === 'remove') {
    // The line below moved up into the removed line's place: focus its "Remove" button
    const removeButtons = cartDialogBody.querySelectorAll('[data-action="remove"]');
    (removeButtons[rowIndex] ?? removeButtons[rowIndex - 1] ?? closeButton).focus();
    return;
  }

  // "+" or "−": the same button again, or "+" when "−" is now disabled at 1
  const sameButton = cartDialogBody.querySelector(`[data-action="${action}"][data-product-id="${productId}"]`);
  const increaseButton = cartDialogBody.querySelector(`[data-action="increase"][data-product-id="${productId}"]`);
  if (sameButton && !sameButton.disabled) sameButton.focus();
  else (increaseButton ?? closeButton).focus();
}

cartDialogBody.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const productId = Number(button.dataset.productId);
  const action = button.dataset.action;
  const rows = [...cartDialogBody.querySelectorAll('.cart-item')];
  const rowIndex = rows.indexOf(button.closest('.cart-item'));

  // "Remove" first asks; the line only goes once the user confirms
  if (action === 'remove') {
    askToRemove(productId, button, rowIndex);
    return;
  }

  if (action === 'increase') changeQuantity(productId, 1);
  if (action === 'decrease') changeQuantity(productId, -1);

  renderCart();
  restoreCartFocus(action, productId, rowIndex);
});

// ---------- Removing: ask first, then the line slides out and folds away ----------
let pendingRemoval = null;   // { productId, button, rowIndex } while the question is open

function askToRemove(productId, button, rowIndex) {
  const product = findProduct(productId);
  const cartItem = cart.find((item) => item.productId === productId);
  if (!product || !cartItem) return;

  // Show exactly which product is about to go
  confirmImage.src = product.image;
  confirmProductTitle.textContent = product.title;
  confirmProductMeta.textContent = `${countItems(cartItem.quantity)} · ${formatPrice(product.price * cartItem.quantity)}`;

  pendingRemoval = { productId, button, rowIndex };
  confirmDialog.returnValue = '';   // Esc and the backdrop leave it empty, which means "keep"
  confirmDialog.showModal();
  console.log('[dialog] opened confirm-dialog');
}

// The line fades and slides to the side, then its height folds to zero so the lines below
// move up smoothly instead of jumping. inert stops clicks on it while it leaves.
function animateRowOut(row) {
  if (reducedMotion.matches || !row) return Promise.resolve();
  row.inert = true;
  row.style.overflow = 'hidden';
  const style = getComputedStyle(row);
  const start = { height: `${row.offsetHeight}px`, paddingTop: style.paddingTop, paddingBottom: style.paddingBottom };
  const folded = { height: '0px', paddingTop: '0px', paddingBottom: '0px', borderBottomWidth: '0px' };
  return row.animate(
    [
      { ...start, opacity: 1, transform: 'translateX(0)', offset: 0 },
      { ...start, opacity: 0, transform: 'translateX(3rem)', offset: 0.45 },
      { ...folded, opacity: 0, transform: 'translateX(3rem)', offset: 1 },
    ],
    { duration: REMOVE_DURATION_MS, easing: 'ease-in-out', fill: 'forwards' },
  ).finished;
}

confirmDialog.addEventListener('close', () => {
  const removal = pendingRemoval;
  pendingRemoval = null;
  console.log('[dialog] closed confirm-dialog');
  if (!removal) return;

  if (confirmDialog.returnValue !== 'remove') {
    removal.button.focus();   // nothing changed: back to the same "Remove" button
    console.log(`[cart] kept product ${removal.productId}`);
    return;
  }

  // The focus waits on the dialog's close button while the line leaves
  cartDialog.querySelector('.dialog-close').focus();
  animateRowOut(removal.button.closest('.cart-item')).then(() => {
    removeFromCart(removal.productId);
    renderCart();
    restoreCartFocus('remove', removal.productId, removal.rowIndex);
  });
});

cartButton.addEventListener('click', () => {
  renderCart();
  openDialog(cartDialog, cartButton);
});

// ---------- 12. Start ----------
renderCartCount();   // the count is right straight away, before the products arrive
loadStore();
