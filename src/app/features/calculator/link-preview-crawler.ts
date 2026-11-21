// This module is bundled into the share worker, which must not pull in Angular.

/**
 * Tokens that only a crawler sends. A bare brand name ("twitter", "pinterest") is not
 * one of them: the in-app browser of that brand sends it too ("Twitter for iPhone",
 * "TwitterAndroid", "Pinterest/iOS"), and a person in that browser must get the app.
 * The crawlers of those brands all carry "bot" ("Twitterbot", "Discordbot",
 * "TelegramBot", "Slackbot", "Pinterestbot"). The WhatsApp crawler carries no "bot", so
 * it is matched by the start of its user agent ("WhatsApp/2.23.20.0 A").
 */
const CRAWLER_UA = /bot|crawl|spider|preview|facebookexternalhit|embedly|vkshare|^whatsapp\//i;

/** True for a crawler that fetches a pasted link to build its preview card. */
export function isLinkPreviewCrawler(userAgent: string): boolean {
  return CRAWLER_UA.test(userAgent);
}
