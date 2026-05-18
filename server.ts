import express from "express";
import path from "path";
import axios from "axios";
import * as cheerio from "cheerio";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for EPG scraping from TV Inside
  app.get("/api/epg/scrape", async (req, res) => {
    const { url } = req.query;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: "URL is required" });
    }

    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
      });
      const $ = cheerio.load(response.data);
      const programs: any[] = [];

      // This is a heuristic based on common Brazilian EPG site structures
      // We'll look for elements that contain time-like text
      $("tr, .programacao-item, .item-grade").each((_, el) => {
        const text = $(el).text().trim();
        const timeMatch = text.match(/(\d{2}:\d{2})/);
        
        if (timeMatch) {
          const time = timeMatch[1];
          // Try to find the title - often it's in a strong tag or has a specific class
          let title = $(el).find("strong, .titulo, h3, h4").first().text().trim();
          
          if (!title) {
            // Fallback: take the text after the time
            title = text.replace(time, "").trim();
          }

          if (title) {
            programs.push({
              time,
              title: title.split("\n")[0].trim(), // Take first line
              description: title.split("\n").slice(1).join(" ").trim()
            });
          }
        }
      });

      res.json({ programs });
    } catch (error) {
      console.error("Scraping error:", error);
      res.status(500).json({ error: "Failed to scrape EPG" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
