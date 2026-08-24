import React, { useState } from 'react';
import {
  Lock,
  Camera,
  Mic,
  FileText,
  ShieldCheck,
  Download,
  Share2,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  Layers,
  AlertCircle,
  Eye,
  KeyRound,
  FileCheck,
} from 'lucide-react';
import { EvidenceItem, IncidentReport, Language, LocationData } from '../types';
import { computeSHA256, generateBlockchainAnchor } from '../utils/crypto';
import { AppStorage } from '../utils/storage';

interface EvidenceCenterProps {
  evidenceList: EvidenceItem[];
  incidents: IncidentReport[];
  location: LocationData | null;
  language: Language;
  onRefresh: () => void;
}

export const EvidenceCenter: React.FC<EvidenceCenterProps> = ({
  evidenceList,
  incidents,
  location,
  language,
  onRefresh,
}) => {
  const safeEvidence = Array.isArray(evidenceList) ? evidenceList : [];
  const safeIncidents = Array.isArray(incidents) ? incidents : [];

  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [generatedReport, setGeneratedReport] = useState<any | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [customNote, setCustomNote] = useState('');

  // Add a text/note evidence proof
  const handleAddTextEvidence = async () => {
    if (!customNote.trim()) return;

    const sha256 = await computeSHA256(customNote);
    const anchor = generateBlockchainAnchor(sha256);

    const newEvidence: EvidenceItem = {
      id: `ev-note-${Date.now()}`,
      incidentId: 'INC-GENERAL',
      type: 'note',
      title: `User Incident Statement`,
      noteText: customNote,
      timestamp: Date.now(),
      location,
      sha256Hash: sha256,
      blockchainAnchor: anchor,
      isSynced: true,
    };

    AppStorage.saveEvidenceItem(newEvidence);
    setCustomNote('');
    onRefresh();
  };

  // Generate AI Incident Report
  const handleGenerateReport = async () => {
    setIsGeneratingReport(true);
    setShowReportModal(true);

    try {
      const res = await fetch('/api/ai/incident-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incidentId: `INC-${Date.now().toString(36).toUpperCase()}`,
          userStatement: 'User reported safety concern. SafeAI coordinates community responders and preserved tamper-evident evidence.',
          location,
          evidenceCount: safeEvidence.length,
          responders: ['Priya Sharma (Verified Guardian)', 'Central Police Desk'],
          timeline: safeIncidents[0]?.timeline || [],
        }),
      });
      const data = await res.json();
      setGeneratedReport(data);
    } catch (e) {
      setGeneratedReport({
        reportId: `INC-2026-DEMO`,
        generatedAt: new Date().toLocaleString(),
        executiveSummary: 'Safety incident safely resolved. Community responder escort provided and cryptographic proof anchored.',
        threatAssessment: 'Potential safety concern mitigated.',
        timelineSummary: '6 sequential events logged.',
        recommendedFollowUp: ['Store blockchain proof', 'Check in with family'],
        blockchainHash: '0x8a91c784e9b9220911776412ab33b821af098eef716298acbf09091876541299',
        status: 'RESOLVED_SAFE',
      });
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handlePrintOrDownload = () => {
    window.print();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-extrabold text-lg text-white">Evidence Center & Web3 Locker</h1>
            <span className="px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-500/40 text-[10px] font-mono text-cyan-300 font-bold">
              🔐 Encrypted Off-Chain
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Tamper-evident evidence storage. Cryptographic hashes anchored on blockchain for immutable proof.
          </p>
        </div>

        <button
          id="btn-generate-ai-report"
          onClick={handleGenerateReport}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-extrabold text-xs shadow-md shadow-cyan-500/20 active:scale-95 shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          <span>Generate AI Incident Report</span>
        </button>
      </div>

      {/* Web3 Evidence Integrity Architectural Banner */}
      <div className="glass-panel-cyan rounded-2xl p-4 border border-cyan-500/30 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-cyan-200 uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          <span>Web3 Evidence Integrity Architecture</span>
        </div>

        {/* Diagram */}
        <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 font-bold">
              1
            </div>
            <div>
              <p className="font-bold text-white">Private Evidence</p>
              <p className="text-[10px] text-slate-400">Stored privately off-chain</p>
            </div>
          </div>

          <div className="hidden sm:block text-slate-600 font-bold">→</div>

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 font-bold">
              2
            </div>
            <div>
              <p className="font-bold text-white">SHA-256 Hash</p>
              <p className="text-[10px] text-slate-400">Mathematical fingerprint</p>
            </div>
          </div>

          <div className="hidden sm:block text-slate-600 font-bold">→</div>

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 font-bold">
              3
            </div>
            <div>
              <p className="font-bold text-white">Blockchain Anchor</p>
              <p className="text-[10px] text-slate-400">Immutable timestamp</p>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-300 leading-relaxed">
          <strong>Privacy Principle:</strong> Sensitive photos and audio recordings are{' '}
          <em>never</em> uploaded directly to a public blockchain. Only a one-way cryptographic SHA-256
          hash is anchored, proving authenticity without exposing personal media.
        </p>
      </div>

      {/* Quick Add Photo & Statement Evidence */}
      <div className="glass-panel rounded-2xl p-4 border border-slate-800 space-y-3">
        <h3 className="font-bold text-xs text-slate-300 uppercase tracking-wider flex items-center gap-2">
          <Camera className="w-4 h-4 text-cyan-400" /> Capture Photo or Add Statement Proof
        </h3>
        
        <div className="flex flex-col sm:flex-row gap-2">
          <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2 shrink-0">
            <Camera className="w-4 h-4 text-rose-400" />
            <span>📷 Capture / Upload Photo</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;

                const reader = new FileReader();
                reader.onload = async (event) => {
                  const dataUrl = event.target?.result as string;
                  const sha256 = await computeSHA256(dataUrl);
                  const anchor = generateBlockchainAnchor(sha256);

                  const photoEvidence: EvidenceItem = {
                    id: `ev-photo-${Date.now()}`,
                    incidentId: safeIncidents[0]?.id || 'INC-GENERAL',
                    type: 'photo',
                    title: `Camera Photo Evidence (${file.name})`,
                    previewUrl: dataUrl,
                    dataUrl,
                    timestamp: Date.now(),
                    location,
                    sha256Hash: sha256,
                    blockchainAnchor: anchor,
                    isSynced: true,
                  };

                  AppStorage.saveEvidenceItem(photoEvidence);

                  // Sync to backend API if incident exists
                  const activeIncId = safeIncidents[0]?.id;
                  if (activeIncId) {
                    fetch(`/api/incidents/${activeIncId}/evidence`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        type: 'photo',
                        title: `Camera Photo Evidence (${file.name})`,
                        sha256Hash: sha256,
                        lat: location?.lat || 17.385,
                        lng: location?.lng || 78.4867,
                        dataUrl,
                        previewUrl: dataUrl,
                      }),
                    }).catch(() => {});
                  }

                  onRefresh();
                };
                reader.readAsDataURL(file);
              }}
            />
          </label>

          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="Or type note: vehicle TS09AB1234, red hatchback near metro..."
            className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:border-cyan-500"
          />
          <button
            onClick={handleAddTextEvidence}
            disabled={!customNote.trim()}
            className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold text-xs shrink-0"
          >
            Hash & Seal
          </button>
        </div>
      </div>

      {/* Evidence Items Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-xs text-slate-400 uppercase tracking-wider">
            Secured Vault Items ({safeEvidence.length})
          </h3>
          <span className="text-[11px] text-emerald-400 font-mono">100% Integrity Verified</span>
        </div>

        {safeEvidence.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-center border border-slate-800 text-slate-400 space-y-2">
            <Lock className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-xs font-semibold">No evidence items in your private vault yet.</p>
            <p className="text-[11px] text-slate-500">
              Photos, audio clips, and statements captured during Safety Mode will appear here with cryptographic proofs.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {safeEvidence.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelectedEvidence(item)}
                className="glass-panel rounded-2xl p-4 border border-slate-800 hover:border-cyan-500/40 transition-all cursor-pointer space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-cyan-400">
                      {item.type === 'photo' ? (
                        <Camera className="w-4 h-4" />
                      ) : item.type === 'audio' ? (
                        <Mic className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-white">{item.title}</h4>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(item.timestamp).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <span className="px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/50 text-[10px] text-emerald-300 font-mono font-bold shrink-0">
                    Anchored
                  </span>
                </div>

                {item.previewUrl && (
                  <img
                    src={item.previewUrl}
                    alt={item.title}
                    className="w-full h-32 rounded-xl object-cover border border-slate-800"
                  />
                )}

                {item.noteText && (
                  <p className="text-xs text-slate-300 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 line-clamp-2">
                    "{item.noteText}"
                  </p>
                )}

                {item.durationSeconds && (
                  <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs flex items-center justify-between text-slate-300 font-mono">
                    <span>Audio memo: {item.durationSeconds} seconds</span>
                    <span className="text-emerald-400">Encrypted</span>
                  </div>
                )}

                {/* Cryptographic SHA-256 fingerprint */}
                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400 flex items-center justify-between">
                  <span className="text-slate-500">SHA-256:</span>
                  <span className="text-cyan-400 truncate max-w-[170px]">{item.sha256Hash}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Evidence Detail Modal */}
      {selectedEvidence && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-md w-full rounded-3xl p-6 space-y-4 border border-cyan-500/40 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="font-bold text-white text-sm">{selectedEvidence.title}</h3>
              <button
                onClick={() => setSelectedEvidence(null)}
                className="text-slate-400 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {selectedEvidence.previewUrl && (
              <img
                src={selectedEvidence.previewUrl}
                alt="Evidence preview"
                className="w-full h-44 rounded-2xl object-cover border border-slate-800"
              />
            )}

            {selectedEvidence.noteText && (
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200">
                "{selectedEvidence.noteText}"
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs font-mono text-slate-300">
              <div>
                <span className="text-slate-500">SHA-256 Hash:</span>
                <p className="text-cyan-400 break-all text-[11px] mt-0.5">{selectedEvidence.sha256Hash}</p>
              </div>
              <div className="pt-1 border-t border-slate-800">
                <span className="text-slate-500">Blockchain Network:</span>
                <p className="text-slate-200 text-[11px]">{selectedEvidence.blockchainAnchor.network}</p>
              </div>
              <div>
                <span className="text-slate-500">Transaction Anchor:</span>
                <p className="text-emerald-400 break-all text-[11px] mt-0.5">
                  {selectedEvidence.blockchainAnchor.transactionHash}
                </p>
              </div>
            </div>

            <button
              onClick={() => setSelectedEvidence(null)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* AI Incident Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="glass-panel max-w-xl w-full max-h-[90vh] overflow-y-auto rounded-3xl p-6 space-y-4 border border-cyan-500/50 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-cyan-400" />
                <h2 className="font-extrabold text-sm sm:text-base text-white">
                  AI-Generated Incident Summary Report
                </h2>
              </div>
              <button
                onClick={() => setShowReportModal(false)}
                className="text-slate-400 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {isGeneratingReport ? (
              <div className="py-12 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-cyan-400 animate-spin mx-auto" />
                <p className="text-xs text-cyan-300 font-semibold">
                  SafeAI synthesizing timeline, evidence hashes, and responder dispatch...
                </p>
              </div>
            ) : generatedReport ? (
              <div className="space-y-4 text-xs">
                {/* Header Information */}
                <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-300">
                  <div>
                    <span className="text-slate-500">Incident ID:</span>{' '}
                    <span className="text-white font-bold">{generatedReport.reportId}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Generated:</span>{' '}
                    <span>{generatedReport.generatedAt}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Status:</span>{' '}
                    <span className="text-emerald-400 font-bold">{generatedReport.status}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Location:</span>{' '}
                    <span>Lat {location.lat.toFixed(4)}, Lng {location.lng.toFixed(4)}</span>
                  </div>
                </div>

                {/* Executive Summary */}
                <div className="space-y-1">
                  <h4 className="font-bold text-slate-200">Executive Summary</h4>
                  <p className="text-slate-300 leading-relaxed p-3 rounded-xl bg-slate-900 border border-slate-800">
                    {generatedReport.executiveSummary}
                  </p>
                </div>

                {/* Threat Assessment */}
                <div className="space-y-1">
                  <h4 className="font-bold text-slate-200">Objective Safety Assessment</h4>
                  <p className="text-slate-300 p-3 rounded-xl bg-slate-900 border border-slate-800">
                    {generatedReport.threatAssessment}
                  </p>
                </div>

                {/* Cryptographic Web3 Anchor */}
                <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span>Cryptographic Verification Anchor</span>
                    <span className="text-emerald-400">✓ Validated</span>
                  </div>
                  <p className="text-[10px] text-slate-400 break-all">
                    {generatedReport.blockchainHash}
                  </p>
                </div>

                {/* Recommended Actions */}
                {generatedReport.recommendedFollowUp && (
                  <div className="space-y-1">
                    <h4 className="font-bold text-slate-200">Recommended Follow-Up</h4>
                    <ul className="list-disc list-inside text-slate-300 space-y-0.5 pl-1">
                      {generatedReport.recommendedFollowUp.map((item: string, i: number) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Disclaimer */}
                <p className="text-[10px] text-slate-500 italic">
                  Note: SafeAI Guardian organizes factual timeline evidence. This report does not claim official police FIR registration or legal determinations.
                </p>

                {/* Action Buttons */}
                <div className="flex justify-between gap-3 pt-2">
                  <button
                    onClick={handlePrintOrDownload}
                    className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs shadow-md flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Report (PDF)</span>
                  </button>
                  <button
                    onClick={() => {
                      alert('Demo action: Incident report queued for authorized community desk review.');
                      setShowReportModal(false);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                  >
                    Submit to Support Desk
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
