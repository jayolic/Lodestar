const RSI_HOSTS = new Set([
  "robertsspaceindustries.com",
  "www.robertsspaceindustries.com",
  "static.robertsspaceindustries.com",
  "cdn.robertsspaceindustries.com",
  "media.robertsspaceindustries.com",
]);

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
  "content-security-policy",
  "x-frame-options",
]);

function rewriteHtml(html: string): string {
  let out = html.replace(/<meta[^>]*Content-Security-Policy[^>]*>/gi, "");
  for (const host of RSI_HOSTS) {
    out = out.replaceAll(`https://${host}`, `/r/${host}`);
    out = out.replaceAll(`http://${host}`, `/r/${host}`);
    out = out.replaceAll(`//${host}`, `/r/${host}`);
  }
  return out;
}

function fetchPatchScript(): string {
  return `<script>
(function () {
  function mapUrl(url) {
    if (typeof url !== "string") return url;
    var hosts = [
      "https://robertsspaceindustries.com",
      "https://www.robertsspaceindustries.com",
      "https://static.robertsspaceindustries.com",
      "https://cdn.robertsspaceindustries.com",
      "https://media.robertsspaceindustries.com"
    ];
    for (var i = 0; i < hosts.length; i += 1) {
      if (url.indexOf(hosts[i]) === 0) {
        return "/r/" + hosts[i].replace("https://", "") + url.slice(hosts[i].length);
      }
    }
    return url;
  }
  var originalFetch = window.fetch;
  window.fetch = function (input, init) {
    if (typeof input === "string") input = mapUrl(input);
    else if (input && typeof input.url === "string") input = new Request(mapUrl(input.url), input);
    return originalFetch.call(this, input, init);
  };
  var originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    arguments[1] = mapUrl(String(url));
    return originalOpen.apply(this, arguments);
  };
})();
</script>`;
}

function hologramCropScript(): string {
  return `<script>
(function () {
  function clickExact(label) {
    var nodes = document.querySelectorAll("button, a, [role='tab'], div, span");
    for (var i = 0; i < nodes.length; i += 1) {
      if ((nodes[i].innerText || "").trim() === label) {
        nodes[i].click();
        return true;
      }
    }
    return false;
  }
  function crop() {
    var canvas = document.querySelector("canvas");
    if (!canvas) return false;
    if (canvas.width < 80 || canvas.height < 80) return false;
    var keep = [];
    var node = canvas;
    while (node) {
      keep.push(node);
      node = node.parentElement;
    }
    var all = document.querySelectorAll("body *");
    for (var i = 0; i < all.length; i += 1) {
      var el = all[i];
      if (keep.indexOf(el) !== -1 || el.contains(canvas)) continue;
      el.style.setProperty("display", "none", "important");
    }
    var leftovers = document.querySelectorAll("button, div, span, p, section");
    for (var j = 0; j < leftovers.length; j += 1) {
      var label = (leftovers[j].innerText || "").replace(/\\s+/g, " ").trim();
      if ((label === "CONTROLS" || label.indexOf("CONTROLS") === 0) && !leftovers[j].contains(canvas)) {
        leftovers[j].style.setProperty("display", "none", "important");
      }
    }
    document.documentElement.style.background = "#061018";
    document.body.style.background = "#061018";
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new Event("resize"));
    return true;
  }
  var tries = 0;
  var croppedAt = 0;
  var timer = setInterval(function () {
    tries += 1;
    clickExact("Use necessary cookies only");
    clickExact("Technical specs");
    if (crop()) {
      croppedAt = croppedAt || tries;
      if (tries > croppedAt + 8) clearInterval(timer);
    }
    if (tries > 160) clearInterval(timer);
  }, 350);
})();
</script>`;
}

function injectShipPage(html: string): string {
  const boot = `${fetchPatchScript()}${hologramCropScript()}`;
  if (html.includes("</head>")) return html.replace("</head>", `${boot}</head>`);
  if (html.includes("</body>")) return html.replace("</body>", `${boot}</body>`);
  return boot + html;
}

function targetFor(requestUrl: URL): string | null {
  const hostMatch = requestUrl.pathname.match(/^\/r\/([^/]+)(\/.*)?$/);
  if (hostMatch) {
    const host = hostMatch[1];
    if (!RSI_HOSTS.has(host)) return null;
    return `https://${host}${hostMatch[2] || "/"}${requestUrl.search}`;
  }
  if (
    requestUrl.pathname.startsWith("/en/") ||
    requestUrl.pathname.startsWith("/graphql") ||
    requestUrl.pathname.startsWith("/community-hub/") ||
    requestUrl.pathname.startsWith("/pledge-store/") ||
    requestUrl.pathname.startsWith("/nav/") ||
    requestUrl.pathname.startsWith("/cookie-consent/") ||
    requestUrl.pathname.startsWith("/tag-manager/") ||
    requestUrl.pathname.startsWith("/media/") ||
    requestUrl.pathname.startsWith("/i/")
  ) {
    return `https://robertsspaceindustries.com${requestUrl.pathname}${requestUrl.search}`;
  }
  return null;
}

export async function proxyRsiHologram(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url);
  const target = targetFor(requestUrl);
  if (!target) return new Response("Unknown RSI hologram path", { status: 404 });

  const headers = new Headers();
  const accept = request.headers.get("accept");
  const contentType = request.headers.get("content-type");
  const userAgent = request.headers.get("user-agent");
  if (accept) headers.set("accept", accept);
  if (contentType) headers.set("content-type", contentType);
  headers.set("user-agent", userAgent || "Mozilla/5.0 Lodestar hologram view");
  headers.set("accept-language", "en");

  const method = request.method.toUpperCase();
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
  const upstream = await fetch(target, {
    method,
    headers,
    body,
    redirect: "follow",
  });

  const type = upstream.headers.get("content-type") || "application/octet-stream";
  const outHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) outHeaders.set(key, value);
  });
  outHeaders.set("cache-control", "no-store");
  outHeaders.delete("content-security-policy");
  outHeaders.delete("x-frame-options");

  if (/text\/html/i.test(type)) {
    let html = rewriteHtml(await upstream.text());
    if (requestUrl.pathname.includes("/pledge/ships/")) html = injectShipPage(html);
    else if (html.includes("</head>")) html = html.replace("</head>", `${fetchPatchScript()}</head>`);
    return new Response(html, { status: upstream.status, headers: outHeaders });
  }

  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}
