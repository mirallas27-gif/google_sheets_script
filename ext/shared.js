// Shared by popup.js and background.js
const HEADERS = ["Date","Brand","Product Name","ASIN","Rating","Reviews","Price","Currency","Availability","Sold by","Competitors","Competitors Type","URL","Full Title"];

// ---- runs INSIDE the Amazon page: returns RAW text only (must be self-contained) ----
function extractFromPage() {
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
  const first = (sels) => { for (const s of sels) { const t = txt(document.querySelector(s)); if (t) return t; } return ""; };
  const url = location.href;
  const isProduct = /\/(dp|gp\/product)\/[A-Z0-9]{10}/i.test(url);
  const isSearch = !!document.querySelector('[data-component-type="s-search-result"]');
  const out = { origin: location.origin, pathname: location.pathname, url, date: new Date().toISOString().slice(0, 16).replace("T", " ") };

  if (isProduct) {
    out.type = "product";
    out.title = txt(document.querySelector("#productTitle")) || document.title;
    const m = url.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
    out.asin = m ? m[1].toUpperCase() : txt(document.querySelector("#ASIN"));

    // brand (raw)
    let brand = first(["#bylineInfo", "#bylineInfo_feature_div .a-link-normal"]);
    if (!brand) brand = first([".po-brand .po-break-word", "#productOverview_feature_div tr.po-brand td:last-child"]);
    if (!brand) {
      const rows = Array.from(document.querySelectorAll("#productDetails_techSpec_section_1 tr, #productDetails_detailBullets_sections1 tr"));
      for (const r of rows) {
        if (/^(brand|marke|marque|marca)$/i.test(txt(r.querySelector("th")))) { brand = txt(r.querySelector("td")); break; }
      }
    }
    out.brandRaw = brand;

    // rating / reviews (raw)
    const pop = document.querySelector("#acrPopover");
    out.ratingText = (pop && pop.getAttribute("title"))
      || first(["#averageCustomerReviews .a-icon-alt", 'i[data-hook="average-star-rating"] .a-icon-alt', '[data-hook="rating-out-of-text"]']);
    out.reviewsText = first(["#acrCustomerReviewText", '[data-hook="total-review-count"]']);

    // price (raw)
    out.priceText = first(["#corePrice_feature_div .a-price .a-offscreen", "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
      "#apex_desktop .a-price .a-offscreen", "#priceblock_ourprice", "#priceblock_dealprice", ".a-price .a-offscreen"]);

    // availability
    const av = txt(document.querySelector("#availability"));
    const outRe = /currently unavailable|out of stock|derzeit nicht verf|nicht verf.gbar|no disponible|indisponible|non disponibile/i;
    if (outRe.test(av) || document.querySelector("#outOfStock")) out.availability = "Out of stock";
    else if (av || document.querySelector("#add-to-cart-button")) out.availability = "In stock";
    else out.availability = "Unknown";

    // sold by (raw)
    out.soldByRaw = first(["#sellerProfileTriggerId", '#tabular-buybox [tabular-attribute-name="Sold by"] .tabular-buybox-text', "#merchant-info"]);

    // competitors = sellers / offers
    const offerText = ["#olp_feature_div", "#olpLinkWidget_feature_div", "#buybox-see-all-buying-choices", "#aod-ingress-link", "#mbc"]
      .map((s) => txt(document.querySelector(s))).join(" ");
    const om = offerText.match(/\((\d+)\)/) || offerText.match(/(\d+)\s+(?:offers?|new|used|Angebote|neu)/i);
    out.competitors = om ? om[1] : "";
    out.compType = om ? "sellers" : "";
  } else if (isSearch) {
    out.type = "search";
    out.kw = new URLSearchParams(location.search).get("k") || "";
    const body = document.body.innerText;
    const sm = body.match(/(?:of|von|de|sur)\s+(?:over|mehr als|m.s de|plus de)?\s*([\d.,]+)\s+(?:results|Ergebniss|resultados|r.sultats|risultati)/i);
    out.competitors = sm ? sm[1].replace(/[.,]/g, "") : "";
    out.compType = "search results";
  } else {
    return { error: "این صفحه محصول یا نتیجهٔ جستجوی آمازون نیست." };
  }
  return out;
}

// ---- cleaning (runs in the extension, not in the page) ----
function parseNum(s) {
  let n = (s || "").replace(/[^\d.,]/g, "");
  if (!n) return "";
  const lc = n.lastIndexOf(","), ld = n.lastIndexOf(".");
  if (lc > -1 && ld > -1) n = lc > ld ? n.replace(/\./g, "").replace(",", ".") : n.replace(/,/g, "");
  else if (lc > -1) n = /,\d{1,2}$/.test(n) ? n.replace(",", ".") : n.replace(/,/g, "");
  else if ((n.match(/\./g) || []).length > 1) n = n.replace(/\./g, "");
  return n;
}
function shortenTitle(t) {
  t = (t || "").trim();
  let s = t.split(/\s[|–—-]\s|,\s|\s\(|:\s/)[0].trim();
  if (s.length < 12) s = t;
  if (s.length > 70) { s = s.slice(0, 70); const i = s.lastIndexOf(" "); s = s.slice(0, i > 30 ? i : 70) + "…"; }
  return s;
}
function cleanBrand(b) {
  return (b || "").replace(/^(Visit the|Besuche den|Marque\s*:|Brand\s*:|Marke\s*:|Marca\s*:)\s*/i, "")
    .replace(/\s*[-]?\s*(Store|Shop)$/i, "").trim();
}
function cleanSoldBy(s) {
  s = s || "";
  const m = s.match(/sold by\s+(.+?)(?:\.|\s+and\s+|\s+Ships|$)/i);
  return (m ? m[1] : s).trim();
}
function normalize(raw) {
  const out = {
    date: raw.date, type: raw.type, asin: raw.asin || "", availability: raw.availability || "",
    competitors: raw.competitors || "", compType: raw.compType || "", title: raw.title || "",
  };
  if (raw.type === "search") {
    out.title = "Search: " + (raw.kw || "");
    out.url = raw.origin + raw.pathname + (raw.kw ? "?k=" + encodeURIComponent(raw.kw) : "");
    out.brand = ""; out.shortName = out.title; out.rating = ""; out.reviews = ""; out.price = ""; out.currency = ""; out.soldBy = "";
    return out;
  }
  out.url = raw.asin ? raw.origin + "/dp/" + raw.asin : raw.url;
  out.brand = cleanBrand(raw.brandRaw);
  out.shortName = shortenTitle(raw.title);
  const rm = (raw.ratingText || "").match(/(\d+(?:[.,]\d+)?)/);
  out.rating = rm ? rm[1].replace(",", ".") : "";
  const rv = raw.reviewsText || "";
  const k = rv.match(/([\d.,]+)\s*K/i);
  out.reviews = k ? String(Math.round(parseFloat(k[1].replace(",", ".")) * 1000)) : rv.replace(/[^\d]/g, "");
  out.price = parseNum(raw.priceText);
  out.currency = (raw.priceText || "").replace(/[\d.,\s]/g, "");
  out.soldBy = cleanSoldBy(raw.soldByRaw);
  return out;
}
// rows saved by v1.0 had a different shape; convert them on the fly
function ensure(r) {
  if (r.shortName !== undefined) return r;
  return normalize({ ...r, type: "product", origin: (function(){ try { return new URL(r.url).origin; } catch (e) { return ""; } })(), priceText: r.price, ratingText: r.rating, reviewsText: String(r.reviews || ""), brandRaw: "", soldByRaw: "" , url: r.url });
}
function rowToArray(r0) {
  const r = ensure(r0);
  return [r.date, r.brand, r.shortName, r.asin, r.rating, r.reviews, r.price, r.currency, r.availability, r.soldBy, r.competitors, r.compType, r.url, r.title];
}

// ---- storage + optional Google Sheets ----
async function saveRow(row) {
  const { rows } = await chrome.storage.local.get({ rows: [] });
  const key = row.asin || row.url;
  const idx = rows.findIndex((x) => (x.asin || x.url) === key);
  if (idx >= 0) rows[idx] = row; else rows.push(row);
  await chrome.storage.local.set({ rows });
  const s = await chrome.storage.local.get({ sheetsOn: false, sheetsUrl: "" });
  let sheetsError = "";
  if (s.sheetsOn && s.sheetsUrl) {
    try {
      const res = await fetch(s.sheetsUrl, { method: "POST", body: JSON.stringify({ row: rowToArray(row), headers: HEADERS }) });
      if (!res.ok) throw new Error("HTTP " + res.status);
    } catch (e) { sheetsError = e.message; }
  }
  return { updated: idx >= 0, sheetsOn: s.sheetsOn && !!s.sheetsUrl, sheetsError };
}
