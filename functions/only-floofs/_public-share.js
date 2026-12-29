// Only render metadata after the public API response matches the shared item.
export function shareKey(value) {
  try {
    const key = decodeURIComponent(String(value ?? "")).replace(/^orig#/, "orig_");
    return /^[A-Za-z0-9_-]{1,128}$/.test(key) ? key : "";
  } catch {
    return "";
  }
}

export function visible(row) {
  return !!row && !row.isPrivate && !row.petPrivate && !row.hidden &&
    !row.ghosted && !row.suspended && !row.duplicateOf && !row.deleted &&
    !row.deletedAt && (row.visibility === undefined || row.visibility === "public") &&
    (row.moderation === undefined || row.moderation === "approved");
}

export function publicPost(post) {
  return visible(post) && post.moderation === "approved" && visible(post.pet) &&
    post.pet.isPrivate === false && !!post.id && shareKey(post.id) === post.id;
}

// Do not cache previews across visibility changes or send the shared URL as a referrer.
export function shareResponse(html) {
  return new Response(html || `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Link unavailable · Only Floofs</title>
<style>
body{margin:0;background:#101018;color:#fff;min-height:100svh;display:grid;place-items:center;font:17px/1.5 system-ui}
main{padding:24px;max-width:24rem;text-align:center}h1{line-height:1.15;font-size:1.75rem}
strong{color:#ff86b9}p{color:#d7d6e1}a{display:inline-block;background:#43efcb;color:#101018;
padding:12px 22px;border-radius:2rem;font-weight:700;text-decoration:none}
</style></head><body><main><strong>Only Floofs</strong><h1>This link is unavailable</h1>
<p>You can still meet the pets who won recent photo contests.</p>
<a href="/only-floofs/champions">See recent winners</a></main></body></html>`, {
    status: html ? 200 : 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
