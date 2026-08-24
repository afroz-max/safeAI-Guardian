import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  AlertTriangle,
  MapPin,
  Shield,
  Camera,
  Lock,
  Compass,
  CheckCircle2,
  Play,
  RotateCcw,
  FileCheck,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface DemoTourModalProps {
  onClose: () => void;
  onTriggerEmergency: () => void;
}

export const DemoTourModal: React.FC<DemoTourModalProps> = ({ onClose, onTriggerEmergency }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const steps = [
    {
      title: '1. User Feels Unsafe & Triggers SOS',
      desc: 'One tap on "I FEEL UNSAFE" or voice prompt activates emergency mode instantly without interrogating the user with long questionnaires.',
      icon: AlertTriangle,
      statusColor: 'text-rose-400',
    },
    {
      title: '2. AI Understands Situation & Categorizes Urgency',
      desc: 'SafeAI evaluates threat type (stalking, lost in dark, harassment) and estimates urgency using safe, non-judgmental language.',
      icon: Sparkles,
      statusColor: 'text-cyan-400',
    },
    {
      title: '3. GPS Location Locked & Offline Fallback Armed',
      desc: 'Acquires high-precision coordinates with accuracy meter. If data connectivity is offline, activates local caching & Bluetooth mesh.',
      icon: MapPin,
      statusColor: 'text-indigo-400',
    },
    {
      title: '4. Guardian A Alerted & Declines',
      desc: 'SafeAI pings nearest civilian responder (Ravi Kumar, 350m). Guardian A is busy and declines.',
      icon: Shield,
      statusColor: 'text-amber-400',
    },
    {
      title: '5. Agentic AI Auto-Reroutes to Guardian B',
      desc: 'System does not stall: immediately escalates to Priya Sharma (250m, Hostel Marshall) who accepts! Live ETA and rendezvous shared.',
      icon: Shield,
      statusColor: 'text-emerald-400',
    },
    {
      title: '6. Evidence Captured & SHA-256 Hashed',
      desc: 'Photos, audio, or notes are hashed locally with Web Cryptography SHA-256 for mathematical tamper-resistance.',
      icon: Camera,
      statusColor: 'text-purple-400',
    },
    {
      title: '7. Web3 Proof Anchored Off-Chain',
      desc: 'Private photos stay off-chain; cryptographic hash is anchored to Polygon testnet (0x8a91...72f4).',
      icon: Lock,
      statusColor: 'text-cyan-400',
    },
    {
      title: '8. Smart Safe Route Recommended',
      desc: 'SafeAI highlights turn-by-turn guidance to nearest 24/7 verified police helpdesk or hospital.',
      icon: Compass,
      statusColor: 'text-blue-400',
    },
    {
      title: '9. User Confirms "I\'M SAFE"',
      desc: 'Live tracking ends, guardians are thanked and freed, and a comprehensive AI Incident Report is generated.',
      icon: CheckCircle2,
      statusColor: 'text-emerald-400',
    },
  ];

  // Auto-play steps
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isPlaying && currentStep < steps.length - 1) {
      timer = setTimeout(() => {
        setCurrentStep((s) => s + 1);
      }, 3500);
    } else if (isPlaying && currentStep === steps.length - 1) {
      confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
      setIsPlaying(false);
    }
    return () => clearTimeout(timer);
  }, [isPlaying, currentStep, steps.length]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="glass-panel max-w-lg w-full rounded-3xl p-6 space-y-4 border border-amber-500/40 shadow-2xl text-left">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h2 className="font-extrabold text-sm sm:text-base text-white">
              🎬 SafeAI Hackathon 2-Minute Guided Demo
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-xs font-bold">
            ✕
          </button>
        </div>

        {/* Current Step Card */}
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 min-h-[160px] flex flex-col justify-center">
          <div className="flex items-center gap-2.5">
            {React.createElement(steps[currentStep].icon, {
              className: `w-6 h-6 ${steps[currentStep].statusColor}`,
            })}
            <h3 className="font-extrabold text-sm text-white">{steps[currentStep].title}</h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">{steps[currentStep].desc}</p>
        </div>

        {/* Step Progress Dots */}
        <div className="flex justify-between items-center gap-1 px-1">
          {steps.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrentStep(i)}
              className={`h-2 flex-1 rounded-full transition-all ${
                i === currentStep
                  ? 'bg-amber-400 shadow-sm shadow-amber-400'
                  : i < currentStep
                  ? 'bg-emerald-400'
                  : 'bg-slate-800'
              }`}
            />
          ))}
        </div>

        {/* Controls */}
        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            onClick={() => {
              setCurrentStep(0);
              setIsPlaying(true);
            }}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isPlaying ? 'Pause Demo' : 'Auto Play'}</span>
            </button>

            <button
              onClick={() => {
                onClose();
                onTriggerEmergency();
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-md shadow-rose-600/30"
            >
              Test Live SOS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
