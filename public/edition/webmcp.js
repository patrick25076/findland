// WebMCP: FindLand's read tools for a browser agent on this page (navigator.modelContext, Chrome's early preview).
// Nothing happens in a browser without it. The tools come from the connector's own OpenAPI file, so this list never
// falls behind, and each call is a plain GET to https://mcp.findland.app/v1/<tool>. Read only: booking, cancelling
// and answering an offer stay on the MCP connector, where the assistant shows the person what is being asked first.
(function () {
  "use strict";
  var mc = typeof navigator !== "undefined" ? navigator.modelContext : undefined;
  if (!mc || (typeof mc.registerTool !== "function" && typeof mc.provideContext !== "function")) return;

  var BASE = "https://mcp.findland.app";
  // Every call gives up after 20 seconds, so a slow answer never hangs the agent.
  function within(ms) { return typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined; }
  var NAME = /^[a-z][a-z0-9_]{1,63}$/;

  function schemaOf(op) {
    var props = {}, need = [];
    (op.parameters || []).forEach(function (p) {
      if (!p || p.in !== "query" || typeof p.name !== "string") return;
      var s = Object.assign({}, p.schema || { type: "string" });
      if (p.description) s.description = String(p.description).slice(0, 300);
      props[p.name] = s;
      if (p.required) need.push(p.name);
    });
    return { type: "object", properties: props, required: need };
  }

  function call(name) {
    return function (args) {
      var q = new URLSearchParams();
      Object.keys(args || {}).forEach(function (k) {
        var v = args[k];
        if (v === undefined || v === null || v === "") return;
        q.set(k, Array.isArray(v) ? v.join(",") : String(v));
      });
      return fetch(BASE + "/v1/" + name + "?" + q.toString(), { headers: { accept: "application/json" }, credentials: "omit", signal: within(20000) })
        .then(function (r) { return r.json(); })
        .then(function (env) {
          var text = String((env && env.say) || "No answer.");
          return { content: [{ type: "text", text: text }, { type: "text", text: JSON.stringify(env) }] };
        })
        .catch(function () {
          return { content: [{ type: "text", text: "FindLand could not be reached. Try again in a minute." }], isError: true };
        });
    };
  }

  fetch(BASE + "/openapi.json", { credentials: "omit", signal: within(10000) })
    .then(function (r) { return r.json(); })
    .then(function (spec) {
      var tools = [];
      Object.keys((spec && spec.paths) || {}).forEach(function (path) {
        var op = spec.paths[path] && spec.paths[path].get, name = path.replace(/^\/v1\//, "");
        if (!op || !NAME.test(name)) return;
        tools.push({
          name: "findland_" + name,
          description: String(op.description || op.summary || name).slice(0, 1500),
          inputSchema: schemaOf(op),
          annotations: { readOnlyHint: true },
          execute: call(name)
        });
      });
      if (!tools.length) return;
      if (typeof mc.registerTool === "function") tools.forEach(function (t) { try { mc.registerTool(t); } catch (e) {} });
      else mc.provideContext({ tools: tools });
    })
    .catch(function () {});
})();
