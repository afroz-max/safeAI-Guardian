import React from 'react';
import { Home, MessageSquare, MapPin, Users, ShieldAlert, Radio } from 'lucide-react';
import { Language } from '../types';

interface BottomNavProps {
  activeTab: 'home' | 'chat' | 'map' | 'guardians' | 'safety' | 'responder' | 'relay';
  onSelectTab: (tab: 'home' | 'chat' | 'map' | 'guardians' | 'safety' | 'responder' | 'relay') => void;
  language: Language;
  hasActiveEmergency: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  language,
  hasActiveEmergency,
}) => {
  const tabs = [
    {
      id: 'home' as const,
      label: language === 'te' ? 'హోమ్' : language === 'hi' ? 'होम' : 'Home',
      icon: Home,
    },
    {
      id: 'chat' as const,
      label: language === 'te' ? 'SafeAI' : language === 'hi' ? 'SafeAI' : 'SafeAI',
      icon: MessageSquare,
      badge: 'AI',
    },
    {
      id: 'map' as const,
      label: language === 'te' ? 'లైవ్ GPS' : language === 'hi' ? 'लाइव GPS' : 'Live GPS',
      icon: MapPin,
      badge: 'LIVE',
    },
    {
      id: 'guardians' as const,
      label: language === 'te' ? 'గార్డియన్స్' : language === 'hi' ? 'संरक्षक' : 'Guardians',
      icon: Users,
    },
    {
      id: 'safety' as const,
      label: language === 'te' ? 'టూల్స్' : language === 'hi' ? 'सुरक्षा' : 'Safety',
      icon: ShieldAlert,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 bg-[#050b18]/95 backdrop-blur-lg border-t border-slate-800/90 px-2 py-1.5 pb-safe">
      <div className="max-w-lg mx-auto flex items-center justify-around">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              id={`nav-tab-${tab.id}`}
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all duration-200 ${
                isActive
                  ? 'text-cyan-400 bg-cyan-950/40 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 transition-transform ${isActive ? 'scale-110' : ''}`} />
                {tab.badge && (
                  <span className="absolute -top-1 -right-2 text-[9px] font-bold px-1 bg-cyan-500 text-slate-950 rounded-full leading-tight font-mono">
                    {tab.badge}
                  </span>
                )}
                {hasActiveEmergency && tab.id === 'home' && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping" />
                )}
              </div>
              <span className="text-[11px] mt-0.5 tracking-tight">{tab.label}</span>
              {isActive && (
                <div className="absolute -bottom-1 w-5 h-0.5 bg-cyan-400 rounded-full" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
