// Accessible voucher details modal built on the native <dialog> element.
// showModal() makes the page behind inert, traps focus and closes on Escape.
import { el, icon, nameElement, plainName } from "./dom.js";
import { formatDate, phoneHref } from "./format.js";
import { createOfferBlock } from "./offer.js";
import { isValidWhatsAppUrl, isValidWebsiteUrl } from "./data.js";
import { canBuy, isSoldOut, stockLabel } from "./availability.js";
import { SELLER, contactUrl, purchaseUrl } from "./purchase.js";

const ICONS = {
  whatsapp:
    "M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.38A9.9 9.9 0 1 0 12.04 2zm0 1.8a8.1 8.1 0 1 1-4.3 14.96l-.31-.18-3.12.82.83-3.04-.2-.32A8.1 8.1 0 0 1 12.04 3.8zM8.6 7.5c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.5s1.07 2.9 1.22 3.1c.15.2 2.06 3.3 5.1 4.5 2.52 1 3.03.8 3.58.75.55-.05 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.27-.47-2.42-1.5-.9-.8-1.5-1.78-1.67-2.08-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51z",
  globe:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 9h-3.1a15.7 15.7 0 0 0-1.4-6A8 8 0 0 1 18.9 11zM12 4c.9 1.2 1.6 3.4 1.8 7h-3.6C10.4 7.4 11.1 5.2 12 4zM4.1 13h3.1c.1 2.2.6 4.3 1.4 6A8 8 0 0 1 4.1 13zm3.1-2H4.1a8 8 0 0 1 4.5-6c-.8 1.7-1.3 3.8-1.4 6zM12 20c-.9-1.2-1.6-3.4-1.8-7h3.6c-.2 3.6-.9 5.8-1.8 7zm3.4-1c.8-1.7 1.3-3.8 1.4-6h3.1a8 8 0 0 1-4.5 6z",
  phone:
    "M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z",
};

let dialog;
let body;
let footer;
let scrollArea;
let lastTrigger = null;

function externalLink(className, href, iconPath, label) {
  const link = el("a", className);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.append(icon(iconPath), el("span", "", label));
  return link;
}

function buildHeader(voucher) {
  const header = el("div", "voucher-dialog__header");
  if (voucher.logo) {
    const logo = el("img", "voucher-dialog__logo");
    logo.src = voucher.logo;
    logo.alt = `לוגו ${plainName(voucher.businessName)}`;
    logo.addEventListener("error", () => logo.remove());
    header.append(logo);
  }
  const title = nameElement("h2", "voucher-dialog__title", voucher.businessName);
  title.id = "voucher-dialog-title";
  header.append(title);
  if (voucher.isDemo) header.append(el("span", "demo-badge", "דוגמה"));
  return header;
}

function buildOffer(voucher) {
  const box = el("div", "voucher-dialog__offer");
  box.append(...createOfferBlock(voucher, "voucher-dialog"));
  return box;
}

function buildPhoto(voucher) {
  if (!voucher.image) return null;
  const photo = el("img", "voucher-dialog__photo");
  photo.src = voucher.image;
  photo.alt = voucher.imageAlt ?? "";
  photo.decoding = "async";
  photo.addEventListener("error", () => photo.remove());
  return photo;
}

// Splits text on line breaks into paragraphs (blank lines are dropped).
function appendParagraphs(wrapper, text) {
  for (const paragraph of text.split(/\r?\n/)) {
    if (paragraph.trim() !== "") wrapper.append(el("p", "", paragraph));
  }
}

// Optional extra information about the offer itself. Not rendered at all when the data has none.
function buildOfferDetails(voucher) {
  if (!voucher.offerDetails || voucher.offerDetails.trim() === "") return null;
  const wrapper = el("div", "voucher-dialog__offer-details");
  appendParagraphs(wrapper, voucher.offerDetails);
  return wrapper;
}

// Prominent, automatically generated heading ("על <business name>") followed by the original business description,
// whose paragraphs are kept: each line break in the data becomes its own <p>.
function buildAbout(voucher) {
  const section = el("section", "voucher-dialog__about");
  const heading = el("h3", "voucher-dialog__about-title", `על ${plainName(voucher.businessName)}`);
  const description = el("div", "voucher-dialog__description");
  appendParagraphs(description, voucher.description);
  section.append(heading, description);
  return section;
}

// Compact expiration and phone row for the fixed footer. Missing fields are simply omitted.
function buildMeta(voucher) {
  const list = el("dl", "voucher-dialog__meta");
  const expiry = el("div", "voucher-dialog__meta-item");
  expiry.append(el("dt", "", "בתוקף עד"), el("dd", "", formatDate(voucher.expirationDate)));
  list.append(expiry);
  // Sold out: the label also stays in view at the bottom, between the expiration date and the business phone.
  if (isSoldOut(voucher)) {
    list.classList.add("voucher-dialog__meta--sold-out");
    const stock = el("div", "voucher-dialog__meta-item voucher-dialog__meta-stock");
    stock.append(el("dt", "visually-hidden", "מלאי"), el("dd", "", stockLabel(voucher)));
    list.append(stock);
  }
  if (voucher.phone) {
    const phone = el("a", "voucher-dialog__phone");
    phone.href = phoneHref(voucher.phone);
    phone.dir = "ltr";
    phone.append(icon(ICONS.phone), el("span", "", voucher.phone));
    const value = el("dd");
    value.append(phone);
    const item = el("div", "voucher-dialog__meta-item");
    item.append(el("dt", "visually-hidden", "טלפון"), value); // the phone icon labels it visually
    list.append(item);
  }
  return list;
}

// Terms written on several lines (e.g. a timetable) keep each line on its own line; a single line is a plain paragraph.
function buildTerms(voucher) {
  if (!voucher.terms) return null;
  const section = el("section", "voucher-dialog__terms");
  const lines = voucher.terms.split("\n").map((line) => line.trim()).filter((line) => line !== "");
  const text = el("p", "");
  if (lines.length < 2) {
    text.textContent = voucher.terms;
  } else {
    for (const line of lines) text.append(el("span", "offer-line", line));
  }
  section.append(el("h3", "", "תנאי השובר"), text);
  return section;
}

// Redemption location: a bold label on its own line, the place on the next line.
function buildLocation(voucher) {
  if (!voucher.redemptionLocation || voucher.redemptionLocation.trim() === "") return null;
  const section = el("section", "voucher-dialog__location");
  section.append(el("strong", "voucher-dialog__location-label", "מקום המימוש"), el("p", "", voucher.redemptionLocation));
  return section;
}

// How to buy after the fair: Mor's contact details. Not shown for a sold-out voucher.
function buildContact(voucher) {
  if (isSoldOut(voucher)) return null;
  const section = el("section", "voucher-dialog__contact");
  const link = el("a", "voucher-dialog__contact-phone");
  link.href = contactUrl();
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.dir = "ltr";
  link.append(icon(ICONS.whatsapp), el("span", "", SELLER.phoneDisplay));
  section.append(el("p", "", `לרכישת שוברים פנו ל${SELLER.name}`), link);
  return section;
}

// The purchase button, at the very bottom of the details; only while the offer is still available.
function buildBuy(voucher) {
  if (!canBuy(voucher)) return null;
  return externalLink("action-button action-button--whatsapp action-button--buy", purchaseUrl(voucher), ICONS.whatsapp, "לרכישה בוואטסאפ");
}

function buildActions(voucher) {
  const actions = [];
  if (isValidWebsiteUrl(voucher.website)) {
    actions.push(externalLink("action-button action-button--site", voucher.website, ICONS.globe, "לאתר העסק"));
  }
  if (isValidWhatsAppUrl(voucher.whatsappGroupUrl)) {
    actions.push(
      externalLink(
        "action-button action-button--whatsapp",
        voucher.whatsappGroupUrl,
        ICONS.whatsapp,
        "הצטרפו לקבוצת העדכונים השקטה",
      ),
    );
  }
  if (actions.length === 0) return null;
  const wrapper = el("div", "voucher-dialog__actions");
  wrapper.append(...actions);
  return wrapper;
}

export function openVoucher(voucher, trigger) {
  lastTrigger = trigger ?? null;
  // Scrolling content: name, offer, extra offer info, "About <business>" with its description,
  // voucher terms, redemption location, and finally the photo (all text comes before the image).
  const parts = [
    buildHeader(voucher),
    buildOffer(voucher),
    buildContact(voucher),
    buildOfferDetails(voucher),
    buildAbout(voucher),
    buildTerms(voucher),
    buildLocation(voucher),
    buildPhoto(voucher),
  ].filter(Boolean);
  body.replaceChildren(...parts);
  footer.replaceChildren(...[buildMeta(voucher), buildActions(voucher), buildBuy(voucher)].filter(Boolean));
  scrollArea.scrollTop = 0;
  document.body.classList.add("modal-open");
  dialog.showModal();
}

export function initModal() {
  dialog = document.getElementById("voucher-dialog");
  body = document.getElementById("voucher-dialog-body");
  footer = document.getElementById("voucher-dialog-footer");
  scrollArea = dialog.querySelector(".voucher-dialog__scroll");

  dialog.querySelector(".voucher-dialog__close").addEventListener("click", () => dialog.close());

  // Clicking the dimmed backdrop (outside the panel) closes the modal.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  // Runs for the close button, Escape and the backdrop alike.
  dialog.addEventListener("close", () => {
    document.body.classList.remove("modal-open");
    if (lastTrigger && document.contains(lastTrigger)) lastTrigger.focus();
    lastTrigger = null;
  });
}
