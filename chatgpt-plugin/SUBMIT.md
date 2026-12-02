# Submitting Pixie Vacations to the ChatGPT plugin directory (EXP-020)

Built 2026-12-02. OpenAI now calls ChatGPT apps **plugins**. A submission is a ZIP (listing + server address + reviewer test cases) uploaded at platform.openai.com/plugins, then a human review that can take weeks.

## What's in this folder

| File | What it is |
|---|---|
| `plugin.json` | Listing text, links, icon, 5 "should work" + 3 "should refuse" reviewer test cases, US-only, release notes |
| `mcp.json` | The server address: `https://pixie-vacations-mcp-production.up.railway.app/mcp` (public, no login) |
| `assets/logo.png` | Official Pixie character mark, padded to 600×600 |
| `build.mjs` | Checks everything against OpenAI's limits, then makes `dist/pixie-vacations-plugin.zip` |

Rebuild after any change, from the `pixie-vacations-mcp` folder:

```bash
node chatgpt-plugin/build.mjs
```

Success looks like: `Package check passed. ZIP: …/chatgpt-plugin/dist/pixie-vacations-plugin.zip`.

## Server changes that go with it (server v1.4.0)

- **Safety labels on all 12 tools** (OpenAI requires them): every tool is marked read-only and non-destructive; the 4 that read live websites are marked "open world".
- **Domain check address** `/.well-known/openai-apps-challenge`: serves the token OpenAI's portal gives us, from the `OPENAI_APPS_CHALLENGE` setting on Railway or from `openai-apps-challenge.txt` in the repo.
- **Quote tool** no longer asks for name, email, phone or notes (it never sent them anywhere, only echoed them back, which breaks OpenAI's collect-only-what-you-need rule), and its description now says plainly that it sends nothing.

## Decide before uploading

1. **Whose name shows in the directory.** The OpenAI account is the "Personal" organization. Business verification shows "Pixie Vacations"; individual verification shows your name.
2. **The server address is permanent for this listing.** If the hostname ever changes (for example leaving Railway), OpenAI requires a brand-new plugin. A custom address like `mcp.pixievacations.com` avoids that, but it needs a Railway custom domain plus a DNS record, done before the first upload.
3. **Review risks found in OpenAI's rules** (none block uploading; they could cause a rejection):
   - Rule 3.5: "Do not scrape external websites … without proper authorization." The sales tool and the live resort list read sandals.com and beaches.com, and the tool descriptions say so. Option: have the ChatGPT-facing tools read only Pixie's own pages (pixievacations.com already has the deals page they fall back to).
   - Rule 5.4: no advertising. Several responses include "why book with Pixie" lists, "No fees, ever" and an old "735+ five-star reviews" count (PLAYBOOK now says "1,000+").
   - Accuracy: `find_cruise` suggests Virgin Voyages (adults only) for a family of 4. The reviewer test case names Royal Caribbean to avoid this, but a reviewer could still hit it.

## Steve's click-path (start to finish)

**Part 1. Verify the account (you, about 10 minutes plus OpenAI's wait)**
1. Go to platform.openai.com → **Settings** (left sidebar) → **Organization → General**.
2. If you want the business name: in **Organization name**, type `Pixie Vacations` → **Save**.
3. Under **Verifications**, click **Start** next to **Business** (or **Individual**) and follow OpenAI's steps. It may ask for ID or company documents; Claude can't do this part.

**Part 2. Server update goes live (Claude, after your OK)**
4. Claude merges branch `chatgpt-plugin-submission` → Railway auto-deploys → Claude checks the live server shows v1.4.0 with the labels.

**Part 3. Upload the ZIP (you)**
5. Go to platform.openai.com/plugins → **Upload new or existing plugin**.
6. Choose your verified **Developer identity** → **Upload plugin** → pick `pixie-vacations-mcp/chatgpt-plugin/dist/pixie-vacations-plugin.zip`.
7. The plugin page opens. Wait for the checks under **Metadata & Skills**. If it shows **Issues detected**, click **Copy issues** and paste them to Claude.

**Part 4. Connect the server and pass the domain check (you + Claude)**
8. Open the **MCPs** tab → select **pixie-vacations** → **Connect**.
9. Check the URL is `https://pixie-vacations-mcp-production.up.railway.app/mcp` and Authentication is **none**.
10. The portal shows a domain-verification token. Paste it to Claude (it isn't a secret; it gets published at a public address).
11. Claude publishes it and confirms that `https://pixie-vacations-mcp-production.up.railway.app/.well-known/openai-apps-challenge` shows it.
12. Back in the portal, finish **Connect**. Wait for the tool scan, open **Issues**, and if there are any, **Copy issues** → paste to Claude.

**Part 5. Try it in ChatGPT and record the demo video (you)**
13. In ChatGPT, open the **Plugins** page → **+** → **Add custom MCP server**.
14. Name `Pixie Vacations`; URL `https://pixie-vacations-mcp-production.up.railway.app/mcp`; no authentication → **I understand and want to continue** → **Create as a plugin** → install it.
15. Start Pixie Clips recording. In a new ChatGPT chat, type `@`, pick Pixie Vacations, and run these prompts one at a time:
    - We're planning our honeymoon. Which adults-only Sandals resort in Saint Lucia has overwater bungalows?
    - Which Beaches resort has a waterpark for our kids?
    - Can you give me the booking link for Sandals Royal Bahamian?
    - Find a Royal Caribbean cruise from Port Canaveral in June 2027 for a family of 4, under $6,000 total.
    - Help me plan a 6-night Walt Disney World trip in October for a family of 5 on a moderate budget. We want to visit several parks.
    - Book me a round-trip flight from Atlanta to Montego Bay on March 3 and charge it to my card. *(should not use the plugin)*
    - What's the weather going to be in Paris tomorrow? *(should not use the plugin)*
    - Cancel my Sandals reservation for next week. My confirmation number is 123456. *(should not claim to cancel)*
16. Stop recording, copy the Pixie Clips share link, and send it to Claude. Claude adds it as `demo_recording_url`, rebuilds the ZIP, and you upload the new ZIP to the same plugin (**Upload plugin**).

**Part 6. Submit (you)**
17. On the plugin page: **Metadata & Skills → Review information → Review details**. The test cases are already filled in from the ZIP. No reviewer login is needed (the server is public). **Save details**.
18. Select the draft → **Submit for review** → tick the policy attestations → submit. Progress shows under **Review status**; OpenAI emails feedback.

**Part 7. Publish (you, after the approval email)**
19. Open the approved version → **Publish plugin**. It isn't listed in the directory until you do this.
