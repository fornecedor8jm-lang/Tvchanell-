import React, { useEffect, useState } from 'react';

const TIMEZONES = [
  { name: 'FNT', offset: -2, label: 'Noronha' },
  { name: 'BRT', offset: -3, label: 'Brasília' },
  { name: 'AMT', offset: -4, label: 'Manaus' },
  { name: 'ACT', offset: -5, label: 'Acre' },
];

export const ClockBar: React.FC = () => {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const getTimeInTimezone = (offset: number) => {
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    return new Date(utc + (3600000 * offset));
  };

  const saoPauloTime = getTimeInTimezone(-3);
  
  const formattedDate = saoPauloTime.toLocaleDateString('pt-BR', { 
    day: '2-digit', 
    month: '2-digit', 
    year: 'numeric', 
    timeZone: 'America/Sao_Paulo' 
  });

  const formattedTime = saoPauloTime.toLocaleTimeString('pt-BR', { 
    hour: '2-digit', 
    minute: '2-digit', 
    second: '2-digit', 
    hour12: false,
    timeZone: 'America/Sao_Paulo'
  });
  
  // Calculate Week Number based on Sao Paulo Time
  const startOfYear = new Date(saoPauloTime.getFullYear(), 0, 1);
  const diff = saoPauloTime.getTime() - startOfYear.getTime();
  const oneWeek = 604800000;
  const weekNumber = Math.ceil((diff + (startOfYear.getDay() + 1) * 86400000) / oneWeek);

  return (
    <div className="bg-[#000000] border-y border-white/5 py-4 flex flex-col gap-4 items-center justify-center shrink-0">
      <div className="flex flex-col items-center">
        <div className="flex items-center gap-3">
          <span className="text-sm sm:text-lg font-mono font-bold tracking-widest text-white tabular-nums">
            CHANNEL<span className="text-[#0047FF]">+</span> • {formattedDate} • <span className="text-[#0047FF]">{formattedTime}</span>
          </span>
        </div>
        <div className="flex items-center gap-4 mt-2">
          <span className="text-[8px] font-black uppercase tracking-[0.3em] text-gray-400">
            Horário de Brasília (BRT) • Guia Inteligente
          </span>
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 bg-[#0047FF] rounded-full animate-pulse" />
            <span className="text-[8px] font-black uppercase tracking-widest text-[#0047FF]/80">EPG AI Sync</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center justify-center overflow-x-auto no-scrollbar whitespace-nowrap px-4 w-full max-w-4xl">
        {TIMEZONES.map((tz) => (
          <div key={tz.name} className="flex items-center gap-2 px-3 py-1 bg-[#121212] rounded-full border border-white/5 group hover:border-[#0047FF]/40 transition-all">
            <span className="text-[7px] font-black text-gray-600 uppercase tracking-widest group-hover:text-gray-400">{tz.label}</span>
            <span className="text-[9px] font-mono text-gray-400 tabular-nums group-hover:text-white">
              {getTimeInTimezone(tz.offset).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false })}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
