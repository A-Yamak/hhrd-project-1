# Your Company

**Live site:** https://a-yamak.github.io/hhrd-project-1/

## What is this?

A small three-page website for a software company. The landing page markets our services and projects, the store is a working shop built on the public [Fake Store API](https://fakestoreapi.com), and the legal page holds our Privacy Policy and Terms and Conditions. It is written in plain HTML, CSS and JavaScript, with no framework and no build step.

## The assignment

The full requirements are in [`docs/company-website-assignment-brief.html`](docs/company-website-assignment-brief.html) (English and Arabic). Download it and open it in a browser to read it.

## The pages

| Page         | File         | What it does |
|--------------|--------------|--------------|
| Landing page | `index.html` | Hero, services, projects (the store is live, two are "Coming soon") and contact. English and Arabic (RTL), with a header that hides on scroll and sections that animate in once. |
| Store        | `store.html` | Loads 20 real products once, then searches, filters, sorts and pages them in the browser. Product details and the cart open in dialogs, and the cart is saved in `localStorage`. |
| Legal        | `legal.html` | Privacy Policy and Terms and Conditions in two tabs. The address decides the tab (`#privacy`, `#terms`), and it works in English and Arabic. |

## How it's built

- `css/styles.css`: the one stylesheet for all three pages. The colours and spacing are CSS variables on `:root`; the dark theme gives the same variables new values under `[data-theme="dark"]`. The shared parts come first (header, footer, buttons, cards), then one section per page.
- `js/landing.js`: theme and language buttons, the headroom header, the `IntersectionObserver` that reveals each section once, and the tap support for the "Unavailable" tooltip.
- `js/store.js`: theme button, `loadStore()` (fetch, skeletons, error), `render()`, the debounced search, the category filter, sorting, pagination, grid/list view, both dialogs and the cart.
- `js/legal.js`: theme and language buttons, and the tabs (`openTab()`, which follows the address, plus keyboard support).

`fetch(API) → state → filter → search → sort → page → render() → cards`

```text
.
├── index.html        landing page
├── store.html        e-store
├── legal.html        Privacy Policy and Terms and Conditions
├── css/styles.css    one stylesheet for every page
├── js/
│   ├── landing.js
│   ├── store.js
│   └── legal.js
├── images/           hero layers (WebP) and the favicon (SVG)
├── evidence/         screenshots used in this README
└── docs/             the assignment brief
```

## Features

- **Every page:** the same footer, light and dark themes (the system setting by default, then the visitor's choice is remembered), responsive at 375, 768 and 1280 px, and relative paths only.
  - Under 768 px the header links fold into a ☰ menu (Escape, a link or a click outside closes it).
  - A thin bar at the top shows how far down the page you have scrolled.
  - Soft, blurred glows drift slowly behind every page on three depth layers (z-index), and each layer moves a little differently as you scroll. The header is frosted glass over them.
- **Landing:**
  - A headroom header.
  - A hero picture built from layers that float gently, with a blinking code cursor.
  - Scroll animations that play once and respect `prefers-reduced-motion`.
  - Cards that lift on hover and on keyboard focus.
  - Disabled "Coming soon" projects with an "Unavailable" tooltip on hover, focus and tap.
  - English/Arabic with a full RTL mirror, using CSS logical properties.
- **Store:**
  - Skeleton cards and a skeleton category filter while loading.
  - Empty and error states.
  - Search debounced by 300 ms.
  - A category filter, and sorting by price.
  - 8 products per page in the grid and 4 in the list (its rows are tall), with Previous/Next and page numbers. Switching the view keeps the same products on screen.
  - Grid and list views.
  - A product details dialog.
  - A cart dialog with +, −, remove and a total. Remove first asks in a small dialog that shows the product ("Keep it" is focused, so Enter never deletes by accident); confirming slides the line out and folds it away.
  - "Added ✓" feedback: the product picture flies into a floating cart button, which pops and shows the new count.
- **Legal:** two tabs opened by the address, working with the mouse and the keyboard (Tab, Enter, and the arrow keys), in English and Arabic.

## How to run it

```bash
git clone https://github.com/A-Yamak/hhrd-project-1.git
cd hhrd-project-1
```

Then open `index.html` in your browser. Nothing needs installing: there is no build step and no package manager. The store needs an internet connection to load the products.

## Mapping: API field → JavaScript → HTML

| JSON field | In JavaScript | HTML element (class) |
|---|---|---|
| `id` | `product.id` | `article.product-card` → `data-id` (also `data-product-id` on its buttons) |
| `image` | `product.image` | `img` inside `div.product-media` → `src` (the `alt` is the title) |
| `category` | `product.category` | `p.product-category` |
| `title` | `product.title` | `h3.product-title` → `button.product-title-button` |
| `price` | `` `$${product.price.toFixed(2)}` `` | `p.product-price` |
| `rating.rate`, `rating.count` | `product.rating.rate`, `product.rating.count` (nested, **not** `product.rate`) | `p.product-rating` → "★ 3.9 (120)" |
| `description` | `product.description` | `p.product-details-description` (details dialog only) |

Every value goes onto the page with `textContent` or as a property (`src`, `alt`), never as raw HTML.

## What I found about the API

- It has only 20 products, and no search or pagination: `?q=` and `?page=` are ignored and still return all 20. So the store fetches once and does everything else on the array in the browser.
- It does not save carts. `POST /carts` returns an id, but asking for that id again gives `null`. The cart therefore lives in `localStorage` as `[{ productId, quantity }]`.
- An unknown product id such as `/products/21` returns status 200 with an empty body, not a 404.
- `fetch` only throws when there is no connection. A 404 or 500 is still a "successful" response, so `response.ok` is checked before `response.json()`.
- The rating is nested: `product.rating.rate`. Writing `product.rate` gives `undefined` with no error.
- Product images have white backgrounds, so the image tile stays white in dark mode too.

## What I learned

1. The dark theme is just new values for the same CSS variables. One `data-theme` attribute on `<html>` switches every page.
2. Logical properties (`margin-inline-start`, `padding-inline`, `text-align: start`) make the whole layout mirror for Arabic with a single `dir="rtl"`, with no second stylesheet.
3. A debounce is only `clearTimeout` and then `setTimeout`. The `[search]` log proves it runs once after the typing stops.
4. The order matters: filter, then search, then sort, then paginate. Every change sends the user back to page 1.
5. I asked AI **why** my error state never showed for a wrong URL. The answer: `fetch` doesn't throw on a 404, and you have to check `response.ok` yourself. That is why `fetchJson()` throws ``new Error(`HTTP ${response.status}`)``.

## Images and credits

| File | Where it comes from |
|---|---|
| `images/hero.webp` and the five hero layers (`hero-shapes`, `hero-dashboard`, `hero-editor`, `hero-cursor`, `hero-phone`) | Original artwork made for this project. They were drawn with a short Python script (the Pillow library) as separate transparent layers, so CSS can float each one on its own. No stock photos and no AI image generator. |
| `images/favicon.svg` | Written by hand: a blue rounded square with a white `< >` code sign. |
| Product pictures in the store | Loaded live from the [Fake Store API](https://fakestoreapi.com); they are not stored in this repository. |
| `evidence/*.png` | Screenshots of these pages, taken in Chrome. |

## Screenshots

**Network tab:** open DevTools → Network and reload the store: the products and the categories requests are each made once and return 200.

**Landing page in Arabic (RTL)**

![Landing page in Arabic](evidence/landing-rtl.png)

**Legal page in Arabic, opened at #terms**

![Legal page in Arabic](evidence/legal-rtl.png)

**Store while loading (skeletons)**

![Store skeletons](evidence/store-skeleton.png)

**Store when the request fails**

![Store error state](evidence/store-error.png)

**Console proving the debounce:** open DevTools → Console and type "jacket" in the search: it logs a single `[search]` line after you stop typing.

**Cart dialog**

![Cart dialog](evidence/cart-modal.png)
