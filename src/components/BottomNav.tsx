import React from 'react';
import { Home, Heart, Tv, Download, Settings } from 'lucide-react';
import { Category } from '../types';

interface BottomNavProps {
  activeCategory: Category;
  onCategoryChange: (category: Category) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeCategory, onCategoryChange }) => {
  const tabs: { label: Category; icon: any; label_pt: string }[] = [
    { label: 'Geral Brasil', icon: Home, label_pt: 'Início' },
    { label: 'Favoritos', icon: Heart, label_pt: 'Favoritos' },
    { label: 'Gravações', icon: Tv, label_pt: 'Canais' },
    { label: 'Esportes', icon: Download, label_pt: 'Esportes' },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 h-14 bg-[#07080B]/95 backdrop-blur-xl border-t border-white/5 flex items-center justify-around px-4 z-50 pb-safe">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeCategory === tab.label;
        
        return (
          <button
            key={tab.label}
            onClick={() => onCategoryChange(tab.label)}
            className={`flex flex-col items-center justify-center gap-1 transition-all flex-1 h-full ${
              isActive ? 'text-brand-accent' : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            <Icon size={20} />
            <span className="text-[9px] font-bold uppercase tracking-widest leading-none">
              {tab.label_pt}
            </span>
          </button>
        );
      })}
    </div>
  );
};
