export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const apiOrigin = JSON.stringify(new URL(request.url).origin);
  const script = `(() => {
    const apiOrigin = ${apiOrigin};
    const source = document.currentScript;
    const businessId = source && source.dataset.business;
    if (!businessId || document.getElementById("avyrova-widget")) return;
    const storageKey = "avyrova:visitor:" + businessId;
    const root = document.createElement("div");
    root.id = "avyrova-widget";
    root.style.cssText = "position:fixed;z-index:2147483647;bottom:20px;right:20px";
    document.body.appendChild(root);
    const shadow = root.attachShadow({ mode: "open" });
    let open = false;
    let sending = false;
    let failedBody = null;
    let token = localStorage.getItem(storageKey) || "";
    let config = {};
    let messages = [];
    const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
    const dimensions = () => config.size === "compact" ? ["330px", "470px"] : config.size === "large" ? ["420px", "650px"] : ["370px", "550px"];
    const render = () => {
      const left = config.position === "bottom-left";
      root.style.left = left ? "20px" : "auto";
      root.style.right = left ? "auto" : "20px";
      const size = dimensions();
      const color = escapeHtml(config.color || "#00A86B");
      shadow.innerHTML = '<style>:host{all:initial}*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,Inter,sans-serif}.launch{min-height:48px;border:0;border-radius:999px;background:' + color + ';color:#fff;padding:14px 18px;font-weight:700;box-shadow:0 12px 30px #001f1540;cursor:pointer}.launch:focus-visible,.compose input:focus-visible,.compose button:focus-visible,.retrybtn:focus-visible{outline:3px solid #6ee7b7;outline-offset:2px}.panel{width:min(' + size[0] + ',calc(100vw - 28px));height:min(' + size[1] + ',calc(100vh - 100px));display:flex;flex-direction:column;border:1px solid #dce7e1;border-radius:20px;overflow:hidden;background:#fff;box-shadow:0 24px 70px #001f1530;animation:up .18s ease}.head{padding:16px;background:' + color + ';color:white}.head b,.head small{display:block}.head small{opacity:.82;margin-top:3px}.feed{flex:1;overflow:auto;padding:16px;background:#f7faf8;display:grid;align-content:start;gap:10px}.m{max-width:82%;padding:10px 12px;border-radius:14px;line-height:1.45;font-size:14px;overflow-wrap:anywhere}.customer{justify-self:end;background:' + color + ';color:white;border-bottom-right-radius:4px}.ai{background:#fff;color:#18221d;border:1px solid #e1ebe5;border-bottom-left-radius:4px}.compose{display:flex;gap:8px;padding:12px;border-top:1px solid #e1ebe5}.compose input{min-width:0;flex:1;border:1px solid #d6e2db;border-radius:11px;padding:10px;outline:none}.compose button{min-width:48px;border:0;border-radius:10px;background:' + color + ';color:#fff;padding:0 13px;font-weight:700;cursor:pointer}.compose button:disabled{opacity:.55;cursor:default}.retry{display:flex;gap:8px;align-items:center;justify-content:center;padding:6px 12px;font-size:12px;color:#b03030}.retrybtn{border:0;border-radius:8px;background:#b03030;color:#fff;padding:6px 12px;font-weight:600;cursor:pointer}.privacy{margin:0;padding:0 12px 10px;font-size:11px;color:#5d6f66;text-align:center;background:#fff}@keyframes up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){.panel{animation:none}}@media(prefers-color-scheme:dark){.panel{background:#15201a;border-color:#2a3a31}.feed{background:#101813}.ai{background:#1b2820;color:#eef7f1;border-color:#2a3a31}.compose{background:#15201a;border-color:#2a3a31}.compose input{background:#101813;color:#eef7f1;border-color:#34473b}.privacy{background:#15201a;color:#9db3a7}}</style>' + (open
        ? '<section class="panel"><header class="head"><b>Ava</b><small>' + escapeHtml(config.name || "AI Assistant") + '</small></header><div class="feed">' + messages.map((message) => '<div class="m ' + (message.sender === "customer" ? "customer" : "ai") + '">' + escapeHtml(message.body) + '</div>').join("") + '</div>' + (failedBody ? '<div class="retry" role="alert"><span>Message not sent.</span><button type="button" class="retrybtn">Retry</button></div>' : '') + '<form class="compose"><input aria-label="Message Ava" placeholder="Type a message…" autocomplete="off"/><button' + (sending ? " disabled" : "") + '>' + (sending ? "…" : "Send") + '</button></form><p class="privacy">Details you share are used only to answer you and arrange your booking.</p></section>'
        : '<button class="launch">' + escapeHtml(config.launcherLabel || "Ava AI Assistant") + '</button>');
      const feed = shadow.querySelector(".feed");
      if (feed) feed.scrollTop = feed.scrollHeight;
      const send = async (body) => {
        if (sending || !body) return;
        sending = true; failedBody = null; render();
        try {
          const response = await fetch(apiOrigin + "/api/widget/message", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ businessId, visitorToken: token, message: body }) });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          token = data.visitorToken; localStorage.setItem(storageKey, token);
          if (data.response) messages.push({ sender: "ai", body: data.response });
        } catch { failedBody = body; }
        sending = false; render();
      };
      if (!open) shadow.querySelector(".launch").onclick = () => { open = true; render(); };
      else {
        shadow.querySelector("form").onsubmit = (event) => { event.preventDefault(); if (sending) return; const input = shadow.querySelector("input"); const body = input.value.trim(); if (!body) return; input.value = ""; messages.push({ sender: "customer", body }); send(body); };
        const retry = shadow.querySelector(".retrybtn");
        if (retry) retry.onclick = () => { const body = failedBody; failedBody = null; send(body); };
      }
    };
    fetch(apiOrigin + "/api/widget/bootstrap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ businessId, visitorToken: token }) })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error); return data; })
      .then((data) => { token = data.visitorToken; localStorage.setItem(storageKey, token); config = { name: data.business.name, ...data.business }; messages = (data.messages || []).map((message) => ({ sender: message.sender_type === "customer" ? "customer" : "ai", body: message.body })); if (!messages.length) messages = [{ sender: "ai", body: config.welcomeMessage }]; render(); })
      .catch(() => { config = { name: "Ava", color: "#00A86B", launcherLabel: "Widget unavailable" }; messages = [{ sender: "ai", body: "This chat could not be loaded. Refresh the page or contact the business directly." }]; render(); });
  })();`;
  return new Response(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control":
        process.env.NODE_ENV === "production"
          ? "public, max-age=3600"
          : "no-store",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
