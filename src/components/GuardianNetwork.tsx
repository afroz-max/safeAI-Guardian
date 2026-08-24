import React, { useState } from 'react';
import {
  Shield,
  Star,
  CheckCircle2,
  Clock,
  MapPin,
  PhoneCall,
  UserPlus,
  AlertTriangle,
  Award,
  ChevronRight,
  ShieldCheck,
  Radio,
  FileCheck,
  Ban,
  MessageSquare,
} from 'lucide-react';
import { Guardian, Language } from '../types';
import { translations } from '../i18n/translations';
import { AppStorage, normalizeGuardian } from '../utils/storage';

interface GuardianNetworkProps {
  guardians: Guardian[];
  onUpdateGuardians: (guardians: Guardian[]) => void;
  language: Language;
}

export const GuardianNetwork: React.FC<GuardianNetworkProps> = ({
  guardians,
  onUpdateGuardians,
  language,
}) => {
  const t = translations[language];
  const [showVerificationWizard, setShowVerificationWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [userPhoneNumber, setUserPhoneNumber] = useState('+91 98765 00000');
  const [selectedGuardianForReview, setSelectedGuardianForReview] = useState<Guardian | null>(null);
  const [testCascadeActive, setTestCascadeActive] = useState(false);
  const [testCascadeLog, setTestCascadeLog] = useState<string[]>([]);
  const [reportModalGuardian, setReportModalGuardian] = useState<Guardian | null>(null);
  const [reportReason, setReportReason] = useState('');

  const safeGuardians = (Array.isArray(guardians) ? guardians : []).map(normalizeGuardian);

  // Guardian Cascade Simulator
  const runGuardianResponseSimulation = () => {
    setTestCascadeActive(true);
    setTestCascadeLog(['[10:31:00] Alerting Guardian A (Ravi Kumar, 350m)...']);

    setTimeout(() => {
      setTestCascadeLog((prev) => [
        ...prev,
        '[10:31:04] ⚠️ Guardian A (Ravi Kumar) DECLINED (Status: Busy in transit).',
        '[10:31:05] 🔄 SafeAI Agentic Engine escalating to next verified responder...',
        '[10:31:06] Alerting Guardian B (Priya Sharma, 250m)...',
      ]);
    }, 2000);

    setTimeout(() => {
      setTestCascadeLog((prev) => [
        ...prev,
        '✅ [10:31:09] Guardian B (Priya Sharma) ACCEPTED emergency request!',
        '📍 Live GPS rendezvous route shared with user and responder.',
      ]);
      setTestCascadeActive(false);
    }, 4500);
  };

  // Block or Report Guardian
  const handleBlockGuardian = (guardianId: string) => {
    const updated = safeGuardians.map((g) => (g.id === guardianId ? { ...g, blocked: true } : g));
    onUpdateGuardians(updated);
    AppStorage.saveGuardians(updated);
    setReportModalGuardian(null);
  };

  // Complete Onboarding Wizard
  const handleCompleteVerification = () => {
    const newGuardian: Guardian = {
      id: `g-user-${Date.now()}`,
      name: 'You (Verified Guardian)',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      phone: userPhoneNumber,
      distanceMeters: 0,
      rating: 5.0,
      totalReviews: 1,
      responseTimeMinutes: 1.5,
      completedAssists: 0,
      status: 'available',
      badge: 'Certified Responder',
      bio: 'Newly certified SafeAI Community Responder with verified Web3 credential.',
      lat: 17.3850,
      lng: 78.4867,
      isCurrentUser: true,
      web3CredentialHash: `0x${Array.from({ length: 42 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`,
      verifiedAt: 'Just now',
      reviews: [],
    };

    const updated = [newGuardian, ...safeGuardians];
    onUpdateGuardians(updated);
    AppStorage.saveGuardians(updated);
    setShowVerificationWizard(false);
    setWizardStep(1);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">
      {/* Header & Verification CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-extrabold text-lg text-white">Verified Civilian Guardian Network</h1>
            <span className="px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-[10px] font-mono text-emerald-300 font-bold">
              {safeGuardians.filter((g) => !g.blocked).length} Active Nearby
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Background-verified civilian responders, campus wardens, and off-duty first responders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Become a Guardian Wizard Button */}
          <button
            id="btn-become-guardian"
            onClick={() => setShowVerificationWizard(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95"
          >
            <UserPlus className="w-4 h-4" />
            <span>Become a Guardian</span>
          </button>

          {/* Test Cascade Simulator */}
          <button
            id="btn-test-cascade"
            onClick={runGuardianResponseSimulation}
            disabled={testCascadeActive}
            className="flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold"
          >
            <Radio className="w-3.5 h-3.5 text-cyan-400" />
            <span>Test Cascade</span>
          </button>
        </div>
      </div>

      {/* Cascade Simulator Terminal Log if running */}
      {testCascadeLog.length > 0 && (
        <div className="glass-panel rounded-2xl p-3.5 border border-cyan-500/30 space-y-2 text-xs font-mono">
          <div className="flex items-center justify-between text-cyan-400 font-bold">
            <span>Agentic Dispatch Cascade Simulation</span>
            {testCascadeActive && <span className="animate-pulse">RUNNING...</span>}
          </div>
          <div className="space-y-1 text-slate-300">
            {testCascadeLog.map((log, i) => (
              <div key={i} className="leading-relaxed">
                {log}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Guardian List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {safeGuardians
          .filter((g) => !g.blocked)
          .map((guardian) => (
            <div
              key={guardian.id}
              className={`glass-panel rounded-2xl p-4 border transition-all ${
                guardian.isCurrentUser
                  ? 'border-cyan-400 bg-cyan-950/20'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="relative">
                    <img
                      src={guardian.avatar}
                      alt={guardian.name}
                      className="w-13 h-13 rounded-2xl object-cover border-2 border-emerald-400/80 shadow-md"
                    />
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-slate-950 flex items-center justify-center text-[9px] text-slate-950 font-bold">
                      ✓
                    </span>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-extrabold text-sm text-white">{guardian.name}</h3>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    </div>
                    <span className="text-[11px] font-medium text-emerald-300">{guardian.badge}</span>
                    <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                      {guardian.distanceMeters}m away • Avg response: {guardian.responseTimeMinutes}m
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="flex items-center gap-1 justify-end text-amber-300 font-bold text-xs">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{guardian.rating}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {guardian.completedAssists} assists
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-300 mt-3 leading-relaxed">{guardian.bio}</p>

              {/* Prototype Web3 Credential Pill */}
              {guardian.web3CredentialHash && (
                <div className="mt-3 p-2 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span className="text-slate-500">Prototype Web3 ID:</span>
                  <span className="text-cyan-400 truncate max-w-[180px]">
                    {guardian.web3CredentialHash}
                  </span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-slate-800/80">
                <button
                  onClick={() => setSelectedGuardianForReview(guardian)}
                  className="text-xs text-cyan-400 hover:text-cyan-300 font-medium flex items-center gap-1"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>
                    {Array.isArray(guardian.reviews) && guardian.reviews.length > 0
                      ? `Reviews (${guardian.reviews.length})`
                      : 'No reviews yet'}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setReportModalGuardian(guardian)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 transition-colors"
                    title="Report or Block Guardian"
                  >
                    <Ban className="w-4 h-4" />
                  </button>

                  <a
                    href={`tel:${guardian.phone}`}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Contact</span>
                  </a>
                </div>
              </div>
            </div>
          ))}
      </div>

      {/* 5-Step "Become a Guardian" Onboarding Modal */}
      {showVerificationWizard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-md w-full rounded-3xl p-6 space-y-4 border border-emerald-500/40 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-emerald-400" />
                <h2 className="font-extrabold text-sm text-white">Become a Verified Guardian</h2>
              </div>
              <span className="text-xs font-mono text-emerald-400 font-bold">
                Step {wizardStep} of 5
              </span>
            </div>

            {wizardStep === 1 && (
              <div className="space-y-3 text-xs">
                <h3 className="font-bold text-white text-sm">Step 1: Phone Verification</h3>
                <p className="text-slate-300">
                  Enter your mobile number to receive an encrypted 6-digit verification code.
                </p>
                <input
                  type="tel"
                  value={userPhoneNumber}
                  onChange={(e) => setUserPhoneNumber(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100 font-mono text-xs focus:border-cyan-500"
                />
              </div>
            )}

            {wizardStep === 2 && (
              <div className="space-y-3 text-xs">
                <h3 className="font-bold text-white text-sm">Step 2: Civilian ID Verification Demo</h3>
                <p className="text-slate-300">
                  Simulating zero-knowledge identity check (Aadhaar / National ID prototype verification).
                </p>
                <div className="p-3 rounded-xl bg-slate-900 border border-emerald-500/30 text-emerald-300 font-mono text-[11px] space-y-1">
                  <div>✓ Identity Proof Uploaded: Encrypted Blob</div>
                  <div>✓ Face Match Verification: 99.4% Match</div>
                  <div>✓ Criminal Record Check: Clean Record</div>
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="space-y-3 text-xs">
                <h3 className="font-bold text-white text-sm">Step 3: Safety & First Aid Guidelines</h3>
                <div className="space-y-2 text-slate-300">
                  <p>1. Never put yourself in direct physical jeopardy.</p>
                  <p>2. Maintain respectful distance and verbal escort.</p>
                  <p>3. Guide user to nearest 24/7 verified safe post.</p>
                </div>
              </div>
            )}

            {wizardStep === 4 && (
              <div className="space-y-3 text-xs">
                <h3 className="font-bold text-white text-sm">Step 4: Community Trust Agreement</h3>
                <p className="text-slate-300 leading-relaxed">
                  I pledge to respond with empathy, maintain confidentiality of user locations, and adhere to community guidelines.
                </p>
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 cursor-pointer">
                  <input type="checkbox" defaultChecked className="accent-emerald-500" />
                  <span>I agree to the SafeAI Guardian Code of Conduct</span>
                </label>
              </div>
            )}

            {wizardStep === 5 && (
              <div className="space-y-3 text-xs text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="font-bold text-white text-sm">Step 5: Verification Complete!</h3>
                <p className="text-slate-300">
                  Your Prototype Web3 Credential NFT has been minted and stored on testnet.
                </p>
                <div className="p-3 rounded-xl bg-slate-900 border border-emerald-500/30 text-emerald-300 font-mono text-[10px] break-all">
                  Credential Hash: 0x7b19a3ef982c4418a0029b9f91a0c102a9b3f4e1d2
                </div>
              </div>
            )}

            {/* Navigation buttons */}
            <div className="flex justify-between gap-3 pt-3">
              <button
                onClick={() => {
                  if (wizardStep > 1) setWizardStep(wizardStep - 1);
                  else setShowVerificationWizard(false);
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                {wizardStep === 1 ? 'Cancel' : 'Back'}
              </button>

              {wizardStep < 5 ? (
                <button
                  onClick={() => setWizardStep(wizardStep + 1)}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
                >
                  Continue
                </button>
              ) : (
                <button
                  onClick={handleCompleteVerification}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shadow-lg"
                >
                  Activate Guardian Status
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reviews Modal */}
      {selectedGuardianForReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-md w-full rounded-3xl p-6 space-y-4 border border-slate-700 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="font-bold text-white text-sm">
                Verified Reviews for {selectedGuardianForReview.name}
              </h3>
              <button
                onClick={() => setSelectedGuardianForReview(null)}
                className="text-slate-400 hover:text-white text-xs"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {!Array.isArray(selectedGuardianForReview.reviews) || selectedGuardianForReview.reviews.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No reviews yet for this responder.</p>
              ) : (
                selectedGuardianForReview.reviews.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-200">{r.userName}</span>
                      <span className="text-amber-400 font-bold">⭐ {r.rating}</span>
                    </div>
                    <p className="text-slate-300">{r.comment}</p>
                    <span className="text-[10px] text-slate-500">{r.date} • Verified Incident</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report/Block Modal */}
      {reportModalGuardian && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-md w-full rounded-3xl p-6 space-y-4 border border-rose-500/40 shadow-2xl text-left">
            <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>Report or Block {reportModalGuardian.name}</span>
            </div>

            <p className="text-xs text-slate-300">
              Blocking a guardian removes them from receiving your emergency alerts and hides them from your network.
            </p>

            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason for report (unresponsive, inappropriate conduct, etc.)..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200"
            />

            <div className="flex justify-between gap-3 pt-2">
              <button
                onClick={() => setReportModalGuardian(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleBlockGuardian(reportModalGuardian.id)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md"
              >
                Block & Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
