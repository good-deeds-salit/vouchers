// Site-level "שתפו בוואטסאפ" button: shares the website URL. Unrelated to business WhatsApp group links.
const SHARE_MESSAGE =
  "היריד הסתיים, אבל המעשים הטובים ממשיכים! 💛 עדיין אפשר ליהנות מהשוברים השווים שנותרו ולתרום למטרה טובה:";

export function initShareButton(button) {
  if (!button) return;
  const pageUrl = window.location.href.split("#")[0];
  const text = `${SHARE_MESSAGE}\n${pageUrl}`;
  button.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
}
