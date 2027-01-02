// Google refuses a sign-in that starts in the browser an app opens its links in (403
// `disallowed_useragent`): such a browser lets the app read what is typed into the page. An
// invite link is passed on in a chat, so that is where many of them are first opened.

/** The app whose own browser shows the page: LINE, which can be told to hand the page on, or another. */
export type InAppBrowser = "line" | "other";

// What the browsers of the apps a link is most often passed on in add to the user agent. Android
// marks any page shown inside an app with "; wv)". iOS has no such mark, so there a browser is
// taken for an app's when it names neither Safari nor one of the browsers built on it: Safari,
// and the sheet an app opens Safari in, both say "Safari/".
const APP_MARKS = /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|KAKAOTALK|BytedanceWebview|; wv\)/;
const IOS_DEVICE = /iPhone|iPad|iPod/;
const IOS_BROWSER = /Safari\/|CriOS|FxiOS|EdgiOS|OPiOS/;

/** The app the page is shown inside, or null in a browser Google signs in from. */
export function detectInAppBrowser(userAgent: string): InAppBrowser | null {
  if (/\bLine\//.test(userAgent)) return "line";
  if (APP_MARKS.test(userAgent)) return "other";
  if (IOS_DEVICE.test(userAgent) && !IOS_BROWSER.test(userAgent)) return "other";
  return null;
}

/**
 * The address of the page with the parameter LINE reads as "open this in the device's browser"
 * (https://developers.line.biz/en/docs/line-login/using-line-url-scheme/). LINE takes it off
 * before the browser is handed the address.
 */
export function addressForExternalBrowser(address: string): string {
  const url = new URL(address);
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}
