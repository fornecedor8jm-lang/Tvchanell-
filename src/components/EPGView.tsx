import React, { useState } from 'react';
import { Calendar, Clock, Globe } from 'lucide-react';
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
  
  // Filter for now and future
  const upcomingPrograms = sortedPrograms.filter(p => p.end > now).slice(0, 5);

  if (upcomingPrograms.length === 0) {
    return (
      <div className="mt-8 flex-1">
        <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-4 flex items-center gap-2">
          <Clock size={12} /> EPG • Sem Programação
        </h4>
        <div className="bg-white/5 rounded-lg p-6 border border-white/5 text-center">
          <p className="text-[10px] text-gray-600 uppercase italic">Dados de programação não disponíveis para este canal.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 flex-1">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center gap-2">
          <Clock size={12} /> EPG • No Ar & Próximos
        </h4>
        
        <div className="flex gap-1 overflow-x-auto no-scrollbar">
          {TIMEZONES.map(tz => (
            <button
              key={tz.name}
              onClick={() => setSelectedTz(tz)}
              className={`px-2 py-1 rounded text-[8px] font-bold uppercase transition-all ${
                selectedTz.name === tz.name 
                  ? 'bg-brand-accent text-white shadow-lg shadow-brand-accent/20' 
                  : 'bg-white/5 text-gray-500 hover:bg-white/10'
              }`}
            >
              {tz.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-0 relative">
        <div className="absolute left-[59px] top-0 bottom-0 w-px bg-white/5" />
        
        {upcomingPrograms.map((prog) => {
          const isLive = now >= prog.start && now <= prog.end;
          
          return (
            <div key={prog.id} className="flex gap-4 items-center group relative py-3">
              <span className={`w-12 text-[11px] font-mono text-right ${isLive ? 'text-brand-accent' : 'text-gray-500'}`}>
                {formatTime(prog.start)}
              </span>
              <div className={`w-2.5 h-2.5 rounded-full z-10 transition-colors border ${
                isLive ? 'bg-brand-accent border-white/20 scale-125 shadow-lg shadow-brand-accent/50' : 'bg-brand-bg border-white/10 group-hover:border-blue-500'
              }`} />
              <div className={`flex-1 border-b border-white/5 pb-1 ${isLive ? 'bg-brand-accent/5 -mx-2 px-2 rounded-t' : ''}`}>
                <div className="flex items-center gap-2">
                  <p className={`text-sm font-medium transition-colors ${isLive ? 'text-white' : 'text-gray-300 group-hover:text-blue-400'}`}>
                    {prog.title}
                  </p>
                  {isLive && <span className="bg-red-600 px-1 py-[1px] rounded-[2px] text-[7px] font-black uppercase text-white">NO AR</span>}
                </div>
                <p className="text-[11px] text-gray-600 mt-0.5 line-clamp-1">{prog.description || 'Nenhuma descrição disponível'}</p>
              </div>
            </div>
          );
        })}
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
