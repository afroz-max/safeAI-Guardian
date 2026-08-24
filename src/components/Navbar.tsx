import React, { useState } from 'react';
import { Shield, Radio, Volume2, Globe, Bell, Sparkles, AlertOctagon, Eye, Database } from 'lucide-react';
import { Language, SafetyNotification, AppMode } from '../types';
import { translations } from '../i18n/translations';

interface NavbarProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  isOffline: boolean;
  onToggleOffline: () => void;
  isLowLiteracy: boolean;
  onToggleLowLiteracy: () => void;
  appMode: AppMode;
  onToggleAppMode: () => void;
  deviceRole?: 'PHONE_A' | 'PHONE_B' | 'DUAL_SIM';
  onDeviceRoleChange?: (role: 'PHONE_A' | 'PHONE_B' | 'DUAL_SIM') => void;
  isSocketConnected?: boolean;
  onTriggerEmergency: () => void;
  onTriggerSilentEmergency?: () => void;
  onOpenDemo: () => void;
  onOpenResponder: () => void;
  onOpenRelay?: () => void;
  notifications: SafetyNotification[];
}

export const Navbar: React.FC<NavbarProps> = ({
  language,
  onLanguageChange,
  isOffline,
  onToggleOffline,
  isLowLiteracy,
  onToggleLowLiteracy,
  appMode,
  onToggleAppMode,
  deviceRole = 'PHONE_A',
  onDeviceRoleChange,
  isSocketConnected = true,
  onTriggerEmergency,
  onTriggerSilentEmergency,
  onOpenDemo,
  onOpenResponder,
  onOpenRelay,
  notifications,
}) => {
  const t = translations[language];
  const [showNotifs, setShowNotifs] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const isBleSupported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  const isGpsSupported = typeof navigator !== 'undefined' && 'geolocation' in navigator;

  return (
    <header className="sticky top-0 z-40 w-full bg-[#050b18]/90 backdrop-blur-md border-b border-slate-800/80 px-4 py-2.5 transition-all">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2">
        {/* Brand & Connection Status Badges */}
        <div className="flex items-center justify-between w-full md:w-auto gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 shadow-md shadow-cyan-500/20 text-slate-950">
              <Shield className="w-5 h-5 text-slate-950 fill-slate-950" />
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${isSocketConnected ? 'bg-emerald-400' : 'bg-rose-400'} opacity-75`}></span>
                <span className={`relative inline-flex rounded-full h-3 w-3 ${isSocketConnected ? 'bg-emerald-500' : 'bg-rose-500'} border border-[#050b18]`}></span>
              </span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base tracking-tight text-white font-mono">
                  SafeAI<span className="text-cyan-400 font-sans ml-1 font-semibold text-sm">Guardian</span>
                </span>
              </div>
              {/* Service Health Indicators */}
              <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono mt-0.5">
                <span className={`px-1.5 py-0.2 rounded font-bold ${isGpsSupported ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60' : 'bg-rose-950/80 text-rose-300 border border-rose-700/60'}`}>
                  GPS: {isGpsSupported ? '🟢 ACTIVE' : '🔴 UNAVAILABLE'}
                </span>
                <span className={`px-1.5 py-0.2 rounded font-bold ${!isOffline ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60' : 'bg-rose-950/80 text-rose-300 border border-rose-700/60'}`}>
                  NET: {!isOffline ? '🟢 ONLINE' : '🔴 OFFLINE'}
                </span>
                <span className={`px-1.5 py-0.2 rounded font-bold ${appMode === 'REAL' ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60' : 'bg-amber-950/80 text-amber-300 border border-amber-700/60'}`}>
                  DB: {appMode === 'REAL' ? '🟢 CONNECTED' : '🟡 DEMO MODE'}
                </span>
                <span className={`px-1.5 py-0.2 rounded font-bold ${isBleSupported ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60' : 'bg-rose-950/80 text-rose-300 border border-rose-700/60'}`}>
                  BLE: {isBleSupported ? '🟢 AVAILABLE' : '🔴 UNSUPPORTED'}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Silent SOS Button in Header */}
          {onTriggerSilentEmergency && (
            <button
              id="btn-silent-sos-header"
              onClick={onTriggerSilentEmergency}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-extrabold text-xs shadow-md transition-all active:scale-95 shrink-0"
              title="Activate discreet Silent SOS without loud siren"
            >
              <AlertOctagon className="w-3.5 h-3.5 text-cyan-400" />
              <span>🆘 SILENT SOS</span>
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Device Role Selector (Phone A / Phone B / Dual Sim) */}
          {onDeviceRoleChange && (
            <select
              id="select-device-role"
              value={deviceRole}
              onChange={(e) => onDeviceRoleChange(e.target.value as any)}
              className="bg-slate-900 border border-cyan-500/50 text-cyan-300 text-xs rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-cyan-500 font-semibold cursor-pointer"
              title="Switch active role between Phone A (Distress Sender), Phone B (Guardian Receiver), or Dual Simulator"
            >
              <option value="PHONE_A">📱 Phone A (Sender)</option>
              <option value="PHONE_B">🛡️ Phone B (Guardian)</option>
              <option value="DUAL_SIM">📱📱 Dual Simulator</option>
            </select>
          )}
          {/* App Mode Toggle (REAL MODE / DEMO MODE) */}
          <button
            id="btn-toggle-mode"
            onClick={onToggleAppMode}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold border transition-all ${
              appMode === 'REAL'
                ? 'bg-cyan-950/80 border-cyan-500/80 text-cyan-300 shadow-sm shadow-cyan-500/20'
                : 'bg-amber-950/80 border-amber-500/80 text-amber-300'
            }`}
            title={appMode === 'REAL' ? 'Connected to PostgreSQL DB & Real GPS. Click to switch to Demo Mode.' : 'Using Presentation Sample Data. Click to switch to Real Database Mode.'}
          >
            <Database className="w-3.5 h-3.5" />
            <span className="font-mono text-[11px]">{appMode === 'REAL' ? 'REAL DB' : 'DEMO MODE'}</span>
          </button>

          {/* Hackathon Demo Tour Button */}
          <button
            id="btn-demo-tour"
            onClick={onOpenDemo}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 border border-amber-500/40 text-amber-300 text-xs font-semibold shadow-sm transition-all active:scale-95"
            title="Launch 2-Minute Hackathon Demo Mode"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden xs:inline">🎬 Tour</span>
          </button>

          {/* Offline Simulation Toggle */}
          <button
            id="btn-toggle-offline"
            onClick={onToggleOffline}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border transition-colors ${
              isOffline
                ? 'bg-rose-950/80 border-rose-600 text-rose-300'
                : 'bg-emerald-950/40 border-emerald-800/80 text-emerald-400'
            }`}
            title="Toggle simulated offline state"
          >
            <Radio className="w-3 h-3 animate-pulse" />
            <span className="text-[11px] font-mono">{isOffline ? 'OFFLINE' : 'ONLINE'}</span>
          </button>

          {/* Low-Literacy Mode Toggle */}
          <button
            id="btn-low-literacy-toggle"
            onClick={onToggleLowLiteracy}
            className={`p-1.5 rounded-lg border text-xs transition-colors ${
              isLowLiteracy
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
            title={isLowLiteracy ? 'Exit Easy Accessibility Mode' : 'Switch to Easy Visual Mode'}
          >
            <Eye className="w-4 h-4" />
          </button>

          {/* Language Selector */}
          <div className="relative flex items-center">
            <select
              id="select-language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as Language)}
              className="appearance-none bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 text-xs rounded-lg pl-6 pr-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-cyan-500 font-medium cursor-pointer"
            >
              <option value="en">English</option>
              <option value="te">తెలుగు</option>
              <option value="hi">हिंदी</option>
            </select>
            <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-1.5 pointer-events-none" />
          </div>

          {/* Mesh Relay Link */}
          {onOpenRelay && (
            <button
              id="btn-mesh-relay"
              onClick={onOpenRelay}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-medium transition-colors"
              title="SafeAI Bluetooth Mesh Relay Network"
            >
              <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span>Mesh Relay</span>
            </button>
          )}

          {/* Responder / Dispatcher Feed Link */}
          <button
            id="btn-responder-feed"
            onClick={onOpenResponder}
            className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-medium transition-colors"
            title="Responder Triage Dashboard"
          >
            <Shield className="w-3.5 h-3.5 text-cyan-400" />
            <span>Responder View</span>
          </button>

          {/* Notifications Dropdown Toggle */}
          <div className="relative">
            <button
              id="btn-notifications"
              onClick={() => setShowNotifs(!showNotifs)}
              className="relative p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-cyan-500 text-slate-950 font-bold text-[10px] rounded-full flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Notification Drawer */}
            {showNotifs && (
              <div className="absolute right-0 mt-2 w-80 max-w-[90vw] glass-panel rounded-xl shadow-2xl p-3 z-50 border border-slate-700 text-left">
                <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-2">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">Safety Alerts</span>
                  <span className="text-[10px] text-cyan-400 font-mono">Live Sync</span>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {notifications.map((n) => (
                    <div key={n.id} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 text-xs">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-200">
                        <span>{n.title}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{n.timestamp}</span>
                      </div>
                      <p className="text-slate-400 text-[11px] mt-0.5">{n.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
