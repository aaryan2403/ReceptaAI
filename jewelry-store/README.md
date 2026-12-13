# Maison Aurelle: jewelry storefront

A front-end-only jewelry store: hero, category collections, a filterable catalog of 16 products,
quick-view with metal and size options, a wishlist, and a cart drawer. The cart and wishlist are saved
in your browser's localStorage. Every product image is drawn as SVG in code, so the site has no image
files and no dependencies.

## Run it on your laptop

You need [Node.js](https://nodejs.org) (any recent version):

```bash
cd jewelry-store
npm start
```

Then open http://localhost:5173.

No Node? Python works too:

```bash
cd jewelry-store
python3 -m http.server 5173
```

You can also just double-click `index.html`.

## Files

- `index.html`: page structure
- `styles.css`: all styling (colors are in `:root` at the top)
- `products.js`: product catalog and the SVG jewelry renderer. Edit `PRODUCTS` to change items and prices.
- `app.js`: filtering, search, sort, quick view, wishlist, cart
- `server.js`: tiny static server used by `npm start`
