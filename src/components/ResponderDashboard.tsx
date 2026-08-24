import React from 'react';
import {
  Shield,
  Radio,
  AlertTriangle,
  Users,
  MapPin,
  Clock,
  CheckCircle2,
  PhoneCall,
  Activity,
  Lock,
} from 'lucide-react';
import { Guardian, IncidentReport, SafePlace } from '../types';

interface ResponderDashboardProps {
  guardians: Guardian[];
  incidents: IncidentReport[];
  safePlaces: SafePlace[];
  onClose: () => void;
}

export const ResponderDashboard: React.FC<ResponderDashboardProps> = ({
  guardians,
  incidents,
  safePlaces,
  onClose,
}) => {
  return (
    <div className="max-w-6xl mx-auto px-4 py-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-cyan-300">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-base sm:text-lg text-white">
                SafeAI First-Responder Triage Console
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 text-[10px] font-mono font-bold border border-emerald-500/40">
                DISPATCH READY
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Community responder mesh coordination, active beacons, and escalation triage.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
        >
          Exit Dashboard
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="glass-panel rounded-2xl p-3.5 border border-slate-800 space-y-1">
          <span className="text-[10px] text-slate-400 uppercase font-mono">Active Civilian Beacons</span>
          <div className="text-xl font-black text-rose-400 font-mono flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            <span>{incidents.filter((i) => i.status === 'ACTIVE_EMERGENCY').length} Active</span>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 border border-slate-800 space-y-1">
          <span className="text-[10px] text-slate-400 uppercase font-mono">Available Guardians</span>
          <div className="text-xl font-black text-emerald-400 font-mono">
            {guardians.filter((g) => g.status === 'available' && !g.blocked).length} On Duty
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 border border-slate-800 space-y-1">
          <span className="text-[10px] text-slate-400 uppercase font-mono">Avg Guardian ETA</span>
          <div className="text-xl font-black text-cyan-300 font-mono">2.1 Min</div>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 border border-slate-800 space-y-1">
          <span className="text-[10px] text-slate-400 uppercase font-mono">Verified 24/7 Safe Hubs</span>
          <div className="text-xl font-black text-white font-mono">{safePlaces.length} Facilities</div>
        </div>
      </div>

      {/* Live Incidents & Triage Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left Column: Incidents */}
        <div className="lg:col-span-2 space-y-3">
          <h3 className="font-bold text-xs text-slate-400 uppercase tracking-wider">
            Active & Recent Incident Beacons
          </h3>

          <div className="space-y-3">
            {incidents.map((inc) => (
              <div key={inc.id} className="glass-panel rounded-2xl p-4 border border-slate-800 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <div>
                      <h4 className="font-bold text-xs sm:text-sm text-white font-mono">{inc.id}</h4>
                      <p className="text-[11px] text-slate-400">{inc.initialLocation.address}</p>
                    </div>
                  </div>

                  <span className="px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 text-[10px] font-mono font-bold border border-emerald-500/40">
                    {inc.status}
                  </span>
                </div>

                <p className="text-xs text-slate-300 bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                  {inc.userStatement}
                </p>

                {/* Blockchain Proof */}
                <div className="p-2 rounded-xl bg-slate-950 text-[10px] font-mono text-slate-400 flex items-center justify-between">
                  <span className="text-slate-500">Immutable Hash:</span>
                  <span className="text-cyan-400 truncate max-w-[240px]">{inc.blockchainHash}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Responder Roster */}
        <div className="space-y-3">
          <h3 className="font-bold text-xs text-slate-400 uppercase tracking-wider">
            Active Guardian Roster
          </h3>

          <div className="space-y-2">
            {guardians.map((g) => (
              <div key={g.id} className="glass-panel rounded-xl p-3 border border-slate-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <img src={g.avatar} alt={g.name} className="w-8 h-8 rounded-full object-cover" />
                  <div>
                    <h5 className="font-bold text-slate-200">{g.name}</h5>
                    <p className="text-[10px] text-slate-400 font-mono">{g.badge} • {g.distanceMeters}m</p>
                  </div>
                </div>

                <a
                  href={`tel:${g.phone}`}
                  className="p-2 rounded-lg bg-slate-800 text-cyan-400 hover:text-cyan-300"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
