import axios from 'axios';
import { parse } from 'iptv-playlist-parser';
import { XMLParser } from 'fast-xml-parser';
import { Channel, Program } from '../types';

export const PLAYLISTS = {
  'Geral Brasil': 'https://iptv-org.github.io/iptv/countries/br.m3u',
  'Esportes': 'https://iptv-org.github.io/iptv/categories/sports.m3u',
  'Notícias': 'https://iptv-org.github.io/iptv/categories/news.m3u',
  'Documentários': 'https://iptv-org.github.io/iptv/categories/documentary.m3u',
  'Filmes': 'https://iptv-org.github.io/iptv/categories/movies.m3u',
  'Séries': 'https://iptv-org.github.io/iptv/categories/series.m3u',
  'Infantil': 'https://iptv-org.github.io/iptv/categories/kids.m3u',
  'Música': 'https://iptv-org.github.io/iptv/categories/music.m3u',
  'Cultura': 'https://iptv-org.github.io/iptv/categories/culture.m3u',
  'Educação': 'https://iptv-org.github.io/iptv/categories/education.m3u',
  'Lazer': 'https://iptv-org.github.io/iptv/categories/lifestyle.m3u',
  'Religioso': 'https://iptv-org.github.io/iptv/categories/religious.m3u',
  'Variedades': 'https://iptv-org.github.io/iptv/categories/general.m3u',
  'Amazonas': 'https://iptv-org.github.io/iptv/subdivisions/br-am.m3u',
  'Sinop': 'https://iptv-org.github.io/iptv/cities/br-sin.m3u',
  'Favoritos': '',
  'Gravações': '',
};

export const fetchChannels = async (category: string): Promise<Channel[]> => {
  const url = PLAYLISTS[category as keyof typeof PLAYLISTS];
  if (!url || url === '') return [];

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

export const fetchEPG = async (channelId: string, channelName?: string, customUrl?: string): Promise<Program[]> => {
  try {
    let response;
    if (customUrl) {
       // Use the new AI Parser for custom URLs
       response = await axios.post('/api/epg/ai-parse', {
         url: customUrl,
         channelName: channelName
       });
    } else {
       response = await axios.get(`/api/epg?name=${encodeURIComponent(channelName || '')}&id=${encodeURIComponent(channelId)}`);
    }
    
    const { programs } = response.data;

    if (programs && programs.length > 0) {
      return programs.map((p: any, index: number) => {
        let start: Date;
        if (p.time.includes('T') || p.time.includes('-')) {
          start = new Date(p.time);
        } else {
          const [hours, minutes] = p.time.split(':');
          start = new Date();
          start.setHours(parseInt(hours), parseInt(minutes), 0, 0);
        }
        
        let end: Date;
        if (p.endTime) {
          if (p.endTime.includes('T') || p.endTime.includes('-')) {
            end = new Date(p.endTime);
          } else {
            const [endH, endM] = p.endTime.split(':');
            end = new Date();
            end.setHours(parseInt(endH), parseInt(endM), 0, 0);
            if (end < start) end.setDate(end.getDate() + 1);
          }
        } else {
          const nextP = programs[index + 1];
          if (nextP) {
            let nextStart: Date;
            if (nextP.time.includes('T') || nextP.time.includes('-')) {
              nextStart = new Date(nextP.time);
            } else {
              const [nextH, nextM] = nextP.time.split(':');
              nextStart = new Date();
              nextStart.setHours(parseInt(nextH), parseInt(nextM), 0, 0);
            }
            end = nextStart;
            if (end < start) end.setDate(end.getDate() + 1);
          } else {
            end = new Date(start.getTime() + 60 * 60 * 1000);
          }
        }

        return {
          id: `${channelId}-${index}-${p.time}`,
          title: p.title,
          start,
          end,
          description: p.description
        };
      });
    }
  } catch (e) {
    console.error("Server EPG fetch failed:", e);
  }

  return [];
};

export const getCurrentProgram = (programs: Program[]): Program | null => {
  const now = new Date();
  return programs.find(p => now >= p.start && now <= p.end) || null;
};
