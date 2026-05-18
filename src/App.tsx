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
  X,
  LayoutGrid,
  Radio,
  Library,
  PlayCircle,
  Home,
  Plus,
  Clock
} from 'lucide-react';
import { auth, signInWithGoogle } from './lib/firebase';
import { Channel, Category, UserFavorite, CloudRecording, Program } from './types';
import { fetchChannels, fetchEPG, PLAYLISTS } from './services/iptvService';
import { 
  subscribeToFavorites, 
  toggleFavorite, 
  subscribeToRecordings, 
  addRecording,
  saveEPGSource,
  subscribeToEPGSources 
} from './services/storeService';
import { VideoPlayer } from './components/VideoPlayer';
import { ChannelCard } from './components/ChannelCard';
import { BottomNav } from './components/BottomNav';
import { EPGView } from './components/EPGView';
import { ClockBar } from './components/ClockBar';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<Category>('Geral Brasil');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [channelStatus, setChannelStatus] = useState<Record<string, { online: boolean; checking: boolean }>>({});
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [recordings, setRecordings] = useState<CloudRecording[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null);
  const [epgData, setEpgData] = useState<Program[]>([]);
  const [epgSources, setEpgSources] = useState<Record<string, string>>({});
  const [showEpgSourceModal, setShowEpgSourceModal] = useState(false);
  const [tempEpgUrl, setTempEpgUrl] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showOnlyOnline, setShowOnlyOnline] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [loadingEpg, setLoadingEpg] = useState(false);
  const [isParsingEpg, setIsParsingEpg] = useState(false);

  // Chatbot states
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model', text: string }[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [epgStats, setEpgStats] = useState<{ count: number; lastUpdate: string } | null>(null);

  const [activeTab, setActiveTab] = useState<'home' | 'live' | 'categories' | 'search' | 'profile'>('home');

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const resp = await fetch('/api/epg/stats');
        if (resp.ok) {
          const data = await resp.json();
          setEpgStats(data);
        }
      } catch (e) {
        console.error("Failed to fetch EPG stats");
      }
    };
    fetchStats();
  }, []);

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
      const unsubSources = subscribeToEPGSources(setEpgSources);
      return () => {
        unsubFavs();
        unsubRecs();
        unsubSources();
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
    const checkVisibleChannels = async () => {
      // Check the first 150 channels in parallel for a "one-shot" experience
      const visible = channels.slice(0, 150);
      
      const checkOne = async (channel: Channel) => {
        if (channelStatus[channel.id]) return;
        
        // We set checking to true but we'll try to resolve it very quickly
        setChannelStatus(prev => ({ ...prev, [channel.id]: { online: true, checking: true } }));
        
        try {
          const resp = await fetch(`/api/channels/check?url=${encodeURIComponent(channel.url)}`);
          if (!resp.ok) throw new Error();
          const data = await resp.json();
          setChannelStatus(prev => ({ 
            ...prev, 
            [channel.id]: { online: !!data.online, checking: false } 
          }));
        } catch (e) {
          setChannelStatus(prev => ({ 
            ...prev, 
            [channel.id]: { online: false, checking: false } 
          }));
        }
      };

      // Increase parallel chunk size
      const chunks = [];
      for (let i = 0; i < visible.length; i += 20) {
        chunks.push(visible.slice(i, i + 20));
      }

      for (const chunk of chunks) {
        await Promise.all(chunk.map(c => checkOne(c)));
      }
    };

    if (channels.length > 0) {
      checkVisibleChannels();
    }
  }, [channels]);

  useEffect(() => {
    const loadEpg = async () => {
      if (!selectedChannel) {
        setEpgData([]);
        return;
      }
      setLoadingEpg(true);
      const customUrl = epgSources[selectedChannel.id];
      const data = await fetchEPG(selectedChannel.id, selectedChannel.name, customUrl);
      setEpgData(data);
      setLoadingEpg(false);
    };
    loadEpg();
  }, [selectedChannel, epgSources]);

  const handleToggleFavorite = async (channel: Channel) => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const isFav = favorites.some(f => f.channelId === channel.id);
    await toggleFavorite(channel, isFav);
  };

  const handleSaveEPGSource = async () => {
    if (!selectedChannel || !tempEpgUrl) return;
    if (!user) {
      await signInWithGoogle();
      return;
    }
    
    setIsParsingEpg(true);
    try {
       await saveEPGSource(selectedChannel.id, tempEpgUrl);
       setStatusMessage("Fonte EPG salva! Channel+ está processando via IA...");
       setShowEpgSourceModal(false);
       setTempEpgUrl('');
    } catch (e) {
       setStatusMessage("Erro ao salvar fonte EPG.");
    } finally {
       setIsParsingEpg(false);
       setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  const handleRecord = async (channel: Channel) => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const currentProg = epgData.find(p => new Date() >= p.start && new Date() <= p.end);
    await addRecording(channel, currentProg?.title || "Programa Atual");
    setStatusMessage("Gravação agendada na nuvem!");
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const filteredChannels = () => {
    let list: Channel[] = [];

    if (activeCategory === 'Favoritos') {
      list = favorites.map(f => ({
        id: f.channelId,
        name: f.name,
        logo: f.logo,
        url: f.url,
      }));
    } else if (activeCategory === 'Gravações') {
      list = recordings.map(r => ({
        id: r.id,
        name: r.channelName,
        logo: r.thumbnail,
        url: r.streamUrl,
        group: r.status.toUpperCase(),
      }));
    } else {
      list = channels;
    }
    
    let filtered = list.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Only remove offline channels if showOnlyOnline is true
    if (showOnlyOnline) {
      filtered = filtered.filter(c => {
        const status = channelStatus[c.id];
        // Hide if confirmed offline and NOT currently checking
        if (status && status.online === false && !status.checking) {
          return false;
        }
        return true;
      });
    }

    return filtered;
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;
    const userMsg = chatInput;
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsTyping(true);

    try {
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg,
          history: chatMessages.map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.text }]
          }))
        })
      });
      const data = await resp.json();
      setChatMessages(prev => [...prev, { role: 'model', text: data.text }]);
    } catch (e) {
      setChatMessages(prev => [...prev, { role: 'model', text: 'Desculpe, tive um erro ao processar sua mensagem.' }]);
    } finally {
      setIsTyping(false);
    }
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
    <div className="h-screen bg-[#000000] text-white flex flex-col sm:flex-row overflow-hidden font-sans">
      {/* 1. Left Side Rail - Desktop only */}
      <aside className="hidden sm:flex w-20 bg-[#000000] border-r border-white/5 flex-col items-center py-8 shrink-0 z-50">
        <div className="mb-12">
          <div className="w-10 h-10 bg-[#0047FF] rounded-xl flex items-center justify-center shadow-lg shadow-[#0047FF]/30 rotate-3">
            <span className="text-white font-black text-xl italic">+</span>
          </div>
        </div>

        <nav className="flex-1 flex flex-col gap-8">
          <NavIcon icon={<Search size={22} />} active={activeTab === 'search'} onClick={() => setActiveTab('search')} label="Busca" />
          <NavIcon icon={<Home size={22} />} active={activeTab === 'home'} onClick={() => setActiveTab('home')} label="Início" />
          <NavIcon icon={<Radio size={22} />} active={activeTab === 'live'} onClick={() => setActiveTab('live')} label="Ao Vivo" />
          <NavIcon icon={<Library size={22} />} active={activeTab === 'categories'} onClick={() => setActiveTab('categories')} label="Categorias" />
        </nav>

        <div className="mt-auto">
          <NavIcon 
            icon={user ? <div className="w-8 h-8 rounded-full bg-[#0047FF] flex items-center justify-center text-[10px] uppercase">{user.email?.substring(0, 2)}</div> : <UserIcon size={22} />} 
            active={activeTab === 'profile'} 
            onClick={() => setActiveTab('profile')} 
            label="Perfil"
          />
        </div>
      </aside>

      {/* 2. Main Scrollable Area */}
      <main className="flex-1 relative overflow-y-auto no-scrollbar scroll-smooth bg-[#000000]">
        {/* Mobile Header */}
        <header className="sm:hidden h-14 px-6 flex items-center justify-between sticky top-0 bg-black/80 backdrop-blur-md z-50 border-b border-white/5">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-[#0047FF] rounded flex items-center justify-center text-xs font-black italic shadow-lg shadow-[#0047FF]/20">+</div>
            <span className="text-sm font-black uppercase tracking-tighter">channel<span className="text-brand-accent">+</span></span>
          </div>
          <button onClick={() => setActiveTab('search')} className="p-2 bg-white/5 rounded-full">
            <Search size={18} />
          </button>
        </header>
        {/* Background Overlay for Hero transition */}
        <div className="absolute top-0 left-0 right-0 h-[80vh] bg-gradient-to-b from-[#14151C]/40 to-[#000000] -z-10" />

        {/* Hero Section */}
        {activeTab === 'home' && !selectedChannel && (
          <>
            <Hero 
              channel={channels.find(c => c.name.toLowerCase().includes('globo')) || channels[0]} 
              onWatch={() => setSelectedChannel(channels.find(c => c.name.toLowerCase().includes('globo')) || channels[0])}
            />
            <ClockBar />
          </>
        )}

        <div className="px-6 pb-32 relative z-10">
          {/* 1. HOME VIEW */}
          {activeTab === 'home' && (
            <div className="space-y-12 mt-8">
              <ChannelRow 
                title="Canais que Você Mais Assiste" 
                channels={channels.slice(0, 8)} 
                onSelect={setSelectedChannel}
              />
              <ChannelRow 
                title="Ao Vivo Agora: Esportes" 
                channels={channels.filter(c => c.group?.toLowerCase().includes('esporte')).slice(0, 8)} 
                onSelect={setSelectedChannel}
                isLive
              />
              <ChannelRow 
                title="Notícias e Variedades" 
                channels={channels.filter(c => !c.group?.toLowerCase().includes('esporte') && !c.group?.toLowerCase().includes('aberto')).slice(0, 8)} 
                onSelect={setSelectedChannel}
                isLive
              />
              
              {/* Category Bento Row */}
              <section className="mt-8">
                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-gray-400 mb-8 flex items-center gap-2">
                   Categorias Principais
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6">
                  {Object.keys(PLAYLISTS).slice(0, 6).map((cat) => (
                    <button 
                      key={cat}
                      onClick={() => { setActiveCategory(cat); setActiveTab('categories'); }}
                      className="aspect-square sm:aspect-video bg-[#121212] rounded-2xl border-2 border-white/5 flex flex-col items-center justify-center hover:bg-[#1A1A1A] hover:border-[#0047FF]/40 transition-all group overflow-hidden relative shadow-xl"
                    >
                      <div className="absolute inset-0 bg-gradient-to-tr from-[#0047FF]/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                      <Library className="text-gray-600 group-hover:text-[#0047FF] mb-2 transition-colors" size={24} />
                      <span className="text-[10px] font-black uppercase tracking-widest text-gray-500 group-hover:text-white transition-all text-center px-4">{cat}</span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* 2. LIVE VIEW */}
          {activeTab === 'live' && (
            <div className="pt-12 space-y-12">
              <div className="flex flex-col gap-2 mb-8">
                <h2 className="text-4xl font-black tracking-tighter">Ao Vivo Agora</h2>
                <p className="text-gray-500 font-bold uppercase text-xs tracking-widest">O que está passando em todos os seus canais</p>
              </div>
              <ChannelRow 
                title="Transmitindo No Momento" 
                channels={channels.slice(0, 15)} 
                onSelect={setSelectedChannel}
                isLive
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {channels.slice(15, 30).map(c => (
                  <div key={c.id} onClick={() => setSelectedChannel(c)} className="bg-[#121212] border border-white/5 p-4 rounded-2xl flex items-center gap-4 hover:border-white/20 transition-all cursor-pointer">
                    <img src={c.logo} className="w-12 h-12 object-contain" alt="" referrerPolicy="no-referrer" />
                    <div>
                      <h4 className="text-sm font-black uppercase tracking-tighter">{c.name}</h4>
                      <p className="text-[10px] text-brand-accent font-black uppercase">Faltam 22min</p>
                    </div>
                    <PlayCircle className="ml-auto text-gray-700" size={20} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. CATEGORIES VIEW */}
          {activeTab === 'categories' && (
            <div className="pt-12">
              <div className="flex items-center justify-between mb-12">
                <h2 className="text-4xl font-black tracking-tighter capitalize">{activeCategory}</h2>
                <div className="flex gap-2">
                  {Object.keys(PLAYLISTS).slice(0, 3).map(c => (
                    <button key={c} onClick={() => setActiveCategory(c)} className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all ${activeCategory === c ? 'bg-[#0047FF] border-[#0047FF] text-white' : 'border-white/10 text-gray-500'}`}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                {channels.map(c => (
                  <div key={c.id} onClick={() => setSelectedChannel(c)} className="group cursor-pointer">
                    <div className="aspect-video bg-[#121212] border-2 border-white/5 rounded-xl overflow-hidden mb-3 group-hover:border-[#0047FF] transition-all relative">
                      <img src={c.logo} className="w-full h-full object-contain p-6 group-hover:scale-110 transition-transform duration-500" alt="" referrerPolicy="no-referrer" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <PlayCircle size={32} className="text-white" />
                      </div>
                    </div>
                    <span className="text-xs font-black uppercase tracking-tighter text-gray-400 group-hover:text-white transition-colors">{c.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. SEARCH VIEW */}
          {activeTab === 'search' && (
             <div className="pt-12 max-w-4xl mx-auto">
               <div className="relative mb-12">
                 <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-[#0047FF]" size={24} />
                 <input 
                   autoFocus
                   placeholder="Que canal deseja assistir?"
                   className="w-full bg-[#121212] border-2 border-white/5 rounded-3xl py-7 px-16 text-2xl focus:outline-none focus:border-[#0047FF]/60 transition-all placeholder:text-gray-700 shadow-2xl font-black"
                   value={searchQuery}
                   onChange={(e) => setSearchQuery(e.target.value)}
                 />
               </div>
               {loadingChannels ? (
                 <div className="flex flex-col items-center justify-center py-24 gap-4">
                   <Loader2 className="animate-spin text-[#0047FF]" size={48} />
                   <p className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-500">Sincronizando Playlist...</p>
                 </div>
               ) : filteredChannels().length === 0 ? (
                 <div className="flex flex-col items-center justify-center py-24 gap-4 opacity-40">
                   <Tv size={48} className="text-gray-600" />
                   <p className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-500">Nenhum canal encontrado</p>
                 </div>
               ) : (
                 <ChannelRow 
                   title={searchQuery ? `Resultados para "${searchQuery}"` : "Explorar Canais"} 
                   channels={filteredChannels().slice(0, 40)} 
                   onSelect={setSelectedChannel}
                   isLive
                 />
               )}
             </div>
          )}

          {/* 5. PROFILE VIEW */}
          {activeTab === 'profile' && (
            <div className="pt-12 max-w-2xl mx-auto text-center">
               <div className="w-24 h-24 bg-gradient-to-tr from-[#0047FF] to-[#00C2FF] rounded-full mx-auto mb-6 flex items-center justify-center shadow-2xl shadow-[#0047FF]/30">
                 {user ? <span className="text-3xl font-black uppercase text-white">{user.email?.substring(0, 1)}</span> : <UserIcon size={40} />}
               </div>
               <h2 className="text-3xl font-black mb-2">{user ? user.email : "Visitante VIP"}</h2>
               <p className="text-gray-500 uppercase font-black text-xs tracking-widest mb-12">Plano Channel+ Premium • Ativo</p>
               
               <div className="grid grid-cols-1 gap-4 text-left">
                 <button onClick={() => setActiveTab('home')} className="bg-[#121212] border border-white/5 p-5 rounded-2xl flex items-center justify-between hover:bg-[#1A1A1A] transition-all">
                   <div className="flex items-center gap-4">
                     <Heart className="text-red-500" size={20} />
                     <span className="font-black uppercase text-xs tracking-widest">Meus Favoritos</span>
                   </div>
                   <span className="bg-white/10 px-3 py-1 rounded-full text-[10px] font-black">{favorites.length}</span>
                 </button>
                 <button onClick={() => auth.signOut()} className="bg-red-500/10 border border-red-500/20 p-5 rounded-2xl flex items-center justify-between group hover:bg-red-500 transition-all">
                   <span className="font-black uppercase text-xs tracking-widest text-red-500 group-hover:text-white">Sair da Conta</span>
                   <LogOut size={20} className="text-red-500 group-hover:text-white" />
                 </button>
               </div>
            </div>
          )}
        </div>

        {/* Video Overlays (Full screen player) */}
        <AnimatePresence>
          {selectedChannel && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed inset-0 bg-black z-[100] flex flex-col"
            >
              <div className="absolute top-6 left-6 z-[110] flex items-center gap-4">
                <button 
                  onClick={() => setSelectedChannel(null)}
                  className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center hover:bg-white/20 transition-all border border-white/10"
                >
                  <ChevronLeft size={24} />
                </button>
                <div className="flex flex-col">
                  <h2 className="text-xl font-bold tracking-tight">{selectedChannel.name}</h2>
                  <span className="text-[10px] uppercase font-black tracking-widest text-brand-accent">AO VIVO • HD</span>
                </div>
              </div>

              <div className="flex-1 bg-black flex flex-col items-center justify-center relative overflow-hidden px-4 py-12">
                {/* Background Glow */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full bg-[#0047FF]/10 blur-[120px] -z-10" />
                <div className="w-full max-w-5xl relative z-10 sm:rounded-2xl overflow-hidden shadow-2xl shadow-[#0047FF]/40 border border-white/10 bg-black aspect-video">
                  {selectedChannel.url ? (
                    <VideoPlayer src={selectedChannel.url} title={selectedChannel.name} />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-4 bg-gray-900">
                       <AlertCircle className="text-red-500" size={48} />
                       <p className="text-white font-bold">Link Offline</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Info Panel in Player */}
              <div className="h-1/2 sm:h-auto bg-[#000000] p-6 sm:p-8 overflow-y-auto no-scrollbar border-t border-white/5 relative">
                <div className="max-w-5xl mx-auto">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
                    {/* Live guide snapshot */}
                    <LiveSnapshot 
                      programs={epgData} 
                      channelName={selectedChannel.name} 
                      onSetSource={() => setShowEpgSourceModal(true)}
                      hasCustomSource={!!epgSources[selectedChannel.id]}
                    />
                  </div>
                  
                  <div className="h-px bg-white/5 mb-12" />
                  <EPGView programs={epgData} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 h-16 bg-[#000000]/95 backdrop-blur-xl border-t border-white/5 flex items-center justify-around z-50 pb-safe">
        <MobileNavBtn icon={<Home size={20} />} active={activeTab === 'home'} onClick={() => setActiveTab('home')} />
        <MobileNavBtn icon={<Radio size={20} />} active={activeTab === 'live'} onClick={() => setActiveTab('live')} />
        <MobileNavBtn icon={<Library size={20} />} active={activeTab === 'categories'} onClick={() => setActiveTab('categories')} />
        <MobileNavBtn icon={<UserIcon size={20} />} active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} />
      </nav>

      {/* EPG Source Modal */}
      <AnimatePresence>
        {showEpgSourceModal && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-6 sm:p-0">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowEpgSourceModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg bg-[#121212] border border-white/10 rounded-3xl overflow-hidden shadow-2xl"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#0047FF] rounded-xl flex items-center justify-center shadow-lg shadow-[#0047FF]/20">
                      <Plus size={20} className="text-white" />
                    </div>
                    <div>
                      <h3 className="text-xl font-black uppercase tracking-tighter">Fonte EPG IA</h3>
                      <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Configurar guia Dinâmico</p>
                    </div>
                  </div>
                  <button onClick={() => setShowEpgSourceModal(false)} className="p-2 hover:bg-white/5 rounded-full text-gray-500">
                    <X size={20} />
                  </button>
                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 ml-1">URL da Programação</label>
                    <input 
                      autoFocus
                      placeholder="Ex: https://www.emissora.com.br/programacao"
                      className="w-full bg-black/50 border border-white/5 rounded-2xl py-4 px-6 text-sm focus:outline-none focus:border-[#0047FF] transition-all placeholder:text-gray-700"
                      value={tempEpgUrl}
                      onChange={(e) => setTempEpgUrl(e.target.value)}
                    />
                  </div>

                  <div className="bg-[#0047FF]/10 border border-[#0047FF]/20 p-6 rounded-2xl">
                    <p className="text-xs font-bold text-gray-300 leading-relaxed">
                      O <span className="text-[#0047FF] font-black italic">Channel+ AI</span> vai ler o site informado, extrair os horários e nomes dos programas, e transformar em um guia completo para o seu aplicativo automaticamente.
                    </p>
                  </div>

                  <button 
                    onClick={handleSaveEPGSource}
                    disabled={isParsingEpg || !tempEpgUrl}
                    className="w-full bg-[#0047FF] hover:bg-[#1A5CFF] disabled:opacity-50 text-white font-black py-4 rounded-2xl uppercase tracking-widest text-xs transition-all shadow-xl shadow-[#0047FF]/20 flex items-center justify-center gap-3"
                  >
                    {isParsingEpg ? <Loader2 className="animate-spin" size={18} /> : <Radio size={18} />}
                    {isParsingEpg ? "Sincronizando via IA..." : "Ativar Programação Inteligente"}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Status / Notifications */}
      <AnimatePresence>
         {statusMessage && (
           <motion.div className="fixed bottom-6 right-6 bg-brand-accent text-white px-6 py-3 rounded-xl shadow-2xl font-black text-[10px] uppercase tracking-[0.2em] z-[200] border border-white/20">
             {statusMessage}
           </motion.div>
         )}
      </AnimatePresence>
    </div>
  );
}

// Helper Components
function NavIcon({ icon, active, onClick, label }: { icon: any, active: boolean, onClick: () => void, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={`relative group flex flex-col items-center justify-center transition-all ${active ? 'text-white' : 'text-gray-600 hover:text-gray-400'}`}
    >
      <div className={`p-2 transition-all ${active ? 'scale-110' : 'group-hover:scale-105'}`}>
        {icon}
      </div>
      <span className="text-[8px] uppercase font-black tracking-widest mt-1 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
        {label}
      </span>
      {active && (
        <motion.div 
          layoutId="activeTab"
          className="absolute -right-1 w-1 h-8 bg-brand-accent rounded-l-full shadow-lg shadow-brand-accent/50"
        />
      )}
    </button>
  );
}

function LiveSnapshot({ programs, channelName, onSetSource, hasCustomSource }: { programs: Program[], channelName: string, onSetSource: () => void, hasCustomSource: boolean }) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const brTime = new Date(now.getTime() - 3 * 3600000);
  const formattedDate = brTime.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  const formattedTime = brTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

  const sorted = [...programs].sort((a, b) => a.start.getTime() - b.start.getTime());
  const current = sorted.find(p => now >= p.start && now <= p.end);
  const currentIndex = current ? sorted.indexOf(current) : -1;
  const next = currentIndex !== -1 ? sorted[currentIndex + 1] : null;
  const after = currentIndex !== -1 ? sorted[currentIndex + 2] : null;

  const renderProg = (label: string, prog: Program | null, color: string) => (
    <div className="space-y-4 group">
      <span className={`text-[10px] font-black uppercase tracking-[0.4em] ${color}`}>{label}</span>
      {prog ? (
        <div className="space-y-2">
          <h5 className="text-base sm:text-xl font-black uppercase tracking-tight text-white group-hover:text-[#0047FF] transition-colors leading-tight">
            {prog.title}
          </h5>
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-2">
             <Clock size={12} className="text-[#0047FF]" />
             {prog.start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} • 
             <span className="text-gray-400">{prog.description || 'Grade Programada TVChanell+'}</span>
          </p>
          {label === 'AGORA' && (
             <div className="space-y-2 pt-2">
               <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                 <motion.div 
                   className="h-full bg-[#0047FF] shadow-[0_0_12px_rgba(0,71,255,0.6)]"
                   animate={{ width: `${((now.getTime() - prog.start.getTime()) / (prog.end.getTime() - prog.start.getTime())) * 100}%` }}
                   transition={{ duration: 1 }}
                 />
               </div>
               <div className="flex justify-between items-center text-[8px] font-black text-gray-600 uppercase tracking-widest">
                 <span>Início {prog.start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                 <span>Término {prog.end.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
               </div>
             </div>
          )}
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-white/5 border border-white/5 opacity-40">
          <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest text-center">Programação Channel+ Em Breve</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="col-span-full space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
          <div className="space-y-1">
            <h4 className="text-lg font-black tracking-tighter text-white uppercase flex items-center gap-3">
              GUIA DE TRANSMISSÃO
              {hasCustomSource && (
                <span className="bg-green-500/10 text-green-500 text-[8px] px-2 py-0.5 rounded-full border border-green-500/20">FONTE IA ATIVA</span>
              )}
            </h4>
            <div className="flex items-center gap-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-500">{channelName} • Premium Stream</p>
              <button 
                onClick={onSetSource}
                className="text-[8px] font-black uppercase tracking-widest px-2 py-1 bg-white/5 hover:bg-white/10 rounded-md border border-white/10 text-[#0047FF] transition-all"
              >
                {hasCustomSource ? "Editar URL EPG" : "+ Add EPG via URL"}
              </button>
            </div>
          </div>
        <div className="bg-[#121212] px-6 py-3 rounded-2xl border border-white/5 flex flex-col items-center sm:items-end">
          <span className="text-[10px] font-black text-[#0047FF] uppercase tracking-[0.4em] mb-1">BRASÍLIA • AO VIVO</span>
          <span className="text-sm font-black capitalize text-white leading-none tracking-tight">
            {formattedDate} • <span className="text-[#0047FF] tabular-nums">{formattedTime}</span>
          </span>
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        <div className="lg:col-span-1">{renderProg('AGORA', current || null, 'text-red-500')}</div>
        <div className="lg:col-span-1 border-white/5 sm:border-l sm:pl-12">{renderProg('PRÓXIMO', next || null, 'text-[#0047FF]')}</div>
        <div className="lg:col-span-1 border-white/5 sm:border-l sm:pl-12">{renderProg('DEPOIS', after || null, 'text-gray-600')}</div>
      </div>
    </div>
  );
}

function MobileNavBtn({ icon, active, onClick }: { icon: any, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`p-3 transition-all ${active ? 'text-brand-accent scale-110' : 'text-gray-500'}`}
    >
      {icon}
      {active && <div className="mt-1 w-1 h-1 bg-brand-accent rounded-full mx-auto" />}
    </button>
  );
}

function Hero({ channel, onWatch }: { channel?: Channel, onWatch: () => void }) {
  if (!channel) return null;
  // Dynamic mock program info for Demo
  const brTime = new Date(new Date().getTime() - 3 * 3600000);
  const h = brTime.getUTCHours();
  const m = brTime.getUTCMinutes();
  const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;

  const isGlobo = channel.name.toLowerCase().includes('globo');
  const isSBT = channel.name.toLowerCase().includes('sbt');
  
  let programTitle = isGlobo ? "Bom Dia Rio" : "Liga dos Campeões: Semifinal";
  let progress = isGlobo ? 85 : 65;

  if (isGlobo) {
    if (timeStr >= '04:00' && timeStr < '06:00') programTitle = 'Hora Um';
    else if (timeStr >= '06:00' && timeStr < '09:30') programTitle = 'Bom Dia Brasil';
    else if (timeStr >= '09:30' && timeStr < '10:35') programTitle = 'Encontro com Patrícia Poeta';
    progress = 40;
  } else if (isSBT) {
    if (timeStr >= '01:30' && timeStr < '06:00') programTitle = 'SBT Notícias';
    else if (timeStr >= '06:00' && timeStr < '08:30') programTitle = 'Se Liga Brasil';
    else if (timeStr >= '08:30' && timeStr < '12:45') programTitle = 'Primeiro Impacto';
    progress = 25;
  }

  return (
    <section className="relative h-[100vh] sm:h-[85vh] flex items-end p-6 sm:p-16 mb-12 group overflow-hidden">
      {/* Background with advanced gradient overlay */}
      <div className="absolute inset-0 -z-20">
        {channel.logo && (
          <motion.img 
            initial={{ scale: 1.1, opacity: 0 }}
            animate={{ scale: 1, opacity: 0.3 }}
            transition={{ duration: 2 }}
            src={channel.logo} 
            className="w-full h-full object-cover scale-150 blur-2xl" 
            alt="" 
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-[#000000]/80 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#000000] via-transparent to-transparent" />
      </div>

      <div className="max-w-4xl space-y-6 sm:y-8 relative pb-20 sm:pb-0">
        <div className="flex items-center gap-3">
          <img src={channel.logo} alt="" className="h-10 sm:h-16 object-contain filter brightness-200" referrerPolicy="no-referrer" />
          <div className="h-8 w-px bg-white/20 mx-2" />
          <span className="text-xl sm:text-3xl font-black uppercase tracking-tighter text-white">channel<span className="text-brand-accent">+</span> CANAIS</span>
        </div>

        <div className="space-y-3 sm:space-y-4">
          <div className="flex items-center gap-3">
            <span className="bg-red-600 text-white px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-black animate-pulse uppercase tracking-widest flex items-center gap-1">
              <span className="w-1 h-1 bg-white rounded-full" /> Ao Vivo
            </span>
            <span className="text-gray-400 font-bold text-[9px] sm:text-[10px] uppercase tracking-widest">HD | 1080P</span>
          </div>

          <h2 className="text-3xl sm:text-7xl font-black tracking-tighter leading-[0.85] text-white">
            {programTitle}
          </h2>
          
          <div className="flex items-center gap-4">
             <div className="flex-1 max-w-[200px] sm:max-w-xs bg-white/10 h-1 rounded-full overflow-hidden">
               <motion.div 
                 initial={{ width: 0 }}
                 animate={{ width: `${progress}%` }}
                 className="h-full bg-brand-accent shadow-[0_0_10px_rgba(59,130,246,0.5)]"
               />
             </div>
             <span className="text-[9px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest whitespace-nowrap">20min Restantes</span>
          </div>

          <p className="text-gray-300 text-sm sm:text-lg max-w-2xl font-medium leading-tight opacity-80 line-clamp-2 sm:line-clamp-none">
            {isGlobo ? "As principais notícias do Rio de Janeiro e do Brasil neste começo de manhã. Informação com credibilidade." : "Acompanhe o maior espetáculo do futebol europeu. A decisão que para o mundo agora na tela do seu Channel+."}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 sm:gap-4 pt-4 sm:pt-6">
          <button 
            onClick={onWatch}
            className="flex-1 sm:flex-none bg-[#0047FF] text-white px-6 sm:px-10 py-3 sm:py-4 rounded-xl text-xs sm:text-sm font-black uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-[#1A5CFF] transition-all shadow-2xl shadow-[#0047FF]/40"
          >
            <PlayCircle size={20} className="sm:w-6 sm:h-6" /> Assistir
          </button>
          <button className="flex-1 sm:flex-none bg-white/10 backdrop-blur-xl border border-white/10 text-white px-6 sm:px-10 py-3 sm:py-4 rounded-xl text-xs sm:text-sm font-black uppercase tracking-widest hover:bg-white/20 transition-all flex items-center justify-center gap-2">
            <Plus size={18} className="sm:w-5 sm:h-5" /> Minha Lista
          </button>
        </div>
      </div>
    </section>
  );
}

function ChannelRow({ title, channels, onSelect, isLive }: { title: string, channels: Channel[], onSelect: (c: Channel) => void, isLive?: boolean }) {
  if (channels.length === 0) return null;
  return (
    <section>
      <div className="flex justify-between items-end mb-6">
        <h3 className="text-sm sm:text-base font-black uppercase tracking-[0.2em] text-gray-400">
          {title}
        </h3>
        <button className="text-[10px] items-center gap-1 px-4 py-1.5 bg-white/5 rounded-full font-black uppercase tracking-widest text-[#0047FF] hover:bg-white/10 transition-colors hidden sm:flex">
          Visualizar Tudo
        </button>
      </div>
      <div className="flex gap-4 sm:gap-6 overflow-x-auto no-scrollbar pb-6 -mx-6 px-6 snap-x scroll-px-6">
        {channels.map((channel) => {
          const brTime = new Date(new Date().getTime() - 3 * 3600000);
          const minutes = brTime.getUTCMinutes();
          const progress = ((minutes % 30) / 30) * 100;

          return (
            <div 
              key={channel.id} 
              className="flex-shrink-0 w-[180px] sm:w-[280px] snap-start cursor-pointer group"
              onClick={() => onSelect(channel)}
            >
              <div className="aspect-video bg-[#121212] rounded-xl border-2 border-white/5 overflow-hidden mb-4 relative transition-all duration-300 group-hover:border-white/20 group-hover:shadow-2xl group-hover:shadow-white/5">
                <img 
                  src={channel.logo} 
                  className="w-full h-full object-contain p-8 group-hover:scale-110 transition-transform duration-700" 
                  alt={channel.name} 
                  referrerPolicy="no-referrer"
                />
                
                {/* Status Overlays */}
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/90 via-black/40 to-transparent flex flex-col justify-end">
                   {isLive && (
                     <div className="flex flex-col gap-1.5">
                       <div className="flex items-center justify-between">
                         <span className="text-[9px] font-black uppercase text-white truncate max-w-[70%]">
                           {(() => {
                             const now = new Date();
                             const brTime = new Date(now.getTime() - 3 * 3600000);
                             const h = brTime.getUTCHours();
                             const m = brTime.getUTCMinutes();
                             const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                             
                             const channelName = channel.name.toLowerCase();
                             if (channelName.includes('globo')) {
                               if (timeStr >= '04:00' && timeStr < '06:00') return 'Hora Um';
                               if (timeStr >= '06:00' && timeStr < '09:30') return 'Bom Dia Brasil';
                               if (timeStr >= '09:30' && timeStr < '10:35') return 'Encontro';
                               return 'Rede Globo';
                             }
                             if (channelName.includes('sbt')) {
                               if (timeStr >= '01:30' && timeStr < '06:00') return 'SBT Notícias';
                               if (timeStr >= '06:00' && timeStr < '08:30') return 'Se Liga Brasil';
                               if (timeStr >= '08:30' && timeStr < '12:45') return 'Primeiro Impacto';
                               return 'SBT Brasil';
                             }
                             return channel.group || 'Programação Ao Vivo';
                           })()}
                         </span>
                         <div className="bg-red-600 text-white text-[7px] font-black px-1.5 py-0.5 rounded-sm animate-pulse whitespace-nowrap">
                           AO VIVO
                         </div>
                       </div>
                       <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                         <motion.div 
                           className="h-full bg-[#0047FF] shadow-[0_0_8px_rgba(0,71,255,0.6)]" 
                           animate={{ width: `${progress}%` }}
                         />
                       </div>
                     </div>
                   )}
                </div>
                
                <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <h4 className="text-[13px] font-extrabold text-white uppercase truncate mb-1">{channel.name}</h4>
                  <p className="text-[10px] text-gray-500 uppercase tracking-widest font-black truncate opacity-60">
                    {isLive ? "Transmitindo Agora" : (channel.group || "Grade Programada")}
                  </p>
                </div>
                <div className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity translate-x-2 group-hover:translate-x-0">
                  <PlayCircle size={16} className="text-white" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

