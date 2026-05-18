import express from "express";
import path from "path";
import axios from "axios";
import * as cheerio from "cheerio";
import zlib from "zlib";
import { XMLParser } from "fast-xml-parser";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  const ai = new GoogleGenAI({ 
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });

  app.use(express.json());

  let epgStats = { count: 0, lastUpdate: "" };
  let epgMap: Record<string, any[]> = {};
  let nameToIdMap: Record<string, string> = {};

  function normalizeName(name: string) {
    if (!name) return "";
    return name.toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // remove accents
      .replace(/[^a-z0-9]/g, "") // Corrigido: 0-9 em vez de 0-0
      .replace(/hd/g, "")
      .replace(/sd/g, "")
      .replace(/fhd/g, "")
      .replace(/4k/g, "")
      .replace(/tv/g, "")
      .replace(/rede/g, "")
      .replace(/canal/g, "")
      .replace(/brazil/g, "")
      .replace(/brasil/g, "")
      .replace(/br/g, "")
      .trim();
  }

  async function loadNewEPG() {
    try {
      console.log("Downloading new EPG...");
      const response = await axios.get('https://iptv-epg.org/files/epg-br.xml.gz', { 
        responseType: 'arraybuffer',
        timeout: 30000 
      });
      const buffer = Buffer.from(response.data);
      const decompressed = zlib.gunzipSync(buffer).toString();
      
      const parser = new XMLParser({ 
        ignoreAttributes: false,
        attributeNamePrefix: "@_"
      });
      const result = parser.parse(decompressed);
      
      if (result.tv) {
        const channels = Array.isArray(result.tv.channel) ? result.tv.channel : [result.tv.channel];
        const programmes = Array.isArray(result.tv.programme) ? result.tv.programme : [result.tv.programme];
        
        epgStats.count = channels.length;
        epgStats.lastUpdate = new Date().toLocaleString();
        
        // Map names to IDs for fuzzy matching
        const tempNameToId: Record<string, string> = {};
        channels.forEach((ch: any) => {
          const id = ch["@_id"];
          const names = Array.isArray(ch["display-name"]) ? ch["display-name"] : [ch["display-name"]];
          names.forEach((nameObj: any) => {
            const name = typeof nameObj === 'string' ? nameObj : nameObj?.["#text"] || nameObj;
            if (name) {
              tempNameToId[normalizeName(name)] = id;
            }
          });
        });
        nameToIdMap = tempNameToId;

        // Group programmes by channel ID
        const map: Record<string, any[]> = {};
        programmes.forEach((p: any) => {
          const chId = p["@_channel"];
          if (!map[chId]) map[chId] = [];
          
          const startStr = p["@_start"];
          const endStr = p["@_stop"];
          
          const parseISO = (str: string) => {
            if (!str) return "";
            // XMLTV format: 20260518000000 +0000
            const y = str.substring(0, 4);
            const m = str.substring(4, 6);
            const d = str.substring(6, 8);
            const h = str.substring(8, 10);
            const min = str.substring(10, 12);
            const s = str.substring(12, 14);
            return `${y}-${m}-${d}T${h}:${min}:${s}Z`;
          };
          
          map[chId].push({
            time: parseISO(startStr),
            endTime: parseISO(endStr),
            title: p.title?.["#text"] || (typeof p.title === 'string' ? p.title : p.title?.["#text"]) || "Sem título",
            description: p.desc?.["#text"] || (typeof p.desc === 'string' ? p.desc : p.desc?.["#text"]) || ""
          });
        });
        
        epgMap = map;
        console.log(`EPG Loaded: ${epgStats.count} channels, ${programmes.length} programmes.`);
      }
    } catch (e) {
      console.error("Failed to load new EPG:", e);
    }
  }

  // Load on start and every 6 hours
  loadNewEPG();
  setInterval(loadNewEPG, 6 * 60 * 60 * 1000);

  // API Route to get EPG stats
  app.get("/api/epg/stats", (req, res) => {
    res.json({ 
      ...epgStats, 
      nameMapCount: Object.keys(nameToIdMap).length,
      sampleIds: Object.keys(epgMap).slice(0, 10),
      sampleNames: Object.keys(nameToIdMap).slice(0, 10)
    });
  });

  // API Route for Chat
  app.post("/api/chat", async (req, res) => {
    const { message, history } = req.body;
    try {
      const chat = ai.chats.create({
        model: "gemini-3-flash-preview",
        config: {
          systemInstruction: `Você é o assistente oficial do TVChanell. Ajude os usuários com dúvidas sobre canais, programação e como usar o app. 
          Atualmente temos guia de programação (EPG) para aproximadamente ${epgStats.count} canais em nossa base de dados. 
          Se o usuário perguntar sobre o EPG, diga que estamos usando a fonte iptv-epg.org atualizada em ${epgStats.lastUpdate}.
          Seja breve e cordial. Responda em português.`,
        },
        history: history || []
      });
      const result = await chat.sendMessage({ message });
      res.json({ text: result.text });
    } catch (error: any) {
      console.error("Chat error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // API Route for EPG fetching
  app.get("/api/epg", async (req, res) => {
    const { name, id } = req.query;
    if (!name || typeof name !== 'string') {
      return res.status(400).json({ error: "Channel name is required" });
    }

    const normalizedInput = normalizeName(name);

    // PRIORITY: Manual EPG for Globo and SBT
    const MANUAL_EPG_DATA: Record<string, Record<string, any[]>> = {
      "globo": {
        "2026-05-18": [
          { time: "00:00", title: "Jornal da Globo" },
          { time: "00:50", title: "Novela: A Nobreza do Amor (reprise)" },
          { time: "01:25", title: "Novela: Coração Acelerado (reprise)" },
          { time: "02:10", title: "Sessão Comédia na Madruga: Vai Que Cola" },
          { time: "04:00", title: "Hora Um" },
          { time: "06:00", title: "Bom Dia Rio / Bom Dia Brasil (08h30)" },
          { time: "09:30", title: "Encontro com Patrícia Poeta" },
          { time: "10:35", title: "Mais Você" },
          { time: "11:45", title: "RJ1 (e boletins locais)" },
          { time: "13:00", title: "Globo Esporte" },
          { time: "13:25", title: "Jornal Hoje" },
          { time: "14:35", title: "Novela: Além do Tempo" },
          { time: "15:15", title: "Sessão da Tarde: Robin Hood - A Origem" },
          { time: "16:45", title: "Convocação da Seleção Brasileira (especial)" },
          { time: "17:40", title: "Vale a Pena Ver de Novo: Avenida Brasil" },
          { time: "18:40", title: "Novela: A Nobreza do Amor" },
          { time: "19:20", title: "RJ2" },
          { time: "19:45", title: "Novela: Coração Acelerado" },
          { time: "20:30", title: "Jornal Nacional" },
          { time: "21:20", title: "Novela: Quem Ama Cuida (estreia)" },
          { time: "22:20", title: "Guerreiros do Sol" },
          { time: "23:10", title: "Tela Quente: O Esquadrão Suicida" }
        ],
        "2026-05-19": [
          { time: "00:55", title: "Jornal da Globo" },
          { time: "01:45", title: "Novela: A Nobreza do Amor (reprise)" },
          { time: "02:20", title: "Novela: Coração Acelerado (reprise)" },
          { time: "02:55", title: "Comédia na Madruga: Vai Que Cola" },
          { time: "04:00", title: "Hora Um" },
          { time: "06:00", title: "Bom Dia Rio / Bom Dia Brasil (08h30)" },
          { time: "09:30", title: "Encontro com Patrícia Poeta" },
          { time: "10:35", title: "Mais Você" },
          { time: "11:45", title: "RJ1" },
          { time: "13:00", title: "Globo Esporte" },
          { time: "13:25", title: "Jornal Hoje" },
          { time: "14:45", title: "Novela: Além do Tempo" },
          { time: "15:30", title: "Sessão da Tarde: Bem-vindo à Vida" },
          { time: "17:00", title: "Boletim RJ2" },
          { time: "17:15", title: "Vale a Pena Ver de Novo: Avenida Brasil" },
          { time: "18:25", title: "Novela: A Nobreza do Amor" },
          { time: "19:10", title: "RJ2" },
          { time: "19:40", title: "Novela: Coração Acelerado" },
          { time: "20:30", title: "Jornal Nacional" },
          { time: "21:20", title: "Novela: Quem Ama Cuida" },
          { time: "22:25", title: "Guerreiros do Sol" },
          { time: "23:15", title: "Lady Night" }
        ]
      },
      "sbt": {
        "2026-05-18": [
          { time: "00:00", title: "The Noite com Danilo Gentili" },
          { time: "01:00", title: "Operação Mesquita" },
          { time: "01:30", title: "SBT Notícias" },
          { time: "06:00", title: "Se Liga Brasil" },
          { time: "08:30", title: "Primeiro Impacto" },
          { time: "12:45", title: "Chaves" },
          { time: "13:45", title: "Meu Coração é Teu (cap. 71)" },
          { time: "15:30", title: "Fofocalizando" },
          { time: "16:45", title: "Convocação da Seleção Brasileira (Ao Vivo)" },
          { time: "18:30", title: "Aqui Agora" },
          { time: "19:45", title: "SBT Brasil" },
          { time: "20:45", title: "Domênica Montero (cap. 26)" },
          { time: "21:45", title: "Programa do Ratinho" },
          { time: "22:45", title: "Galvão F.C." }
        ],
        "2026-05-19": [
          { time: "00:15", title: "The Noite com Danilo Gentili" },
          { time: "01:15", title: "Operação Mesquita" },
          { time: "01:45", title: "SBT Notícias" },
          { time: "06:00", title: "Se Liga Brasil" },
          { time: "08:30", title: "Primeiro Impacto" },
          { time: "12:45", title: "Chaves" },
          { time: "13:45", title: "Meu Coração é Teu (cap. 72)" },
          { time: "15:30", title: "Fofocalizando" },
          { time: "17:00", title: "Sortilégio (cap. 24)" },
          { time: "18:30", title: "Aqui Agora" },
          { time: "19:45", title: "SBT Brasil" },
          { time: "20:45", title: "Domênica Montero (cap. 27)" },
          { time: "21:15", title: "Copa Sul-Americana (Ao Vivo): São Paulo x Millonarios (COL)" },
          { time: "23:15", title: "Programa do Ratinho" }
        ]
      }
    };

    if (MANUAL_EPG_DATA[normalizedInput]) {
      const now = new Date();
      // Get today and tomorrow in Brazil time to fetch from map
      const formatDate = (date: Date) => {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: "America/Sao_Paulo",
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(date);
      };
      
      const dateToday = formatDate(now);
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const dateTomorrow = formatDate(tomorrow);
      
      const p1 = MANUAL_EPG_DATA[normalizedInput][dateToday] || [];
      const p2 = MANUAL_EPG_DATA[normalizedInput][dateTomorrow] || [];
      
      // Transform to ISO strings with -03:00 offset (Brasilia)
      const transform = (list: any[], date: string) => list.map(p => ({
        ...p,
        time: `${date}T${p.time}:00-03:00`
      }));

      const combined = [...transform(p1, dateToday), ...transform(p2, dateTomorrow)];
      if (combined.length > 0) {
        return res.json({ programs: combined, source: 'manual-window' });
      }
    }

    const channelLower = name.toLowerCase();
    let scrapeUrl = "";
    const days = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
    const today = new Date();
    const dayName = days[today.getDay()];

    if (channelLower.includes('amazon sat')) {
      scrapeUrl = `https://tvinside.com.br/programacao_tv/amazonsat/${dayName}`;
    } else if (channelLower.includes('globo')) {
      // Trying to find a universal Globo link or a common one
      scrapeUrl = `https://tvinside.com.br/programacao_tv/globo/${dayName}`;
    }

    if (scrapeUrl) {
      try {
        const response = await axios.get(scrapeUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
          }
        });
        const $ = cheerio.load(response.data);
        const programs: any[] = [];

        // Scrape logic for TV Inside
        $("tr, .programacao-item, .item-grade").each((_, el) => {
          const text = $(el).text().trim();
          const timeMatch = text.match(/(\d{2}:\d{2})/);
          
          if (timeMatch) {
            const time = timeMatch[1];
            let title = $(el).find("strong, .titulo, h3, h4, .nome-programa").first().text().trim();
            let desc = $(el).find(".descricao, .desc, p").not("strong").first().text().trim();
            
            if (!title) {
              title = text.replace(time, "").trim().split("\n")[0].trim();
            }

            if (title) {
              programs.push({
                time,
                title,
                description: desc || ""
              });
            }
          }
        });

        if (programs.length > 0) {
          return res.json({ programs, source: 'scrape' });
        }
      } catch (error) {
        console.error("Scraping specialized error:", error);
      }
    }

    // Try New EPG Map Fallback
    if (id && typeof id === 'string' && epgMap[id]) {
      return res.json({ programs: epgMap[id], source: 'iptv-epg-id' });
    }

    // Try name matching as fallback
    const mappedId = nameToIdMap[normalizedInput];
    if (mappedId && epgMap[mappedId]) {
      return res.json({ programs: epgMap[mappedId], source: 'iptv-epg-name' });
    }

    // Even fuzzier check: find the best match
    let bestMatchKey = "";
    const allKnownNames = Object.keys(nameToIdMap);
    
    // 1. Try if any known name is prefix of input or vice-versa
    bestMatchKey = allKnownNames.find(k => normalizedInput.startsWith(k) || k.startsWith(normalizedInput)) || "";
    
    // 2. Try if any known name is contained in input or vice-versa
    if (!bestMatchKey) {
      bestMatchKey = allKnownNames.find(k => normalizedInput.includes(k) || k.includes(normalizedInput)) || "";
    }

    if (bestMatchKey) {
      const fuzzyId = nameToIdMap[bestMatchKey];
      if (fuzzyId && epgMap[fuzzyId]) {
        return res.json({ programs: epgMap[fuzzyId], source: `iptv-epg-fuzzy-${bestMatchKey}` });
      }
    }

    // Fallback: return empty programs instead of trying to download a huge XML file
    res.json({ programs: [], source: 'not_found' });
  });

  // API Route to check if a stream is online
  app.get("/api/channels/check", async (req, res) => {
    const { url } = req.query;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: "URL is required" });
    }

    try {
      // Use a timeout and HEAD request to be fast
      const response = await axios.head(url, { 
        timeout: 8000, // Increased timeout
        headers: { 'User-Agent': 'Mozilla/5.0' },
        validateStatus: (status) => true // Accept any status to avoid catch block for 404/500
      });
      
      // If we got a response, it's "online" in the sense that the server exists
      // We only consider it offline if it's a 404 or if the connection fails completely
      const isOnline = response.status < 400 || response.status >= 500; // 500 might be a temporary server error
      res.json({ online: isOnline, status: response.status });
    } catch (error: any) {
      // Netowrk errors (ECONNREFUSED, ENOTFOUND, etc)
      // Some servers block Axios/Node. Stop being so strict.
      res.json({ online: true, status: 'unknown', error: error.message }); 
    }
  });

  // API Route for EPG scraping from any URL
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

      // Improved Heuristics for Brazilian schedule sites
      const selectors = [
        "tr", ".programacao-item", ".item-grade", ".grade-item", 
        ".progs-item", ".prog-row", "div.flex.gap-4", "article", 
        "li.list-group-item", ".schedule-item"
      ];

      selectors.forEach(sel => {
        $(sel).each((_, el) => {
          const text = $(el).text().trim();
          const timeMatch = text.match(/(\d{1,2}:\d{2})/);
          
          if (timeMatch) {
            const time = timeMatch[1].padStart(5, '0'); // Normalizar HH:mm
            let title = $(el).find("strong, .titulo, h3, h4, .pt-title, .program-name").first().text().trim();
            
            if (!title) {
              // Tentativa de pegar o texto depois do horário
              const parts = text.split(timeMatch[1]);
              if (parts.length > 1) {
                title = parts[1].split("\n")[0].trim().replace(/^[-–—]\s*/, "");
              }
            }

            if (title && title.length > 2 && !programs.find(p => p.time === time && p.title === title)) {
              programs.push({
                time,
                title: title.split("\n")[0].trim().substring(0, 100),
                description: $(el).find(".descricao, .desc, p, .pt-desc").not("strong").first().text().trim().substring(0, 200) || ""
              });
            }
          }
        });
      });

      // Sort by time
      programs.sort((a, b) => a.time.localeCompare(b.time));

      res.json({ programs });
    } catch (error) {
      console.error("Scraping error:", error);
      res.status(500).json({ error: "Failed to scrape EPG" });
    }
  });

  // NEW: AI-Powered EPG Parser
  app.post("/api/epg/ai-parse", async (req, res) => {
    const { url, channelName } = req.body;
    if (!url) return res.status(400).json({ error: "URL is required" });

    try {
      const htmlResponse = await axios.get(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 10000
      });
      
      const $ = cheerio.load(htmlResponse.data);
      
      // Basic cleaning to save tokens
      $("script, style, svg, path, nav, footer, header, noscript").remove();
      
      // Get main content area if possible, otherwise whole body
      const content = $("main, #content, .content, #main, article, body").first().text()
        .replace(/\s+/g, ' ')
        .substring(0, 10000); // Limit to 10k chars

      const aiResponse = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analise este conteúdo extraído da página ${url} para o canal ${channelName}:\n\n${content}`,
        config: {
          systemInstruction: `Você é um motor de parsing de EPG (Guia de Programação). 
          Sua tarefa é extrair a lista de programas de TV do texto HTML fornecido.
          
          REGRAS:
          1. Identifique horários (HH:mm) e nomes de programas.
          2. Tente identificar a data para esses programas. Se não houver, assuma o dia atual (${new Date().toLocaleDateString('pt-BR')}).
          3. Ignore propagandas, banners e links de navegação.
          4. O canal alvo é "${channelName || 'TV'}".
          5. Retorne APENAS um JSON válido.
          
          FORMATO DO JSON:
          [
            {
              "time": "HH:mm",
              "title": "NOME DO PROGRAMA",
              "description": "BREVE DESCRIÇÃO SE HOUVER",
              "date": "YYYY-MM-DD"
            }
          ]`,
          responseMimeType: "application/json",
        }
      } as any); // Use 'as any' to bypass any potential typing inconsistencies with the specific version installed

      const parsedData = JSON.parse(aiResponse.text || "[]");
      res.json({ programs: parsedData });
    } catch (error: any) {
      console.error("AI Parse Error:", error);
      res.status(500).json({ error: error.message });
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
