/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Tv, 
  Search, 
  User as UserIcon, 
  LogOut, 
  AlertCircle,
  Loader2,
  ListFilter,
  Heart,
  ChevronLeft,
  X
} from 'lucide-react';
import { auth, signInWithGoogle } from './lib/firebase';
import { Channel, Category, UserFavorite, CloudRecording, Program } from './types';
import { fetchChannels, fetchEPG } from './services/iptvService';
import { subscribeToFavorites, toggleFavorite, subscribeToRecordings, addRecording } from './services/storeService';
import { VideoPlayer } from './components/VideoPlayer';
import { ChannelCard } from './components/ChannelCard';
import { BottomNav } from './components/BottomNav';
import { EPGView } from './components/EPGView';
import { ClockBar } from './components/ClockBar';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<Category>('Português');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [recordings, setRecordings] = useState<CloudRecording[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null);
  const [epgData, setEpgData] = useState<Program[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [loadingEpg, setLoadingEpg] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user) {
      const unsubFavs = subscribeToFavorites(setFavorites);
      const unsubRecs = subscribeToRecordings(setRecordings);
      return () => {
        unsubFavs();
        unsubRecs();
      };
    }
  }, [user]);

  useEffect(() => {
    const loadChannels = async () => {
      if (activeCategory === 'Favoritos' || activeCategory === 'Gravações') return;
      
      setLoadingChannels(true);
      const data = await fetchChannels(activeCategory);
      setChannels(data);
      setLoadingChannels(false);
    };
    loadChannels();
  }, [activeCategory]);

  useEffect(() => {
    const loadEpg = async () => {
      if (!selectedChannel) {
        setEpgData([]);
        return;
      }
      setLoadingEpg(true);
      const data = await fetchEPG(selectedChannel.id, selectedChannel.name);
      setEpgData(data);
      setLoadingEpg(false);
    };
    loadEpg();
  }, [selectedChannel]);

  const handleToggleFavorite = async (channel: Channel) => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const isFav = favorites.some(f => f.channelId === channel.id);
    await toggleFavorite(channel, isFav);
  };

  const handleRecord = async (channel: Channel) => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const currentProg = epgData.find(p => new Date() >= p.start && new Date() <= p.end);
    await addRecording(channel, currentProg?.title || "Programa Atual");
    alert("Gravação agendada na nuvem!");
  };

  const filteredChannels = () => {
    if (activeCategory === 'Favoritos') {
      return favorites.map(f => ({
        id: f.channelId,
        name: f.name,
        logo: f.logo,
        url: f.url,
      }));
    }
    
    if (activeCategory === 'Gravações') {
      return recordings.map(r => ({
        id: r.id,
        name: r.channelName,
        logo: r.thumbnail,
        url: r.streamUrl,
        group: r.status.toUpperCase(),
      }));
    }
    
    return channels.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  const handleCategoryChange = (cat: Category) => {
    setActiveCategory(cat);
    setSelectedChannel(null); // Close player when switching tabs
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-black">
        <Loader2 className="animate-spin text-blue-500" size={40} />
      </div>
    );
  }

  return (
    <div className="h-screen bg-brand-bg flex flex-col overflow-hidden">
      {/* Top Header - High Density style */}
      <header className="h-14 bg-brand-header border-b border-white/10 flex items-center justify-between px-4 shrink-0 z-40">
        <div className="flex items-center gap-6">
          <h1 className="text-lg font-bold tracking-tighter text-white">
            TV<span className="text-brand-accent">CHANEL</span>L
          </h1>
          <nav className="hidden sm:flex gap-4 text-[10px] font-bold text-gray-500 uppercase tracking-widest">
            <button onClick={() => handleCategoryChange('Português')} className={activeCategory === 'Português' ? 'text-white' : 'hover:text-white'}>Live TV</button>
            <button onClick={() => handleCategoryChange('Favoritos')} className={activeCategory === 'Favoritos' ? 'text-white' : 'hover:text-white'}>Favorites</button>
          </nav>
        </div>
        
        <div className="flex items-center gap-3">
          {selectedChannel && (
            <button 
              onClick={() => setSelectedChannel(null)}
              className="px-3 py-1 bg-white/5 border border-white/10 rounded flex items-center gap-2 text-[10px] font-bold text-gray-300 uppercase tracking-tighter"
            >
              <ChevronLeft size={14} /> Sair
            </button>
          )}
          {user ? (
            <button 
              onClick={() => auth.signOut()}
              className="w-8 h-8 rounded bg-brand-accent flex items-center justify-center font-bold text-xs shadow-lg shadow-brand-accent/20"
            >
              {user.email?.substring(0, 2).toUpperCase()}
            </button>
          ) : (
            <button 
              onClick={() => signInWithGoogle()}
              className="text-[10px] font-bold bg-white text-black px-4 py-1.5 rounded tracking-tighter uppercase"
            >
              Connect
            </button>
          )}
        </div>
      </header>

      <ClockBar />

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar - Desktop only */}
        <aside className="hidden lg:flex w-52 bg-brand-sidebar border-r border-white/5 flex-col shrink-0">
          <div className="p-4">
            <p className="text-[9px] uppercase tracking-widest text-gray-600 font-bold mb-4">SOURCES</p>
            <div className="space-y-1">
              {(['Português', 'Amazonas', 'Sinop', 'Persa', 'Polonês'] as Category[]).map((cat) => (
                <button
                  key={cat}
                  onClick={() => handleCategoryChange(cat)}
                  className={`w-full text-left p-2 rounded text-[11px] font-medium flex items-center gap-3 transition-all ${
                    activeCategory === cat ? 'bg-brand-accent/10 text-brand-accent border border-brand-accent/20' : 'text-gray-500 hover:bg-white/5'
                  }`}
                >
                  <div className={`w-1 h-1 rounded-full ${activeCategory === cat ? 'bg-brand-accent animate-pulse' : 'bg-gray-700'}`} />
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-auto p-4">
            <div className="bg-[#1A1D26] rounded p-3 border border-white/5">
              <p className="text-[8px] text-gray-500 font-bold uppercase mb-2">Cloud Recording</p>
              <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                <div className="h-full bg-brand-accent w-[40%]" />
              </div>
              <p className="text-[8px] text-right mt-1.5 text-gray-600">2.1GB / 5.0GB</p>
            </div>
          </div>
        </aside>

        {/* Channel List section */}
        <section className={`w-full lg:w-96 flex flex-col bg-brand-bg border-r border-white/5 overflow-hidden ${selectedChannel ? 'hidden lg:flex' : 'flex'}`}>
          <div className="p-3 border-b border-white/5 flex justify-between items-center shrink-0">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              {activeCategory} <span className="text-gray-600 font-normal">({filteredChannels().length})</span>
            </span>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-700" size={10} />
              <input 
                type="text"
                placeholder="SEARCH"
                className="bg-white/5 border border-white/10 rounded px-6 py-1 text-[9px] text-white focus:outline-none focus:border-brand-accent focus:bg-white/10 transition-all w-24 sm:w-32"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loadingChannels ? (
              <div className="h-full flex items-center justify-center opacity-30">
                <Loader2 className="animate-spin" size={24} />
              </div>
            ) : filteredChannels().length > 0 ? (
              <div className="divide-y divide-white/5">
                {filteredChannels().map((channel) => (
                  <ChannelCard 
                    key={channel.id} 
                    channel={channel}
                    isFavorite={favorites.some(f => f.channelId === channel.id)}
                    onSelect={setSelectedChannel}
                    onToggleFavorite={handleToggleFavorite}
                  />
                ))}
              </div>
            ) : (
              <div className="h-full flex items-center justify-center p-8 text-center">
                <p className="text-[10px] text-gray-600 uppercase tracking-widest">No Channels Found</p>
              </div>
            )}
          </div>
        </section>

        {/* Player section */}
        <main className={`flex-1 bg-brand-player flex flex-col overflow-hidden ${!selectedChannel ? 'hidden lg:flex' : 'flex'}`}>
          {selectedChannel ? (
            <>
              <div className="w-full shrink-0 relative bg-black group transition-all duration-500">
                <VideoPlayer 
                  src={selectedChannel.url} 
                  poster={selectedChannel.logo}
                />
                
                {/* Back button for mobile */}
                <button 
                  onClick={() => setSelectedChannel(null)}
                  className="lg:hidden absolute top-4 left-4 z-50 bg-black/50 p-2 rounded-full border border-white/10 backdrop-blur-md flex items-center gap-1.5 pr-4"
                >
                  <ChevronLeft size={16} className="text-white" />
                  <span className="text-white text-[10px] font-bold uppercase tracking-widest">Lista</span>
                </button>

                <div className="absolute top-4 right-4 bg-black/60 px-2 py-0.5 rounded text-[8px] border border-white/10 font-mono hidden sm:block">
                  BITRATE: AUTO • 1080P@60
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="bg-red-600/20 text-red-500 px-1.5 py-0.5 rounded text-[9px] font-bold animate-pulse-custom">LIVE</span>
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white mb-1 leading-tight">{selectedChannel.name}</h2>
                    </div>
                    <p className="text-gray-500 text-xs sm:text-sm max-w-lg leading-relaxed">
                      Assista {selectedChannel.name} ao vivo através do TVChanell. Streaming de alta qualidade com tecnologia HLS de baixa latência.
                    </p>
                  </div>
                  <div className="flex flex-row sm:flex-col gap-2 w-full sm:w-auto">
                    <button 
                      onClick={() => handleRecord(selectedChannel)}
                      className="flex-1 bg-white text-black text-[10px] font-bold px-6 py-2.5 rounded hover:bg-gray-200 transition-colors uppercase tracking-widest"
                    >
                      Cloud Record
                    </button>
                    <button 
                      onClick={() => handleToggleFavorite(selectedChannel)}
                      className="flex-1 border border-white/20 text-white text-[10px] font-bold px-6 py-2.5 rounded hover:bg-white/10 transition-colors uppercase tracking-widest flex items-center justify-center gap-2"
                    >
                      <Heart size={14} className={favorites.some(f => f.channelId === selectedChannel.id) ? 'fill-white' : ''} />
                      Favorite
                    </button>
                  </div>
                </div>

                <div className="h-px bg-white/5 my-8" />
                
                {loadingEpg ? (
                  <div className="py-12 flex justify-center opacity-20">
                    <Loader2 className="animate-spin" size={32} />
                  </div>
                ) : (
                  <EPGView programs={epgData} />
                )}
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center p-12 text-center">
              <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-6 border border-white/10">
                <Tv className="text-gray-700" size={32} />
              </div>
              <h3 className="text-white text-lg font-bold mb-2">Select a Channel</h3>
              <p className="text-gray-500 text-sm max-w-xs">Experience high-density live streaming. Choose a source from the list to start watching.</p>
            </div>
          )}
        </main>
      </div>

      {/* Footer / Status Bar - High Density style */}
      <footer className="h-6 bg-[#07080B] border-t border-white/5 flex items-center justify-between px-4 shrink-0 z-40">
        <div className="flex gap-4 items-center">
          <div className="flex items-center gap-1.5 opacity-60">
            <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span>
            <span className="text-[8px] text-gray-500 uppercase tracking-tighter">System: Stable</span>
          </div>
          <span className="text-[8px] text-gray-500 uppercase font-mono hidden sm:inline">BITCODE_V2.4_READY</span>
        </div>
        <div className="text-[8px] text-gray-600 uppercase tracking-widest font-bold">
          © 2026 TVCHANELL Systems
        </div>
      </footer>

      <BottomNav activeCategory={activeCategory} onCategoryChange={handleCategoryChange} />
    </div>
  );
}
