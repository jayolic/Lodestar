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

function rewriteRsiUrls(text: string): string {
  let out = text;
  for (const host of RSI_HOSTS) {
    out = out.replaceAll(`https://${host}`, `/r/${host}`);
    out = out.replaceAll(`http://${host}`, `/r/${host}`);
    out = out.replaceAll(`//${host}`, `/r/${host}`);
  }
  return out;
}

function rewriteHtml(html: string): string {
  return rewriteRsiUrls(html.replace(/<meta[^>]*Content-Security-Policy[^>]*>/gi, ""));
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
      var protocolRelative = hosts[i].replace("https:", "");
      if (url.indexOf(protocolRelative) === 0) {
        return "/r/" + protocolRelative.slice(2) + url.slice(protocolRelative.length);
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

export function hologramCropScript(): string {
  return `<script>
(function () {
  Element.prototype.scrollIntoView = function () {
    try {
      var rect = this.getBoundingClientRect();
      window.scrollTo(0, Math.max(0, (window.scrollY || 0) + rect.top - 24));
    } catch (err) {}
  };
  function clickExact(label) {
    var nodes = document.querySelectorAll("button, a, [role='tab'], div, span");
    for (var i = 0; i < nodes.length; i += 1) {
      if ((nodes[i].innerText || "").trim() === label) {
        if (nodes[i].classList && nodes[i].classList.contains("-isSelected")) return true;
        nodes[i].click();
        return true;
      }
    }
    return false;
  }
  function sizePlaceholder(node, minH) {
    if (!node) return;
    node.style.display = "block";
    node.style.width = "100%";
    node.style.minHeight = minH + "px";
    if (!node.children.length) node.style.height = minH + "px";
  }
  function primeViewer() {
    var minH = Math.max((window.innerHeight || 720) - 24, 480);
    sizePlaceholder(document.querySelector('[data-rsi-component="ShipDetailPage"]'), minH);
    var host = document.querySelector(".o-holoviewerOverview__holoviewer");
    var placeholder = document.querySelector('[data-rsi-component="Holoviewer"]');
    if (host) {
      host.style.minHeight = minH + "px";
      host.style.height = minH + "px";
      host.style.width = "100%";
    }
    sizePlaceholder(placeholder, minH);
    var target = placeholder || host || document.querySelector('[data-rsi-component="ShipDetailPage"]');
    if (!target) return;
    var rect = target.getBoundingClientRect();
    if (rect.height < 80 || rect.top < -8 || rect.bottom > (window.innerHeight || 720) + 8) {
      window.scrollTo(0, Math.max(0, (window.scrollY || 0) + rect.top));
    }
  }
  function coverOrbit(canvas) {
    var hit = document.querySelector(".m-orbitControlHitzone");
    var viewer = canvas.closest(".c-holoViewer") || canvas.parentElement;
    if (viewer) {
      viewer.style.position = "relative";
      viewer.style.width = "100%";
      viewer.style.height = "100%";
    }
    if (!hit) return;
    hit.style.setProperty("display", "block", "important");
    hit.style.setProperty("position", "absolute", "important");
    hit.style.setProperty("inset", "0", "important");
    hit.style.setProperty("top", "0", "important");
    hit.style.setProperty("right", "0", "important");
    hit.style.setProperty("bottom", "0", "important");
    hit.style.setProperty("left", "0", "important");
    hit.style.setProperty("width", "100%", "important");
    hit.style.setProperty("height", "100%", "important");
    hit.style.setProperty("pointer-events", "auto", "important");
    hit.style.setProperty("touch-action", "none", "important");
    hit.style.cursor = "grab";
    hit.style.setProperty("z-index", "900", "important");
    if (!hit.dataset.lodestarOrbitWatch) {
      hit.dataset.lodestarOrbitWatch = "1";
      var watching = false;
      var observer = new MutationObserver(function () {
        if (watching) return;
        watching = true;
        coverOrbit(canvas);
        watching = false;
      });
      observer.observe(hit, { attributes: true, attributeFilter: ["style", "class"] });
    }
  }
  function fillViewer(canvas) {
    var node = canvas.parentElement;
    while (node && node !== document.body) {
      node.style.minHeight = "0px";
      node.style.width = "100%";
      node.style.height = "100%";
      node.style.maxWidth = "none";
      node.style.maxHeight = "none";
      node = node.parentElement;
    }
    canvas.style.minHeight = "0px";
    canvas.style.pointerEvents = "auto";
    canvas.style.touchAction = "none";
    canvas.style.cursor = "grab";
    canvas.style.transform = "none";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    coverOrbit(canvas);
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
      if (el.classList && el.classList.contains("m-orbitControlHitzone")) continue;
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
    document.documentElement.style.height = "100%";
    document.body.style.background = "#061018";
    document.body.style.overflow = "hidden";
    document.body.style.height = "100%";
    document.body.style.margin = "0";
    fillViewer(canvas);
    if (!canvas.dataset.lodestarSized) {
      canvas.dataset.lodestarSized = "1";
      window.dispatchEvent(new Event("resize"));
    }
    return true;
  }
  var tries = 0;
  var croppedAt = 0;
  var timer = setInterval(function () {
    tries += 1;
    clickExact("Use necessary cookies only");
    clickExact("Technical specs");
    if (!document.querySelector("canvas")) primeViewer();
    if (crop()) croppedAt = croppedAt || tries;
    if (tries > 240) clearInterval(timer);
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
