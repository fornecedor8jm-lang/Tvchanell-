import axios from 'axios';
import { parse } from 'iptv-playlist-parser';
import { XMLParser } from 'fast-xml-parser';
import { Channel, Program } from '../types';

const PLAYLISTS = {
  'Amazonas': 'https://iptv-org.github.io/iptv/subdivisions/br-am.m3u',
  'Sinop': 'https://iptv-org.github.io/iptv/cities/br-sin.m3u',
  'Persa': 'https://iptv-org.github.io/iptv/languages/fas.m3u',
  'Polonês': 'https://iptv-org.github.io/iptv/languages/pol.m3u',
  'Português': 'https://iptv-org.github.io/iptv/languages/por.m3u',
};

export const fetchChannels = async (category: string): Promise<Channel[]> => {
  const url = PLAYLISTS[category as keyof typeof PLAYLISTS];
  if (!url) return [];

  try {
    const response = await axios.get(url);
    const playlist = parse(response.data);
    
    return playlist.items.map((item, index) => ({
      id: item.tvg.id || item.url || `channel-${category}-${index}`,
      name: item.name,
      logo: item.tvg.logo,
      url: item.url,
      group: item.group.title,
    }));
  } catch (error) {
    console.error(`Error fetching channels for ${category}:`, error);
    return [];
  }
};

export const fetchEPG = async (channelId: string, channelName?: string): Promise<Program[]> => {
  const channelLower = channelName?.toLowerCase() || '';
  
  // 1. Amazon Sat Programming from PDF (May 18/19, 2026)
  if (channelLower.includes('amazon sat')) {
    const today = new Date();
    const programsRaw = [
      { t: '06:00', title: 'Encantos da Amazônia', d: 'Documentário' },
      { t: '07:30', title: 'TV Unama', d: 'Educativo' },
      { t: '08:30', title: 'Isto É Igreja', d: 'Religioso' },
      { t: '10:05', title: 'Conexão Saúde', d: 'Saúde' },
      { t: '12:00', title: 'Amazônia News', d: 'Jornalismo' },
      { t: '12:50', title: 'Amazônia Mulher', d: 'Variedades' },
      { t: '14:50', title: 'Vento Norte', d: 'Turismo/Cultura' },
      { t: '17:00', title: 'Amazônia Agora', d: 'Revista Eletrônica' },
      { t: '18:40', title: 'Pesca Amazônia', d: 'Esporte/Lazer' },
      { t: '21:40', title: 'Tribos do Sat', d: 'Música Regional' },
      { t: '02:00', title: 'Reprise Madrugada', d: 'Variedades' }, // Heuristic
    ];

    return programsRaw.map((p, i) => {
      const [h, m] = p.t.split(':');
      const start = new Date(today);
      start.setHours(parseInt(h), parseInt(m), 0, 0);
      
      const nextP = programsRaw[i+1];
      const end = new Date(start);
      if (nextP) {
        const [nh, nm] = nextP.t.split(':');
        end.setHours(parseInt(nh), parseInt(nm), 0, 0);
        if (end < start) end.setDate(end.getDate() + 1);
      } else {
        end.setHours(end.getHours() + 2);
      }

      return { id: `amazon-${p.t}`, title: p.title, start, end, description: p.d };
    });
  }

  // 2. TV Globo Programming from PDF
  if (channelLower.includes('globo')) {
    const today = new Date();
    const programsRaw = [
      { t: '08:30', title: 'Bom Dia Brasil', d: 'Jornalismo Nacional' },
      { t: '09:30', title: 'Encontro com Patrícia Poeta', d: 'Entretenimento' },
      { t: '13:25', title: 'Jornal Hoje', d: 'Jornalismo' },
      { t: '15:15', title: 'Sessão da Tarde', d: 'Filme: Robin Hood - A Origem' },
      { t: '16:45', title: 'Convocação da Seleção Brasileira', d: 'Esporte (Ao Vivo)' },
      { t: '17:55', title: 'Vale a Pena Ver de Novo', d: 'Novela: Avenida Brasil' },
      { t: '20:30', title: 'Jornal Nacional', d: 'Jornalismo' },
      { t: '21:20', title: 'Quem Ama Cuida', d: 'Novela das Nove' },
      { t: '23:10', title: 'Tela Quente', d: 'Filme: O Esquadrão Suicida' },
    ];

    return programsRaw.map((p, i) => {
      const [h, m] = p.t.split(':');
      const start = new Date(today);
      start.setHours(parseInt(h), parseInt(m), 0, 0);
      
      const nextP = programsRaw[i+1];
      const end = new Date(start);
      if (nextP) {
        const [nh, nm] = nextP.t.split(':');
        end.setHours(parseInt(nh), parseInt(nm), 0, 0);
        if (end < start) end.setDate(end.getDate() + 1);
      } else {
        end.setHours(end.getHours() + 2);
      }

      return { id: `globo-${p.t}`, title: p.title, start, end, description: p.d };
    });
  }

  // Check if it's Amazon Sat via scrap as second option
  if (channelLower.includes('amazon sat')) {
    try {
      const today = new Date();
      // Heuristic for days of week in Portuguese for the URL
      const days = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
      const dayName = days[today.getDay()];
      const scrapeUrl = `https://tvinside.com.br/programacao_tv/amazonsat/${dayName}`;
      
      const response = await axios.get(`/api/epg/scrape?url=${encodeURIComponent(scrapeUrl)}`);
      const { programs } = response.data;

      if (programs && programs.length > 0) {
        return programs.map((p: any, index: number) => {
          const [hours, minutes] = p.time.split(':');
          const start = new Date();
          start.setHours(parseInt(hours), parseInt(minutes), 0, 0);
          
          // Heuristic for end time: next program's start or +1 hour
          const nextP = programs[index + 1];
          let end: Date;
          if (nextP) {
            const [nextH, nextM] = nextP.time.split(':');
            end = new Date();
            end.setHours(parseInt(nextH), parseInt(nextM), 0, 0);
            if (end < start) end.setDate(end.getDate() + 1); // Crosses midnight
          } else {
            end = new Date(start.getTime() + 60 * 60 * 1000);
          }

          return {
            id: `scrape-${index}`,
            title: p.title,
            start,
            end,
            description: p.description
          };
        });
      }
    } catch (e) {
      console.error("Scraping EPG failed:", e);
    }
  }

  // Fallback to XMLTV for others
  const brazilEpgUrl = 'https://iptv-org.github.io/epg/guides/br/meu-guia.tv.xml';
  
  try {
    const response = await axios.get(brazilEpgUrl);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_"
    });
    const result = parser.parse(response.data);
    
    if (!result.tv || !result.tv.programme) return [];

    const programs = result.tv.programme
      .filter((p: any) => p['@_channel'] === channelId)
      .map((p: any) => {
        const startStr = p['@_start'];
        const endStr = p['@_stop'];
        
        // XMLTV format: YYYYMMDDHHMMSS +HHMM
        const parseDate = (str: string) => {
          const y = str.substring(0, 4);
          const m = str.substring(4, 6);
          const d = str.substring(6, 8);
          const h = str.substring(8, 10);
          const min = str.substring(10, 12);
          const s = str.substring(12, 14);
          return new Date(`${y}-${m}-${d}T${h}:${min}:${s}`);
        };

        return {
          id: `${channelId}-${startStr}`,
          title: p.title['#text'] || p.title,
          start: parseDate(startStr),
          end: parseDate(endStr),
          description: p.desc?.['#text'] || p.desc || ''
        };
      });

    return programs;
  } catch (error) {
    return [];
  }
};

export const getCurrentProgram = (programs: Program[]): Program | null => {
  const now = new Date();
  return programs.find(p => now >= p.start && now <= p.end) || null;
};
