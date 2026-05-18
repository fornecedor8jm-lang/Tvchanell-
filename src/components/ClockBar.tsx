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

  const formatTime = (offset: number) => {
    // Current UTC time
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const newDate = new Date(utc + (3600000 * offset));
    return newDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <div className="bg-black/40 border-y border-white/5 px-4 py-2 flex flex-wrap gap-4 items-center justify-center overflow-x-auto no-scrollbar whitespace-nowrap">
      {TIMEZONES.map((tz) => (
        <div key={tz.name} className="flex items-center gap-2">
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-widest">{tz.label}</span>
          <span className="text-[11px] font-mono text-brand-accent tabular-nums bg-brand-accent/5 px-2 py-0.5 rounded border border-brand-accent/10">
            {formatTime(tz.offset)}
          </span>
          <span className="text-[7px] text-gray-700 font-bold">{tz.name}</span>
        </div>
      ))}
    </div>
  );
};
