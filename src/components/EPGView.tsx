import React, { useState } from 'react';
import { Calendar, Clock, Globe } from 'lucide-react';
import { motion } from 'motion/react';
import { Program } from '../types';

const TIMEZONES = [
  { name: 'BRT', offset: -3, label: 'Brasília' },
  { name: 'AMT', offset: -4, label: 'Manaus' },
  { name: 'ACT', offset: -5, label: 'Acre' },
];

interface EPGViewProps {
  programs: Program[];
}

export const EPGView: React.FC<EPGViewProps> = ({ programs }) => {
  const [selectedTz, setSelectedTz] = useState(TIMEZONES[0]);

  const formatTime = (date: Date) => {
    // Current UTC time of the program
    const utc = date.getTime() + (date.getTimezoneOffset() * 60000);
    const tzDate = new Date(utc + (3600000 * selectedTz.offset));
    return tzDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  };

  const sortedPrograms = [...programs].sort((a, b) => a.start.getTime() - b.start.getTime());
  const now = new Date();
  
  // Group programs by day
  const groupedPrograms: Record<string, Program[]> = {};
  sortedPrograms.forEach(p => {
    const dateStr = p.start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    if (!groupedPrograms[dateStr]) groupedPrograms[dateStr] = [];
    groupedPrograms[dateStr].push(p);
  });

  if (programs.length === 0) {
    return null;
  }

  return (
    <div className="mt-8 flex-1">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="space-y-1">
          <h4 className="text-[10px] font-black text-[#0047FF] uppercase tracking-[0.3em] flex items-center gap-2">
            <Clock size={12} /> GUIA DE PROGRAMAÇÃO COMPLETO
          </h4>
          <p className="text-[9px] text-gray-500 uppercase font-bold">Horário de Brasília (BRT)</p>
        </div>
        
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {TIMEZONES.map(tz => (
            <button
              key={tz.name}
              onClick={() => setSelectedTz(tz)}
              className={`px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest transition-all border ${
                selectedTz.name === tz.name 
                  ? 'bg-[#0047FF] text-white border-[#0047FF] shadow-lg shadow-[#0047FF]/20' 
                  : 'bg-white/5 text-gray-500 border-white/5 hover:bg-white/10'
              }`}
            >
              {tz.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-12 pb-12">
        {Object.entries(groupedPrograms).map(([date, items]) => (
          <div key={date} className="space-y-4">
            <div className="sticky top-0 bg-[#000000] py-4 z-20 border-b border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Calendar size={14} className="text-[#0047FF]" />
                <span className="text-xs font-black uppercase tracking-[0.2em] text-white">
                  {date === now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) ? 'PROGRAMAÇÃO DE HOJE' : `PROGRAMAÇÃO DO DIA ${date}`}
                </span>
              </div>
              <span className="text-[10px] font-black text-gray-600 uppercase tracking-widest">{items.length} PROGRAMAS</span>
            </div>

            <div className="space-y-0 relative">
              <div className="absolute left-[59px] top-4 bottom-4 w-px bg-white/5" />
              
              {items.map((prog) => {
                const isLive = now >= prog.start && now <= prog.end;
                const isPast = now > prog.end;
                
                return (
                  <div key={prog.id} className={`flex gap-6 items-start group relative py-4 transition-all ${isLive ? 'bg-[#0047FF]/5 -mx-4 px-4 rounded-xl border border-[#0047FF]/10' : ''}`}>
                    <span className={`w-12 text-[11px] font-mono text-right pt-0.5 ${isLive ? 'text-[#0047FF] font-bold' : isPast ? 'text-gray-700' : 'text-gray-500'}`}>
                      {formatTime(prog.start)}
                    </span>
                    
                    <div className="relative mt-1.5">
                      <div className={`w-2.5 h-2.5 rounded-full z-10 transition-all border-2 ${
                        isLive 
                          ? 'bg-[#0047FF] border-white/40 scale-125 shadow-[0_0_12px_rgba(0,71,255,0.6)]' 
                          : isPast ? 'bg-gray-800 border-gray-700' : 'bg-[#121212] border-white/10 group-hover:border-[#0047FF]/40'
                      }`} />
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center gap-3 flex-wrap">
                        <p className={`text-sm font-black uppercase tracking-tight transition-colors ${
                          isLive ? 'text-white' : isPast ? 'text-gray-600 line-through decoration-gray-800' : 'text-gray-300 group-hover:text-white'
                        }`}>
                          {prog.title}
                        </p>
                        {isLive && (
                          <motion.span 
                            animate={{ opacity: [1, 0.5, 1] }}
                            transition={{ repeat: Infinity, duration: 1.5 }}
                            className="bg-red-600 px-2 py-0.5 rounded-sm text-[8px] font-black uppercase text-white shadow-lg shadow-red-600/20"
                          >
                            NO AR AGORA
                          </motion.span>
                        )}
                      </div>
                      <p className={`text-[10px] uppercase font-bold mt-1 tracking-wide ${isPast ? 'text-gray-800' : 'text-gray-600'}`}>
                        {prog.description || 'Programação oficial TVChanell+'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex items-center gap-4">
        <div className="flex items-center gap-2 bg-blue-500/5 border border-blue-500/10 px-3 py-1.5 rounded text-[10px] text-blue-400 font-bold uppercase tracking-tighter">
          <Calendar size={12} /> 7 Days Playback
        </div>
        <span className="text-[10px] text-gray-600 uppercase italic">Em breve via nuvem</span>
      </div>
    </div>
  );
};
