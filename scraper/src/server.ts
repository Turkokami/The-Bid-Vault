import express from "express";
import { runAllScrapers } from "./orchestrator.js";

const app = express();
const PORT = process.env.PORT || 3100;

// Secret token to protect the scrape endpoint
const SCRAPE_TOKEN = process.env.SCRAPE_TOKEN || "";

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "bid-vault-scraper", time: new Date().toISOString() });
});

let scrapeRunning = false;

// Returns true if the request may start a scrape. Fails closed: with no
// SCRAPE_TOKEN set, nobody can trigger a scrape from the public internet.
function allowScrape(req: express.Request, res: express.Response): boolean {
  if (!SCRAPE_TOKEN) {
    res.status(503).json({ error: "Scrape endpoint is not configured" });
    return false;
  }
  const token = req.headers["x-scrape-token"] || req.query.token;
  if (token !== SCRAPE_TOKEN) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  if (scrapeRunning) {
    res.status(409).json({ error: "A scrape is already running" });
    return false;
  }
  return true;
}

function startScrape() {
  scrapeRunning = true;
  runAllScrapers()
    .then((results) => console.log("Scrape complete:", JSON.stringify(results, null, 2)))
    .catch((err) => console.error("Scrape error:", err))
    .finally(() => {
      scrapeRunning = false;
    });
}

app.post("/scrape", async (req, res) => {
  if (!allowScrape(req, res)) return;

  console.log("Scrape triggered at", new Date().toISOString());

  // Respond immediately so Railway doesn't time out the HTTP request
  res.json({ status: "started", message: "Scrape running in background" });
  startScrape();
});

// Also allow GET /scrape for Railway cron (which uses GET)
app.get("/scrape", async (req, res) => {
  if (!allowScrape(req, res)) return;

  console.log("Scrape triggered (GET) at", new Date().toISOString());
  res.json({ status: "started" });
  startScrape();
});

app.listen(PORT, () => {
  console.log(`Bid Vault Scraper running on port ${PORT}`);
});
