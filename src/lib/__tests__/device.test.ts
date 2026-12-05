import { describe, it, expect } from "vitest";
import { inAppBrowserFromUA, openInBrowserHref } from "../device";

const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IG_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; en_IN; en; scale=3.00; 1179x2556; 652087131)";
const FB_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.27.68;]";
const WEBVIEW_ANDROID =
  "Mozilla/5.0 (Linux; Android 13; SM-A536E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36";
const WEBVIEW_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

describe("in-app browser detection", () => {
  it("lets real browsers through", () => {
    expect(inAppBrowserFromUA(SAFARI)).toBeNull();
    expect(inAppBrowserFromUA(CHROME_ANDROID)).toBeNull();
    expect(inAppBrowserFromUA("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15")).toBeNull();
  });
  it("names the app when it can", () => {
    expect(inAppBrowserFromUA(IG_IOS)).toEqual({ app: "Instagram", os: "ios" });
    expect(inAppBrowserFromUA(FB_ANDROID)).toEqual({ app: "Facebook", os: "android" });
  });
  it("catches unnamed web views but not home-screen apps", () => {
    expect(inAppBrowserFromUA(WEBVIEW_ANDROID)).toEqual({ app: "", os: "android" });
    expect(inAppBrowserFromUA(WEBVIEW_IOS)).toEqual({ app: "", os: "ios" });
    expect(inAppBrowserFromUA(WEBVIEW_IOS, true)).toBeNull();
  });
  it("builds a reopen link for each phone", () => {
    const href = "https://wrapped.example/start?app=apple";
    expect(openInBrowserHref(href, "ios")).toBe("x-safari-https://wrapped.example/start?app=apple");
    expect(openInBrowserHref(href, "android")).toMatch(/^intent:\/\/wrapped\.example\/start\?app=apple#Intent;scheme=https;package=com\.android\.chrome;/);
  });
});
