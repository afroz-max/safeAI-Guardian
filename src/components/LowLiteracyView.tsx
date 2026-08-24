import React from 'react';
import { Mic, AlertTriangle, CheckCircle2, Volume2, Shield } from 'lucide-react';
import { Language } from '../types';
import { translations } from '../i18n/translations';
import { audioAlert } from '../utils/audioAlert';

interface LowLiteracyViewProps {
  language: Language;
  onTriggerEmergency: () => void;
  onOpenVoiceChat: () => void;
  onExitLowLiteracy: () => void;
  hasActiveEmergency: boolean;
  onImSafe: () => void;
}

export const LowLiteracyView: React.FC<LowLiteracyViewProps> = ({
  language,
  onTriggerEmergency,
  onOpenVoiceChat,
  onExitLowLiteracy,
  hasActiveEmergency,
  onImSafe,
}) => {
  const t = translations[language];

  const handleSpeakInstruction = () => {
    const text =
      language === 'te'
        ? 'సహాయం కోసం ఎరుపు రంగు బటన్ నొక్కండి. మాట్లాడటానికి మైక్ బటన్ నొక్కండి. మీరు సురక్షితంగా ఉంటే ఆకుపచ్చ బటన్ నొక్కండి.'
        : language === 'hi'
        ? 'मदद के लिए लाल बटन दबाएं। बोलने के लिए माइक बटन दबाएं। यदि आप सुरक्षित हैं तो हरा बटन दबाएं।'
        : 'Press the RED button for immediate help. Press the MIC button to speak. Press the GREEN button if you are safe.';
    audioAlert.speak(text, language);
  };

  return (
    <div className="min-h-[calc(100vh-60px)] bg-black text-white p-4 flex flex-col justify-between max-w-md mx-auto">
      {/* Top Audio Prompt */}
      <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-900 border border-slate-700">
        <button
          onClick={handleSpeakInstruction}
          className="flex items-center gap-2 text-cyan-400 font-bold text-sm"
        >
          <Volume2 className="w-6 h-6 animate-pulse" />
          <span>{language === 'te' ? 'వినండి' : language === 'hi' ? 'सुनें' : 'Listen Instructions'}</span>
        </button>

        <button
          onClick={onExitLowLiteracy}
          className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs text-slate-300 font-bold"
        >
          Normal Mode ✕
        </button>
      </div>

      {/* 3 Large High-Contrast Buttons */}
      <div className="space-y-4 my-auto py-4">
        {/* 1. Voice Talk Button */}
        <button
          onClick={onOpenVoiceChat}
          className="w-full py-7 rounded-3xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex flex-col items-center justify-center gap-2 shadow-2xl shadow-cyan-500/40 active:scale-95 transition-transform"
        >
          <Mic className="w-12 h-12" />
          <span className="text-2xl font-black tracking-wide uppercase">
            🎙️ {t.lowLiteracyTalk}
          </span>
        </button>

        {/* 2. Urgent Help Button */}
        <button
          onClick={onTriggerEmergency}
          className="w-full py-9 rounded-3xl bg-rose-600 hover:bg-rose-500 text-white flex flex-col items-center justify-center gap-2 shadow-2xl shadow-rose-600/60 active:scale-95 transition-transform animate-pulse-intense"
        >
          <AlertTriangle className="w-16 h-16 fill-white" />
          <span className="text-3xl font-black tracking-wide uppercase">
            🚨 {t.lowLiteracyHelp}
          </span>
        </button>

        {/* 3. I'm Safe Button */}
        <button
          onClick={onImSafe}
          className="w-full py-7 rounded-3xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex flex-col items-center justify-center gap-2 shadow-2xl shadow-emerald-500/40 active:scale-95 transition-transform"
        >
          <CheckCircle2 className="w-12 h-12 fill-slate-950" />
          <span className="text-2xl font-black tracking-wide uppercase">
            🛑 {t.lowLiteracySafe}
          </span>
        </button>
      </div>

      {/* Bottom Status */}
      <div className="p-3 text-center text-xs font-mono text-emerald-400 border-t border-slate-900">
        🟢 SafeAI Easy Accessibility Protection Active
      </div>
    </div>
  );
};
