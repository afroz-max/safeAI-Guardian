import React, { useState } from 'react';
import { AlertTriangle, MapPin, Clock, Shield, X, ExternalLink, Activity, Camera, CheckCircle2, Phone } from 'lucide-react';
import { EmergencyBroadcastPayload, getSocket } from '../utils/socket';

interface EmergencyReceiverModalProps {
  payload: EmergencyBroadcastPayload;
  onViewLiveLocation: (payload: EmergencyBroadcastPayload) => void;
  onViewEvidence?: (payload: EmergencyBroadcastPayload) => void;
  onDismiss: () => void;
}

export const EmergencyReceiverModal: React.FC<EmergencyReceiverModalProps> = ({
  payload,
  onViewLiveLocation,
  onViewEvidence,
  onDismiss,
}) => {
  const [acknowledged, setAcknowledged] = useState<boolean>(false);

  const formattedDate = payload.formattedTime || new Date(payload.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const handleAcknowledge = () => {
    setAcknowledged(true);
    const socket = getSocket();
    socket.emit('guardian:acknowledge', {
      incidentId: payload.incidentId,
      guardianName: 'Authorized Guardian (Phone B)',
      timestamp: new Date().toISOString(),
    });

    fetch(`/api/incidents/${payload.incidentId}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '✅ Guardian Acknowledged',
        description: 'Phone B received emergency & confirmed active response.',
        category: 'guardian',
        iconName: 'UserCheck',
      }),
    }).catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-md bg-gradient-to-b from-slate-900 via-slate-900 to-rose-950/90 border-2 border-rose-500/80 rounded-3xl p-6 shadow-2xl shadow-rose-900/60 text-slate-100 overflow-hidden">
        {/* Top Emergency Pulse Glow */}
        <div className="absolute -top-12 -left-12 w-40 h-40 bg-rose-600/30 rounded-full blur-2xl animate-pulse" />
        <div className="absolute -top-12 -right-12 w-40 h-40 bg-amber-500/20 rounded-full blur-2xl animate-pulse" />

        {/* Close / Dismiss Button */}
        <button
          onClick={onDismiss}
          className="absolute top-4 right-4 p-2 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          title="Dismiss Alert"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Banner */}
        <div className="flex items-center gap-3 mb-4">
          <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-rose-600/30 border border-rose-500/50 text-rose-400 animate-bounce">
            <AlertTriangle className="w-7 h-7 fill-rose-500/20" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
              <Activity className="w-3 h-3 animate-pulse" /> Live Guardian SOS Signal
            </div>
            <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
              🚨 SAFEAI EMERGENCY
            </h2>
          </div>
        </div>

        {/* User Distress Subtitle */}
        <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/30 mb-5">
          <p className="text-sm font-semibold text-rose-200">
            Someone needs help.
          </p>
          <p className="text-xs text-slate-300 mt-1 font-sans">
            Sender: <span className="font-bold text-white">{payload.senderName || 'Aadya Sharma'}</span> {payload.senderPhone ? `(${payload.senderPhone})` : ''}
          </p>
          <p className="text-xs text-amber-300 font-mono mt-1">
            Emergency Type: <span className="font-bold">{payload.safetyCategory || payload.userStatement || 'SOS Panic Alert'}</span>
          </p>
        </div>

        {/* Essential Details */}
        <div className="space-y-2.5 mb-5 text-sm">
          {/* Location Available */}
          <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <MapPin className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider font-bold">
                📍 Location Available
              </div>
              <div className="text-xs font-semibold text-white mt-0.5">
                {payload.address || `Lat ${payload.lat.toFixed(5)}, Lng ${payload.lng.toFixed(5)}`}
              </div>
            </div>
          </div>

          {/* Evidence Available */}
          {payload.hasEvidence && (
            <div className="flex items-start gap-3 p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200">
              <Camera className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5 animate-pulse" />
              <div>
                <div className="text-[11px] font-mono text-emerald-300 uppercase tracking-wider font-bold">
                  📷 Evidence Available
                </div>
                <div className="text-xs text-slate-200 mt-0.5">
                  Real photo/evidence captured during incident.
                </div>
              </div>
            </div>
          )}

          {/* Time & Incident ID */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
              <div className="text-[10px] font-mono text-slate-400 uppercase font-bold flex items-center gap-1">
                <Clock className="w-3 h-3 text-amber-400" /> Time
              </div>
              <div className="text-xs font-mono text-white font-semibold mt-0.5">
                {formattedDate}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
              <div className="text-[10px] font-mono text-slate-400 uppercase font-bold flex items-center gap-1">
                <Shield className="w-3 h-3 text-cyan-400" /> Incident ID
              </div>
              <div className="text-[11px] font-mono text-cyan-300 truncate mt-0.5">
                {payload.incidentId}
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons Grid */}
        <div className="space-y-2.5">
          <button
            id="btn-modal-view-live-location"
            onClick={() => onViewLiveLocation(payload)}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-rose-600 text-white font-bold text-sm uppercase tracking-wider shadow-lg shadow-rose-600/30 active:scale-95 transition-all flex items-center justify-center gap-2 border border-rose-400/50"
          >
            <MapPin className="w-4 h-4 text-white" />
            <span>📍 VIEW LIVE LOCATION</span>
            <ExternalLink className="w-3.5 h-3.5 ml-1 opacity-80" />
          </button>

          {payload.hasEvidence && onViewEvidence && (
            <button
              onClick={() => onViewEvidence(payload)}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs uppercase tracking-wider active:scale-95 transition-all flex items-center justify-center gap-2 border border-emerald-400/50"
            >
              <Camera className="w-4 h-4 text-white" />
              <span>📷 VIEW EVIDENCE</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleAcknowledge}
              disabled={acknowledged}
              className={`py-2.5 px-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                acknowledged
                  ? 'bg-emerald-950 border border-emerald-600 text-emerald-300 cursor-default'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 active:scale-95'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{acknowledged ? 'ACKNOWLEDGED' : '✅ ACKNOWLEDGE'}</span>
            </button>

            <a
              href={`tel:${payload.senderPhone || '+919515947166'}`}
              className="py-2.5 px-3 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all border border-blue-400/40 text-center"
            >
              <Phone className="w-4 h-4 text-white" />
              <span>📞 CONTACT</span>
            </a>
          </div>
        </div>

        <p className="text-[10px] text-center text-slate-400 mt-3 font-mono">
          SafeAI Guardian Encrypted Internet Relay Node • Real-Time Socket Active
        </p>
      </div>
    </div>
  );
};
