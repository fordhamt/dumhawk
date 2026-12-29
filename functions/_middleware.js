// Root Pages middleware: serve AASA with application/json AND proxy
// Graftborn shared duel links (/graftborn/d/*) so iMessage/Discord show
// live dynamic creature portraits while Universal Links open the native app.
const AASA = {"applinks":{"details":[{"appIDs":["6H84MW6HH2.com.onlyfloofs.app"],"components":[{"/":"/only-floofs/p/*","comment":"Open a shared post in the app"},{"/":"/only-floofs/adopt/*","comment":"Open a shared adoptable pet listing in the app"},{"/":"/only-floofs/join/*","comment":"Redeem a co-owner invite in the app"},{"/":"/only-floofs/","?":{"ref":"*"},"comment":"Referral invite links (?ref=CODE) open the app so the code auto-redeems"}]},{"appIDs":["6H84MW6HH2.game.graftborn.app"],"components":[{"/":"/graftborn/d/*","comment":"Open shared Graftborn duel challenge in app"},{"/":"/graftborn/live/*","comment":"Open Graftborn live mode deep link"}]},{"appIDs":["6H84MW6HH2.com.critterderby.app.ios"],"components":[{"/":"/critter-derby/join","comment":"Open Critter Derby friend room"},{"/":"/critter-derby/join/*","comment":"Open Critter Derby friend room by code"},{"/":"/critter-derby/invite","comment":"Open Critter Derby friend invite"},{"/":"/critter-derby/invite/*","comment":"Open Critter Derby friend invite by code"},{"/":"/critter-derby/ghost","comment":"Open Critter Derby rival ghost challenge"},{"/":"/critter-derby/ghost/*","comment":"Open Critter Derby rival ghost challenge by id"},{"/":"/critter-derby/track","comment":"Open Critter Derby custom track"},{"/":"/critter-derby/track/*","comment":"Open Critter Derby custom track by code"},{"/":"/critter-derby/gift","comment":"Claim Critter Derby postcard gift"},{"/":"/critter-derby/gift/*","comment":"Claim Critter Derby postcard gift by code"},{"/":"/critter-derby/settle-it","comment":"Open Critter Derby Settle It mode"},{"/":"/critter-derby/settle-it/*","comment":"Open Critter Derby Settle It deep link"},{"/":"/critter-derby/club","comment":"Open Critter Derby club invite"},{"/":"/critter-derby/club/*","comment":"Open Critter Derby club invite by code"},{"/":"/critter-derby/twitch","comment":"Open Critter Derby Twitch stream mode"},{"/":"/critter-derby/twitch/*","comment":"Open Critter Derby Twitch stream deep link"}]}]},"appclips":{"apps":["6H84MW6HH2.com.onlyfloofs.app.Clip"]}};
const GRAFTBORN_REALM = "https://dwetgjb2yajhn.cloudfront.net";

export async function onRequest(context) {
  const { pathname } = new URL(context.request.url);
  if (pathname === "/.well-known/apple-app-site-association") {
    return new Response(JSON.stringify(AASA), {
      headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" }
    });
  }
  if (pathname.startsWith("/graftborn/d/")) {
    const rest = pathname.slice("/graftborn/d/".length);
    const upstream = await fetch(GRAFTBORN_REALM + "/d/" + rest, {
      method: context.request.method === "HEAD" ? "HEAD" : "GET"
    });
    const headers = new Headers(upstream.headers);
    headers.set("cache-control", rest.endsWith(".png") ? "public, max-age=86400" : "public, max-age=300");
    return new Response(upstream.body, { status: upstream.status, headers });
  }
  return context.next();
}
