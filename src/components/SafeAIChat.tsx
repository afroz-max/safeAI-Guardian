import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Sparkles,
  AlertTriangle,
  Volume2,
  Shield,
  Bot,
  RefreshCw,
  MapPin,
  PhoneCall,
  Users,
  Compass,
  CheckCircle2,
  Globe,
  Radio,
} from 'lucide-react';
import { Language, LocationData } from '../types';
import { translations } from '../i18n/translations';
import { audioAlert } from '../utils/audioAlert';
import {
  detectMessageLanguage,
  classifyQueryType,
  generateLocalAIResponse,
  ChatContextState,
  SuggestedAction,
  QueryType,
} from '../utils/aiEngine';

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  detectedLang?: Language;
  queryType?: QueryType;
  suggestedActions?: SuggestedAction[];
  suggestSafetyMode?: boolean;
}

interface SafeAIChatProps {
  language: Language;
  location: LocationData | null;
  onTriggerEmergency: () => void;
  isOffline: boolean;
  onNavigateTab?: (tab: 'dashboard' | 'map' | 'chat' | 'guardians' | 'reports') => void;
}

export const SafeAIChat: React.FC<SafeAIChatProps> = ({
  language: initialLanguage,
  location,
  onTriggerEmergency,
  isOffline,
  onNavigateTab,
}) => {
  const t = translations[initialLanguage];

  // Conversation context state
  const [contextState, setContextState] = useState<ChatContextState>({
    language: initialLanguage,
    activeIntents: [],
    incidentActive: false,
    turnCount: 0,
  });

  const activeLang = contextState.language;

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init-1',
      sender: 'ai',
      text:
        activeLang === 'te'
          ? 'నమస్కారం, నేను మీ SafeAI భద్రతా సహచరుడిని. మీ సరిహద్దులు మరియు GPS సురక్షితంగా అనుసంధానించబడ్డాయి. నాకు టైప్ చేయండి లేదా మాట్లాడండి.'
          : activeLang === 'hi'
          ? 'नमस्ते, मैं आपका SafeAI सुरक्षा सहायक हूँ। आपकी लाइव लोकेशन और आपातकालीन सेवाएं सक्रिय हैं। मुझसे बोलकर या लिखकर बात करें।'
          : "Hello, I am SafeAI, your 24/7 personal safety companion. Your live location and emergency tools are active. Speak or type to me anytime.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      detectedLang: activeLang,
      suggestedActions: ['SHOW_SAFE_PLACES', 'SHOW_GUARDIANS'],
    },
  ]);

  const [aiEngineMode, setAiEngineMode] = useState<'GEMINI' | 'FALLBACK'>('FALLBACK');
  const [inputText, setInputText] = useState('');
  const [lastHeardTranscript, setLastHeardTranscript] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // Check health status for Gemini configuration badge
  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.geminiConfigured) {
          setAiEngineMode('GEMINI');
        } else {
          setAiEngineMode('FALLBACK');
        }
      })
      .catch(() => setAiEngineMode('FALLBACK'));
  }, []);

  // Auto scroll chat
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Setup Web Speech Recognition
  useEffect(() => {
    const SpeechRecognitionClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognitionClass) {
      const recognition = new SpeechRecognitionClass();
      recognition.continuous = false;
      recognition.interimResults = true;

      // Select speech recognition language
      const speechLangMap: Record<Language, string> = {
        en: 'en-IN',
        te: 'te-IN',
        hi: 'hi-IN',
      };
      recognition.lang = speechLangMap[activeLang] || 'en-IN';

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceError(null);
      };

      recognition.onresult = (event: any) => {
        let currentTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        setLastHeardTranscript(currentTranscript);
        setInputText(currentTranscript);

        if (event.results[0].isFinal) {
          setIsListening(false);
          handleSendMessage(currentTranscript);
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setVoiceError('Microphone permission denied. Please allow microphone access in browser.');
        } else if (event.error === 'no-speech') {
          setVoiceError('No speech detected. Please try speaking again.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    } else {
      recognitionRef.current = null;
    }
  }, [activeLang]);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      setVoiceError('Voice input is not supported on this browser. You can type your message instead.');
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsListening(false);
    } else {
      try {
        setVoiceError(null);
        setLastHeardTranscript('');
        recognitionRef.current.start();
      } catch (err) {
        setIsListening(false);
      }
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputText).trim();
    if (!query || isLoading) return;

    // Detect language from user input
    const detectedLanguage = detectMessageLanguage(query, activeLang);
    const qType = classifyQueryType(query, contextState);

    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      detectedLang: detectedLanguage,
      queryType: qType,
    };

    const currentHistory = [...messages, userMsg].map((m) => ({ sender: m.sender, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setLastHeardTranscript('');
    setIsLoading(true);

    // Update conversation context state
    setContextState((prev) => ({
      ...prev,
      language: detectedLanguage,
      lastUserMessage: query,
      turnCount: prev.turnCount + 1,
    }));

    try {
      if (isOffline) {
        // Fast local AI safety generator when offline
        const localResponse = generateLocalAIResponse(query, detectedLanguage, location, true, contextState);

        const aiMsg: Message = {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: localResponse.response,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          detectedLang: localResponse.language,
          queryType: localResponse.queryType,
          suggestedActions: localResponse.suggestedActions,
          suggestSafetyMode: localResponse.urgency === 'HIGH',
        };

        setMessages((prev) => [...prev, aiMsg]);
        setAiEngineMode('FALLBACK');
        audioAlert.speak(localResponse.response, localResponse.language);
        setIsLoading(false);
        return;
      }

      // Online: Fetch from backend AI service
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000); // 12s timeout for AI completion

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: query,
          language: detectedLanguage,
          location,
          contextState,
          history: currentHistory,
        }),
      });

      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        const responseText = data.reply || generateLocalAIResponse(query, detectedLanguage, location, false, contextState).response;
        const actions: SuggestedAction[] = data.suggestedActions || ['SHOW_SAFE_PLACES', 'SHOW_GUARDIANS'];

        const aiMsg: Message = {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: responseText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          detectedLang: data.language || detectedLanguage,
          queryType: data.queryType || qType,
          suggestedActions: actions,
          suggestSafetyMode: data.suggestSafetyMode || data.urgency === 'HIGH',
        };

        if (data.mode) {
          setAiEngineMode(data.mode);
        }

        if (data.contextState) {
          setContextState(data.contextState);
        } else {
          setContextState((prev) => ({
            ...prev,
            lastIntent: data.queryType || qType,
          }));
        }

        setMessages((prev) => [...prev, aiMsg]);
        audioAlert.speak(responseText, data.language || detectedLanguage);
      } else {
        throw new Error('AI backend returned status ' + res.status);
      }
    } catch (err) {
      console.warn('AI chat backend fallback engaged:', err);
      const fallback = generateLocalAIResponse(query, detectedLanguage, location, isOffline, contextState);

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: fallback.response,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        detectedLang: fallback.language,
        queryType: fallback.queryType,
        suggestedActions: fallback.suggestedActions,
        suggestSafetyMode: fallback.urgency === 'HIGH',
      };

      setAiEngineMode('FALLBACK');
      setMessages((prev) => [...prev, aiMsg]);
      audioAlert.speak(fallback.response, fallback.language);
    } finally {
      setIsLoading(false);
    }
  };

  const renderActionButton = (action: SuggestedAction, msgLang: Language) => {
    switch (action) {
      case 'TRIGGER_SOS':
        return (
          <button
            key="act-sos"
            onClick={onTriggerEmergency}
            className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-extrabold text-xs shadow-md shadow-rose-600/40 flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>
              {msgLang === 'te'
                ? '🚨 నాకు సురక్షితంగా లేదు (SOS)'
                : msgLang === 'hi'
                ? '🚨 मुझे असुरक्षित लग रहा है (SOS)'
                : '🚨 I FEEL UNSAFE (SOS)'}
            </span>
          </button>
        );

      case 'SHOW_NEAREST_POLICE':
        return (
          <button
            key="act-police"
            onClick={() => {
              if (onNavigateTab) onNavigateTab('map');
            }}
            className="py-1.5 px-3 rounded-xl bg-blue-600/30 hover:bg-blue-600/50 border border-blue-500/50 text-blue-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-blue-400" />
            <span>
              {msgLang === 'te'
                ? '<ctrl42> దగ్గరలో పోలీస్ (112)'
                : msgLang === 'hi'
                ? '<ctrl42> निकटतम पुलिस (112)'
                : '🚔 NEAREST POLICE (112)'}
            </span>
          </button>
        );

      case 'SHOW_NEAREST_HOSPITAL':
        return (
          <button
            key="act-hospital"
            onClick={() => {
              if (onNavigateTab) onNavigateTab('map');
            }}
            className="py-1.5 px-3 rounded-xl bg-amber-600/30 hover:bg-amber-600/50 border border-amber-500/50 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <PhoneCall className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {msgLang === 'te'
                ? '🏥 దగ్గరలో ఆసుపత్రి'
                : msgLang === 'hi'
                ? '🏥 निकटतम अस्पताल'
                : '🏥 NEAREST HOSPITAL'}
            </span>
          </button>
        );

      case 'SHOW_SAFE_PLACES':
        return (
          <button
            key="act-safe-places"
            onClick={() => {
              if (onNavigateTab) onNavigateTab('map');
            }}
            className="py-1.5 px-3 rounded-xl bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/50 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {msgLang === 'te'
                ? '🛡️ సురక్షిత ప్రాంతాలు'
                : msgLang === 'hi'
                ? '🛡️ सुरक्षित स्थान'
                : '🛡️ SAFE HAVENS'}
            </span>
          </button>
        );

      case 'SHOW_GUARDIANS':
        return (
          <button
            key="act-guardians"
            onClick={() => {
              if (onNavigateTab) onNavigateTab('guardians');
            }}
            className="py-1.5 px-3 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {msgLang === 'te'
                ? '👥 రక్షకులు (Guardians)'
                : msgLang === 'hi'
                ? '👥 रक्षक (Guardians)'
                : '👥 GUARDIANS'}
            </span>
          </button>
        );

      case 'SHOW_ON_MAP':
        return (
          <button
            key="act-map"
            onClick={() => {
              if (onNavigateTab) onNavigateTab('map');
            }}
            className="py-1.5 px-3 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/50 text-purple-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-purple-400" />
            <span>
              {msgLang === 'te'
                ? '📍 మ్యాప్‌లో చూడండి'
                : msgLang === 'hi'
                ? '📍 मैप पर देखें'
                : '📍 SHOW ON MAP'}
            </span>
          </button>
        );

      default:
        return null;
    }
  };

  const samplePhrases = [
    { label: 'Someone is following me', lang: 'en' },
    { label: 'Naku chala bayanga undi', lang: 'te' },
    { label: 'Mujhe darr lag raha hai', lang: 'hi' },
    { label: 'Nearest police station ekkada undi?', lang: 'te' },
    { label: 'Mujhe help chahiye', lang: 'hi' },
  ];

  return (
    <div className="flex flex-col h-[calc(100vh-125px)] max-w-4xl mx-auto px-4 py-3">
      {/* Header Bar */}
      <div className="glass-panel-cyan rounded-2xl p-3.5 mb-3 flex items-center justify-between border border-cyan-500/30 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-cyan-300 shadow-md">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-sm text-white">SafeAI Multilingual Assistant</h2>
              <span className="px-2 py-0.5 rounded-full bg-cyan-950 border border-cyan-500/50 text-[10px] font-mono text-cyan-300 font-bold uppercase flex items-center gap-1">
                <Globe className="w-3 h-3 text-cyan-400" />
                <span>{activeLang === 'te' ? 'Telugu (తెలుగు)' : activeLang === 'hi' ? 'Hindi (हिंदी)' : 'English'}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
              <span className={`flex items-center gap-1 font-bold ${aiEngineMode === 'GEMINI' ? 'text-emerald-400' : 'text-amber-400'}`}>
                {aiEngineMode === 'GEMINI' ? '🟢 GEMINI 2.5 FLASH ONLINE' : '🟡 FALLBACK MODE'}
              </span>
              <span className="text-slate-600">•</span>
              <span className="text-cyan-300 flex items-center gap-1">
                <Radio className="w-3 h-3 animate-pulse text-emerald-400" />
                {location ? 'Real GPS Linked' : 'GPS Offline'}
              </span>
            </p>
          </div>
        </div>

        {/* Quick Emergency SOS CTA */}
        <button
          id="btn-chat-trigger-emergency"
          onClick={onTriggerEmergency}
          className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black shadow-md shadow-rose-600/30 active:scale-95 transition-transform cursor-pointer"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span className="hidden xs:inline">ACTIVATE SOS</span>
        </button>
      </div>

      {/* Voice Warning Banner */}
      {voiceError && (
        <div className="mb-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between gap-2">
          <span>{voiceError}</span>
          <button
            onClick={() => setVoiceError(null)}
            className="text-amber-400 hover:text-white font-bold text-xs"
          >
            ✕
          </button>
        </div>
      )}

      {/* Quick Prompt Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none mb-2">
        {samplePhrases.map((item, i) => (
          <button
            key={i}
            onClick={() => {
              setInputText(item.label);
              handleSendMessage(item.label);
            }}
            className="px-3 py-1.5 rounded-full bg-slate-900/90 hover:bg-cyan-950/60 border border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-cyan-200 text-xs whitespace-nowrap transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-cyan-400" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Messages Thread */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-1 py-2">
        {messages.map((msg) => {
          const msgLang = msg.detectedLang || activeLang;

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed shadow-lg ${
                  msg.sender === 'user'
                    ? 'bg-cyan-600 text-slate-950 font-medium rounded-br-none'
                    : 'glass-panel text-slate-100 border border-slate-800 rounded-bl-none'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5 opacity-75 text-[10px]">
                  <span className="font-bold uppercase tracking-wider flex items-center gap-1">
                    {msg.sender === 'user' ? (
                      'You'
                    ) : (
                      <>
                        <Shield className="w-3 h-3 text-cyan-400" />
                        <span>SafeAI Assistant</span>
                      </>
                    )}
                  </span>
                  <span>{msg.timestamp}</span>
                </div>

                <p className="whitespace-pre-wrap">{msg.text}</p>

                {/* Suggested Action Buttons inside AI response card */}
                {msg.sender === 'ai' && msg.suggestedActions && msg.suggestedActions.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800 flex flex-wrap gap-2">
                    {msg.suggestedActions.map((act) => renderActionButton(act, msgLang))}
                  </div>
                )}
              </div>

              {msg.sender === 'ai' && (
                <button
                  onClick={() => audioAlert.speak(msg.text, msgLang)}
                  className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-cyan-400 mt-1 pl-1 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Listen ({msgLang.toUpperCase()})</span>
                </button>
              )}
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-center gap-2 p-3 rounded-2xl glass-panel border border-cyan-500/20 max-w-[220px] shadow-md">
            <Sparkles className="w-4 h-4 text-cyan-400 animate-spin" />
            <span className="text-xs text-cyan-300 font-medium">SafeAI is thinking...</span>
          </div>
        )}
        <div ref={chatBottomRef} />
      </div>

      {/* Voice Transcript Display Banner */}
      {isListening && (
        <div className="mb-2 p-2.5 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-200 text-xs flex items-center gap-2 animate-pulse">
          <Mic className="w-4 h-4 text-cyan-400 shrink-0" />
          <div>
            <strong className="block text-[10px] uppercase text-cyan-400">🎤 Listening...</strong>
            <span>{lastHeardTranscript ? `📝 What SafeAI heard: "${lastHeardTranscript}"` : 'Speak your safety concern clearly...'}</span>
          </div>
        </div>
      )}

      {/* Input Form with Speech Mic & Send */}
      <div className="pt-2 border-t border-slate-800/80">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          {/* Voice microphone toggle */}
          <button
            type="button"
            id="btn-voice-mic"
            onClick={toggleListening}
            className={`p-3 rounded-2xl border transition-all active:scale-95 cursor-pointer ${
              isListening
                ? 'bg-rose-600 border-rose-400 text-white shadow-lg shadow-rose-600/50 animate-pulse'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-cyan-400'
            }`}
            title={isListening ? 'Stop Listening' : 'Speak to SafeAI'}
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Text input */}
          <input
            type="text"
            id="input-chat-query"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isListening
                ? 'Listening to your voice...'
                : activeLang === 'te'
                ? 'టైప్ చేయండి: "నాకు చాలా భయంగా ఉంది"...'
                : activeLang === 'hi'
                ? 'लिखें या बोलें: "मुझे डर लग रहा है"...'
                : 'Type or speak: "Someone is following me"...'
            }
            className="flex-1 bg-slate-900 border border-slate-800 hover:border-slate-700 focus:border-cyan-500 rounded-2xl px-4 py-3 text-xs sm:text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />

          {/* Send button */}
          <button
            type="submit"
            id="btn-chat-send"
            disabled={!inputText.trim() || isLoading}
            className="p-3 rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 disabled:hover:bg-cyan-500 text-slate-950 font-bold transition-transform active:scale-95 shadow-md shadow-cyan-500/20 cursor-pointer"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
};
