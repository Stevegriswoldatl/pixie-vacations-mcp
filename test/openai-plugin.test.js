// OpenAI plugin directory requirements: tool annotations, domain-check token, no personal-data inputs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadServer } from "./helpers.js";

const { tools, TOOL_SCHEMAS, openaiChallengeToken } = await loadServer();

test("every tool sets readOnlyHint, destructiveHint and openWorldHint as explicit booleans", () => {
  for (const t of TOOL_SCHEMAS) {
    const a = t.annotations;
    assert.ok(a, `${t.name} has annotations`);
    for (const k of ["readOnlyHint", "destructiveHint", "openWorldHint"]) {
      assert.equal(typeof a[k], "boolean", `${t.name}.${k}`);
    }
    assert.equal(a.readOnlyHint, true, `${t.name} only reads`);
    assert.equal(a.destructiveHint, false, `${t.name} changes nothing`);
    assert.ok(a.title, `${t.name} has a title`);
    assert.ok(t.description && t.description.trim(), `${t.name} has a description`);
    assert.ok(tools[t.name], `${t.name} has a handler`);
  }
});

test("tools that read live websites are marked open-world", () => {
  const open = TOOL_SCHEMAS.filter(t => t.annotations.openWorldHint).map(t => t.name).sort();
  assert.deepEqual(open, ["get_resort_booking_url", "get_sandals_beaches_deals", "search_beaches_resorts", "search_sandals_resorts"]);
});

test("domain-check token comes from OPENAI_APPS_CHALLENGE, trimmed", () => {
  const before = process.env.OPENAI_APPS_CHALLENGE;
  try {
    process.env.OPENAI_APPS_CHALLENGE = "  tok_abc123\n";
    assert.equal(openaiChallengeToken(), "tok_abc123");
  } finally {
    if (before === undefined) delete process.env.OPENAI_APPS_CHALLENGE; else process.env.OPENAI_APPS_CHALLENGE = before;
  }
});

test("quote tool takes no name, email or phone and says it sends nothing", async () => {
  const schema = TOOL_SCHEMAS.find(t => t.name === "request_pixie_quote");
  for (const k of ["name", "email", "phone", "notes"]) assert.ok(!(k in schema.inputSchema.properties), k);
  assert.match(schema.description, /does not send anything/);
  const r = await tools.request_pixie_quote({ trip_type: "honeymoon", destination: "Saint Lucia", name: "x", email: "x@example.com" });
  assert.ok(!("captured" in r));
  assert.deepEqual(Object.keys(r.trip_summary).sort(), ["budget", "destination", "party_size", "travel_dates"]);
  assert.ok(!JSON.stringify(r).includes("x@example.com"), "personal details are not echoed back");
  assert.match(r.quote_form, /source=ai_agent/);
});
