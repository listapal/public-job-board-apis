# Search jobs from Claude, ChatGPT or Cursor

**[Add to Claude](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Career%20Site%20Jobs&connectorUrl=https%3A%2F%2Fmcp.apify.com%2F%3Ftools%3Dlistapal%2Fcareer-page-jobs-scraper)**, **[add to Cursor](https://cursor.com/en/install-mcp?name=Career%20Site%20Jobs&config=eyJ1cmwiOiJodHRwczovL21jcC5hcGlmeS5jb20vP3Rvb2xzPWxpc3RhcGFsL2NhcmVlci1wYWdlLWpvYnMtc2NyYXBlciJ9)** or **[add to VS Code](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522career-site-jobs%2522%252C%2522type%2522%253A%2522http%2522%252C%2522url%2522%253A%2522https%253A%252F%252Fmcp.apify.com%252F%253Ftools%253Dlistapal%252Fcareer-page-jobs-scraper%2522%257D)** with one click.

In ChatGPT and other apps, add this address as a custom connector (MCP server). It asks you to sign in to Apify the first time.

```
https://mcp.apify.com/?tools=listapal/career-page-jobs-scraper
```

Claude Code:

```
claude mcp add --transport http career-site-jobs "https://mcp.apify.com/?tools=listapal/career-page-jobs-scraper"
```

Cursor and other apps with a settings file:

```json
{
  "mcpServers": {
    "career-site-jobs": { "url": "https://mcp.apify.com/?tools=listapal/career-page-jobs-scraper" }
  }
}
```

Then ask: "Find remote data engineer jobs in Germany from the last 7 days, with pay."

A search costs about $2 per 1,000 jobs, billed by Apify. A free account's monthly credit covers small ones.
