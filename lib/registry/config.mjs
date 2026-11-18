// Table and field ids are not secrets, so they live here.
// Credentials and the Amazon tag come from Vercel environment variables.

export const TABLES = {
  clickLog: {
    id: "HzlyLJQYXoK44U",
    fields: {
      clickId: "zrrdG",          // autonumber, read back on create
      clickedAt: "IwDnd",
      itemId: "ULDdE",
      catalogProductId: "HKJBR",
      registryId: "NW7RQ",
      celebrationId: "ovh2J",
      placement: "piVTY",
      retailer: "5do8k",
      network: "iVRYy",
      finalHost: "8siV0",
      isBot: "uGKMf",
      // Optional: the id of a Text column "Experience Id" in the click log.
      // Until it's set, experience clicks are logged in Item Id as "exp:<id>".
      experienceId: "",
      // Optional, same idea (2026-11-18): a Text column "Listing Id". Until
      // it's set, Shop listing clicks are logged in Item Id as "listing:<id>".
      listingId: "",
    },
  },

  // Ids taken from main.py (TABLE_GIFT_REGISTRY_ITEMS, F_RITEM_SOURCE_URL).
  registryItems: {
    id: "f2pdwkbGU7ouWh",
    fields: { url: "LTmna" },
  },

  // The catalogue stores a link template, not a plain URL: it contains the
  // literal "{affiliate_tag}" (TABLE_PRODUCTS_CATALOGUE, F_CAT_AFFILIATE_TEMPLATE).
  catalogue: {
    id: "LGlF33UhUKHk71",
    fields: { url: "JQnGA" },
  },

  // Experiences: the booking link is the Vendor URL (main.py F_EXP_VENDOR_URL).
  experiences: {
    id: "cyP7i9bg931LhG",
    fields: { url: "YktkS" },
  },

  // Shop listings (2026-11-18): the public Shop page's partner packages.
  // The Shop Listings table and its "Partner URL" field (stored clean, no
  // tracking). If either id is ever emptied, a listing click is logged and
  // sent to the fallback page, and the function log says so.
  listings: {
    id: "NqoHPnLiH9JcU5",          // Shop Listings
    fields: { url: "CsHb1" },      // Partner URL
  },
};

// "registry" is the couple's own MyRegistry block; "guest" is the public
// live registry page, so guest clicks can be told apart from the couple's.
// "experience": the couple's "Book this" button on a funded experience card.
// "marketplace": a Book button on the public Shop page. Not "shop", which is
// already the registry's own Shop block and must stay countable on its own.
export const PLACEMENTS = new Set(["registry", "guest", "shop", "trending", "spotlight", "experience", "marketplace"]);

export const TIMEOUTS = {
  readMs: 1500,      // loading the clean URL
  logFirstMs: 800,   // CJ / Rakuten: wait this long for a click id, then go anyway
  deferredMs: 5000,  // writes made after the redirect
};
