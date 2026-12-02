#!/usr/bin/env node
// Checks the ChatGPT plugin package against OpenAI's published limits, then zips it for upload.
// Run from anywhere: node chatgpt-plugin/build.mjs  ->  chatgpt-plugin/dist/pixie-vacations-plugin.zip
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const plugin = JSON.parse(fs.readFileSync(path.join(dir, "plugin.json"), "utf8"));
const mcp = JSON.parse(fs.readFileSync(path.join(dir, "mcp.json"), "utf8"));
const problems = [];
const need = (ok, msg) => { if (!ok) problems.push(msg); };
const maxLen = (v, n, label) => need(typeof v === "string" && v.length > 0 && v.length <= n, `${label}: required, at most ${n} characters (has ${v?.length ?? 0})`);
const https = (v, label) => need(typeof v === "string" && /^https:\/\/[^@\s]+$/.test(v) && v.length <= 1024, `${label}: must be an https URL`);

// Agent Plugins manifest (agent-plugins.org/schemas/1.0.0)
need(plugin.$schema === "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", "plugin.json $schema");
need(/^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(plugin.name) && plugin.name.length <= 64, "name: lowercase letters, numbers, single hyphens");
need(/^\d+\.\d+\.\d+$/.test(plugin.version), "version: semantic version like 1.0.0");
need((plugin.keywords || []).length <= 25, "keywords: at most 25");
const allowedTop = ["$schema", "name", "version", "description", "author", "homepage", "repository", "license", "keywords", "extensions"];
for (const k of Object.keys(plugin)) need(allowedTop.includes(k), `plugin.json: unknown top-level field ${k}`);

// OpenAI listing fields
const oa = plugin.extensions?.["com.openai"] || {};
const ui = oa.interface || {};
maxLen(ui.displayName, 30, "displayName");
maxLen(ui.shortDescription, 30, "shortDescription");
maxLen(ui.longDescription, 4000, "longDescription");
maxLen(ui.developerName, 80, "developerName");
need(typeof ui.category === "string" && ui.category, "category: required");
for (const k of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) https(ui[k], k);
const prompts = [].concat(ui.defaultPrompt || []);
need(prompts.length <= 3 && new Set(prompts).size === prompts.length, "defaultPrompt: up to 3, no repeats");
for (const p of prompts) need(p.length <= 128 && !p.includes("@"), `defaultPrompt too long or has an @mention: ${p}`);
for (const [k, minRatio, bg] of [["brandColor", 2, [255, 255, 255]], ["brandColorDark", 2, [33, 33, 33]]]) {
  if (!ui[k]) continue;
  need(/^#[0-9A-Fa-f]{6}$/.test(ui[k]), `${k}: #RRGGBB`);
  const lum = (rgb) => { const c = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const rgb = [1, 3, 5].map(i => parseInt(ui[k].slice(i, i + 2), 16));
  const [a, b] = [lum(rgb), lum(bg)].sort((x, y) => y - x);
  need((a + 0.05) / (b + 0.05) >= minRatio, `${k}: contrast below ${minRatio}:1`);
}
// No pricing, discounts or promotions in listing text (OpenAI plugin guideline 1.3); no "same price" (Pixie PLAYBOOK).
const listing = [ui.displayName, ui.shortDescription, ui.longDescription, ...prompts].join(" ");
for (const w of ["discount", "promo", "deal", "sale", "free", "cheap", "lowest", "best price", "same price", "no fee", "official"]) {
  need(!listing.toLowerCase().includes(w.toLowerCase()), `listing text mentions "${w.trim()}"`);
}
// Guideline 1.3: don't append "MCP", "MCP Server" or "Plugin" to the name.
need(!/\b(mcp|plugin)\b/i.test(ui.displayName || ""), "displayName must not include MCP or Plugin");

// Icons: files exist, square PNG, at least 48 px (checked from the PNG header)
for (const k of ["logo", "composerIcon"]) {
  const rel = ui[k];
  need(typeof rel === "string" && rel.startsWith("./"), `${k}: ./ path required`);
  const file = rel && path.join(dir, rel);
  if (!file || !fs.existsSync(file)) { problems.push(`${k}: file missing (${rel})`); continue; }
  const buf = fs.readFileSync(file);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  need(buf.slice(1, 4).toString() === "PNG", `${k}: PNG expected`);
  need(w === h && w >= 48 && w <= 4096 && buf.length <= 5 * 1024 * 1024, `${k}: square 48-4096 px, under 5 MiB (is ${w}x${h})`);
}

// Review information: exactly 5 positive and 3 negative test cases for the first MCP review
const tc = oa.review?.test_cases || {};
need((tc.positive || []).length === 5, "review.test_cases.positive: exactly 5");
need((tc.negative || []).length === 3, "review.test_cases.negative: exactly 3");
for (const c of tc.positive || []) for (const k of ["description", "prompt", "tools_triggered", "expected_behavior"]) need(c[k], `positive case missing ${k}: ${c.description}`);
for (const c of tc.negative || []) for (const k of ["description", "prompt"]) need(c[k], `negative case missing ${k}`);
for (const k of ["test_credentials", "reviewer_instructions"]) need(!(k in (oa.review || {})), `review.${k} must not be in the ZIP (enter it in the portal)`);
const toolNames = new Set((await import("../pixie-mcp-server.js").catch(() => ({ TOOL_SCHEMAS: [] }))).TOOL_SCHEMAS?.map(t => t.name) || []);
for (const c of tc.positive || []) for (const t of c.tools_triggered.split(",").map(s => s.trim())) need(toolNames.size === 0 || toolNames.has(t), `test case names an unknown tool: ${t}`);
if (!oa.review?.demo_recording_url) console.warn("NOTE: review.demo_recording_url is not set yet. Required before submitting for review (can be added after the first upload).");

// mcp.json: exactly one remote server, https, no headers, no auth block (the server is public)
const servers = Object.entries(mcp.mcpServers || {});
need(mcp.$schema === "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json", "mcp.json $schema");
need(servers.length === 1, "mcp.json: exactly one MCP server");
for (const [name, s] of servers) {
  need(s.type === "streamable-http", `${name}: type streamable-http`);
  https(s.url, `${name}.url`);
  need(!s.headers || Object.keys(s.headers).length === 0, `${name}: public submission rejects server headers`);
  for (const k of Object.keys(s)) need(["type", "url", "headers"].includes(k), `${name}: unknown field ${k}`);
}

if (problems.length) {
  console.error("Package check FAILED:\n- " + problems.join("\n- "));
  process.exit(1);
}

const out = path.join(dir, "dist", "pixie-vacations-plugin.zip");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.rmSync(out, { force: true });
execFileSync("zip", ["-q", "-X", "-r", out, "plugin.json", "mcp.json", "assets", "-x", "*.DS_Store"], { cwd: dir });
console.log(`Package check passed. ZIP: ${out}`);
console.log(execFileSync("unzip", ["-l", out]).toString());
