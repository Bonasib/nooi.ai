// OAuth "Connect account" for each platform. Tokens are stored server-side per user.
import crypto from "crypto";
import { ask, err, base, NAME } from "./send388.js";
import { save } from "../lib/store.js";
import { readFetch } from "../lib/once387.js";   // (every request ends)
const V = () => process.env.META_GRAPH_VERSION || "v21.0";
const redirect = (p) => (process.env.OAUTH_REDIRECT_BASE || process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "") + "/v1/oauth/" + p + "/callback";
const b64url = (b) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const form = (o) => new URLSearchParams(o).toString();

export const OAUTH = {
  instagram: { configured: () => !!process.env.META_APP_ID, alias: "meta" },
  facebook: { configured: () => !!process.env.META_APP_ID, alias: "meta" },
  meta: {
    configured: () => !!process.env.META_APP_ID,
    authUrl: (state) => `https://www.facebook.com/${V()}/dialog/oauth?` + form({ client_id: process.env.META_APP_ID, redirect_uri: redirect("meta"), state, scope: "pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish,business_management" }),
    async exchange(code) {
      const t = await (await readFetch(`https://graph.facebook.com/${V()}/oauth/access_token?` + form({ client_id: process.env.META_APP_ID, client_secret: process.env.META_APP_SECRET, redirect_uri: redirect("meta"), code }))).json();
      if (!t.access_token) throw new Error("Meta: " + JSON.stringify(t.error || t));
      const pages = await (await readFetch(`https://graph.facebook.com/${V()}/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${t.access_token}`)).json();
      const page = (pages.data || [])[0];
      if (!page) throw new Error("No Facebook Page found on this account");
      const acc = { facebook: { pageId: page.id, name: page.name, token: page.access_token } };
      if (page.instagram_business_account) acc.instagram = { igUserId: page.instagram_business_account.id, token: page.access_token, name: page.name };
      return acc;
    }
  },
  tiktok: {
    configured: () => !!process.env.TIKTOK_CLIENT_KEY,
    authUrl: (state) => "https://www.tiktok.com/v2/auth/authorize/?" + form({ client_key: process.env.TIKTOK_CLIENT_KEY, response_type: "code", scope: "user.info.basic,video.publish,video.upload", redirect_uri: redirect("tiktok"), state }),
    async exchange(code) {
      const t = await (await readFetch("https://open.tiktokapis.com/v2/oauth/token/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form({ client_key: process.env.TIKTOK_CLIENT_KEY, client_secret: process.env.TIKTOK_CLIENT_SECRET, code, grant_type: "authorization_code", redirect_uri: redirect("tiktok") }) })).json();
      if (!t.access_token) throw new Error("TikTok: " + JSON.stringify(t));
      return { tiktok: { token: t.access_token, refresh: t.refresh_token, expires: Date.now() + (t.expires_in || 0) * 1000, openId: t.open_id } };
    }
  },
  youtube: {
    configured: () => !!process.env.GOOGLE_CLIENT_ID,
    authUrl: (state) => "https://accounts.google.com/o/oauth2/v2/auth?" + form({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirect("youtube"), response_type: "code", scope: "https://www.googleapis.com/auth/youtube.upload", access_type: "offline", prompt: "consent", state }),
    async exchange(code) {
      const t = await (await readFetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form({ code, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: redirect("youtube"), grant_type: "authorization_code" }) })).json();
      if (!t.access_token) throw new Error("Google: " + JSON.stringify(t));
      return { youtube: { token: t.access_token, refresh: t.refresh_token, expires: Date.now() + (t.expires_in || 0) * 1000 } };
    }
  },
  x: {
    configured: () => !!process.env.X_CLIENT_ID, pkce: true,
    authUrl: (state, challenge) => "https://x.com/i/oauth2/authorize?" + form({ response_type: "code", client_id: process.env.X_CLIENT_ID, redirect_uri: redirect("x"), scope: "tweet.read tweet.write users.read media.write offline.access", state, code_challenge: challenge, code_challenge_method: "S256" }),
    async exchange(code, verifier) { return { x: tokenOf(await tokenCall("x", { code, grant_type: "authorization_code", redirect_uri: redirect("x"), code_verifier: verifier })) }; }
  },
  // LINKEDIN_ORGANIZATION=1: posts go to the first company page the person administers (the app needs LinkedIn's Community Management
  // API for w_organization_social / r_organization_admin); without it, to the person's own profile
  linkedin: {
    configured: () => !!process.env.LINKEDIN_CLIENT_ID,
    authUrl: (state) => "https://www.linkedin.com/oauth/v2/authorization?" + form({ response_type: "code", client_id: process.env.LINKEDIN_CLIENT_ID, redirect_uri: redirect("linkedin"), state, scope: "openid profile w_member_social" + (process.env.LINKEDIN_ORGANIZATION === "1" ? " w_organization_social r_organization_admin" : "") }),
    async exchange(code) { const t = tokenOf(await tokenCall("linkedin", { grant_type: "authorization_code", code, redirect_uri: redirect("linkedin") })); return { linkedin: { ...t, ...(await linkedinMe(t.token)) } }; }
  },
  // Snapchat's Public Profile API is open to allow-listed apps only (https://developers.snap.com/api/marketing-api/Public-Profile-API/GetStarted):
  // it stays "not connected" until the owner has the approval and says so with SNAPCHAT_PROFILE_API=1
  snapchat: {
    configured: () => !!process.env.SNAPCHAT_CLIENT_ID && process.env.SNAPCHAT_PROFILE_API === "1",
    authUrl: (state) => "https://accounts.snapchat.com/login/oauth2/authorize?" + form({ response_type: "code", client_id: process.env.SNAPCHAT_CLIENT_ID, redirect_uri: redirect("snapchat"), state, scope: "snapchat-profile-api" }),
    async exchange(code) { const t = tokenOf(await tokenCall("snapchat", { grant_type: "authorization_code", code, redirect_uri: redirect("snapchat") })); return { snapchat: { ...t, ...(await snapProfile(t.token)) } }; }
  }
};
// ---- v388: X, LinkedIn, Snapchat — a token from a code or from a refresh token
const TOKEN = { x: () => [base("X_API_BASE", "https://api.x.com") + "/2/oauth2/token", "X_CLIENT_ID", "X_CLIENT_SECRET"],
  linkedin: () => [base("LINKEDIN_AUTH_BASE", "https://www.linkedin.com") + "/oauth/v2/accessToken", "LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],
  snapchat: () => [base("SNAPCHAT_AUTH_BASE", "https://accounts.snapchat.com") + "/login/oauth2/access_token", "SNAPCHAT_CLIENT_ID", "SNAPCHAT_CLIENT_SECRET"] };
async function tokenCall(p, body) {
  const [url, idk, sk] = TOKEN[p](), id = process.env[idk] || "", secret = process.env[sk] || "";
  const basic = p === "x" && secret ? { Authorization: "Basic " + Buffer.from(id + ":" + secret).toString("base64") } : {};
  const { d } = await ask(p, url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", ...basic }, body: form({ ...body, client_id: id, ...(p === "x" ? {} : { client_secret: secret }) }) }, null, 30000);
  if (!d.access_token) throw err(`${NAME[p][0]} didn't give access — try connecting it again.`, `لم يمنح ${NAME[p][1]} الإذن — حاول ربطه من جديد.`);
  return d;
}
const tokenOf = (t) => ({ token: t.access_token, ...(t.refresh_token ? { refresh: t.refresh_token } : {}), ...(+t.expires_in > 0 ? { expires: Date.now() + t.expires_in * 1000 } : {}) });
export const linkedinHeaders = (token) => ({ Authorization: "Bearer " + token, "LinkedIn-Version": process.env.LINKEDIN_VERSION || "202611", "X-Restli-Protocol-Version": "2.0.0" });   // (LinkedIn supports a version about a year)
export async function linkedinMe(token) {
  const api = base("LINKEDIN_API_BASE", "https://api.linkedin.com"), me = (await ask("linkedin", api + "/v2/userinfo", { headers: { Authorization: "Bearer " + token } })).d;
  if (!me.sub) throw err("LinkedIn didn't say who you are — connect it again.", "لم يحدّد لينكدإن حسابك — اربطه من جديد.");
  const out = { personId: me.sub, name: me.name || "" };
  if (process.env.LINKEDIN_ORGANIZATION === "1") { const o = (await ask("linkedin", api + "/rest/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED", { headers: linkedinHeaders(token) })).d.elements?.[0]; const org = o && (o.organization || o.organizationTarget); if (org) out.org = org; }
  return out;
}
export async function snapProfile(token) {
  const d = (await ask("snapchat", base("SNAPCHAT_API_BASE", "https://businessapi.snapchat.com") + "/v1/public_profiles/my_profile", { headers: { Authorization: "Bearer " + token } })).d, p = d.public_profile || d.public_profiles?.[0]?.public_profile;
  if (!p || !p.id) throw err("This Snapchat account has no public profile — create one in Snapchat, then connect it again.", "لا يوجد ملف عام لحساب سناب شات هذا — أنشئه في سناب شات ثم اربطه من جديد.");
  return { profileId: p.id, name: p.display_name || "" };
}
export function pkcePair() { const verifier = b64url(crypto.randomBytes(32)); return { verifier, challenge: b64url(crypto.createHash("sha256").update(verifier).digest()) }; }

// one refresh at a time for an account: X gives a new refresh token each time and the old one stops working
const REFRESH = new WeakMap();
export function freshToken(platform, acc) {
  if (!acc) return Promise.resolve(undefined);
  if (!acc.expires || acc.expires - Date.now() > 60e3) return Promise.resolve(acc.token);
  if (!acc.refresh) return acc.expires > Date.now() || !TOKEN[platform] ? Promise.resolve(acc.token) : Promise.reject(expired(platform));
  if (!REFRESH.has(acc)) REFRESH.set(acc, refresh(platform, acc).finally(() => REFRESH.delete(acc)));
  return REFRESH.get(acc);
}
const expired = (p) => err(`The ${NAME[p][0]} connection has expired — connect ${NAME[p][0]} again, then publish.`, `انتهت صلاحية الربط مع ${NAME[p][1]} — اربطه من جديد ثم انشر.`);
async function refresh(platform, acc) {
  if (TOKEN[platform]) { let t; try { t = await tokenCall(platform, { grant_type: "refresh_token", refresh_token: acc.refresh }); } catch (e) { if (e.network || e.status >= 429) throw e; throw expired(platform); }
    Object.assign(acc, tokenOf(t)); save(); return acc.token; }
  if (platform === "youtube") {
    const t = await (await readFetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, refresh_token: acc.refresh, grant_type: "refresh_token" }) })).json();
    if (t.access_token) { acc.token = t.access_token; acc.expires = Date.now() + t.expires_in * 1000; save(); }
  } else if (platform === "tiktok") {
    const t = await (await readFetch("https://open.tiktokapis.com/v2/oauth/token/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form({ client_key: process.env.TIKTOK_CLIENT_KEY, client_secret: process.env.TIKTOK_CLIENT_SECRET, grant_type: "refresh_token", refresh_token: acc.refresh }) })).json();
    if (t.access_token) { acc.token = t.access_token; acc.refresh = t.refresh_token || acc.refresh; acc.expires = Date.now() + t.expires_in * 1000; save(); }
  }
  return acc.token;
}
