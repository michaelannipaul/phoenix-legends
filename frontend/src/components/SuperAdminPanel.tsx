"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  deletePlatformUser,
  getAllPlatformUsers,
  deleteTournamentAdmin,
  getBossRegistrations,
  getBossTournaments,
  updateTournamentStatusAdmin,
  tournamentApi,
} from '../lib/apiClient';
import {
  Trash2,
  AlertTriangle,
  ShieldAlert,
  CreditCard,
  Trophy,
  Users,
  X,
  RotateCw,
  CheckCircle2,
  Layers,
  Archive,
} from 'lucide-react';
import { Tournament } from '@/types';

interface BossRegistration {
  id: number;
  user_id: number;
  tournament_id: number;
  tournament_title: string;
  game_type: string;
  player_name: string;
  email: string;
  phone: string;
  game_id: string;
  game_name: string;
  payment_status: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  is_confirmed: boolean;
  is_deleted?: boolean;
  registration_date: string | null;
}

export default function SuperAdminPanel({ currentUser }: { currentUser: any }) {
  const [activeTab, setActiveTab] = useState<'users' | 'tournaments' | 'registrations'>('users');
  const [users, setUsers] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registrations, setRegistrations] = useState<BossRegistration[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const filteredUsers = users.filter((person) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      person.name?.toLowerCase().includes(searchLower) ||
      person.email?.toLowerCase().includes(searchLower)
    );
  });

  // Red Confirmation Modal State for Tournament Deletion
  const [tournamentToDelete, setTournamentToDelete] = useState<Tournament | null>(null);
  const [confirmInput, setConfirmInput] = useState('');
  const [isDeletingTourney, setIsDeletingTourney] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);

  const handleStatusChange = async (tournamentId: number, newStatus: string) => {
    setUpdatingStatusId(tournamentId);
    try {
      const res = await updateTournamentStatusAdmin(tournamentId, newStatus);
      setActionNotice(res.message || `Tournament status updated to ${newStatus}.`);
      setTournaments((prev) =>
        prev.map((t) =>
          t.id === tournamentId
            ? {
                ...t,
                status: newStatus as any,
                is_deleted: newStatus === 'ARCHIVED',
              }
            : t
        )
      );
    } catch (err: any) {
      alert(`Error updating tournament status: ${err.message || 'Failed'}`);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  useEffect(() => {
    if (currentUser?.email === 'aniruddhap626@gmail.com') {
      loadInitialData();
    }
  }, [currentUser]);

  const loadInitialData = async () => {
    setLoading(true);
    await Promise.all([loadUsers(), loadTournaments(), loadRegistrations()]);
    setLoading(false);
  };

  const loadUsers = async () => {
    try {
      const data = await getAllPlatformUsers();
      setUsers(data);
    } catch (err) {
      console.error("Failed to load users", err);
    }
  };

  const loadTournaments = async () => {
    try {
      const data = await getBossTournaments();
      setTournaments(data);
    } catch (err) {
      console.warn("Failed to load boss tournaments, falling back to public endpoint:", err);
      try {
        const data = await tournamentApi.getAll();
        setTournaments(data);
      } catch (fallbackErr) {
        console.error("Failed to load tournaments", fallbackErr);
      }
    }
  };

  const loadRegistrations = async () => {
    try {
      const data = await getBossRegistrations();
      setRegistrations(data);
    } catch (err) {
      console.error("Failed to load registrations", err);
    }
  };

  if (currentUser?.email !== 'aniruddhap626@gmail.com') return null;

  // Erase Platform User
  const handleDeleteUser = async (targetEmail: string) => {
    if (!confirm(`WIPE ALL DATA FOR ${targetEmail}? This action is irreversible.`)) return;
    try {
      await deletePlatformUser(targetEmail);
      setActionNotice(`User ${targetEmail} wiped from database successfully.`);
      loadUsers();
    } catch (err) {
      alert("Error deleting user.");
    }
  };

  // Delete Tournament with Strict Modal Trigger (Soft Delete)
  const handleOpenDeleteTournamentModal = (t: Tournament) => {
    setTournamentToDelete(t);
    setConfirmInput('');
  };

  const handleConfirmDeleteTournament = async () => {
    if (!tournamentToDelete) return;
    if (confirmInput.trim().toUpperCase() !== 'DELETE' && confirmInput.trim() !== tournamentToDelete.title) {
      alert("Confirmation keyword mismatch. Please type DELETE or the exact tournament title to confirm.");
      return;
    }

    setIsDeletingTourney(true);
    try {
      const res = await deleteTournamentAdmin(tournamentToDelete.id);
      setActionNotice(res.message || `Tournament '${tournamentToDelete.title}' has been archived and hidden from public pages (audit records preserved).`);
      setTournamentToDelete(null);
      await Promise.all([loadTournaments(), loadRegistrations()]);
    } catch (err: any) {
      alert(`Error deleting tournament: ${err.message || "Operation failed"}`);
    } finally {
      setIsDeletingTourney(false);
    }
  };

  return (
    <div className="mt-8 p-6 border border-red-900/80 bg-neutral-950 rounded-2xl shadow-2xl print:bg-white print:text-black print:border-none print:shadow-none print:mt-0 print:p-0">
      {/* Top Header Badge */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-red-900/60 pb-4 print:border-b-neutral-300">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-red-500 animate-pulse print:hidden" />
            <h3 className="text-red-500 font-extrabold text-2xl tracking-wider uppercase font-display print:text-black">
              RESTRICTED: Boss Override
            </h3>
          </div>
          <p className="text-xs text-neutral-400 mt-1 print:text-neutral-600">
            Super Administrator Command Hub • Full Database Control &amp; Razorpay Audit
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            onClick={loadInitialData}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync DB</span>
          </button>
          <span className="bg-red-950/80 border border-red-800 text-red-200 px-3.5 py-1.5 rounded-lg font-bold text-xs uppercase tracking-wider">
            Total Users: {users.length}
          </span>
        </div>
      </div>

      {/* Action Notification Banner */}
      {actionNotice && (
        <div className="mb-6 flex items-center justify-between p-3 rounded-lg border border-emerald-500/30 bg-emerald-950/40 text-emerald-300 text-xs print:hidden">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-neutral-400 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 mb-6 border-b border-neutral-800 pb-3 print:hidden">
        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
            activeTab === 'users'
              ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
              : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>User Registry ({users.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('tournaments')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
            activeTab === 'tournaments'
              ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
              : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
          }`}
        >
          <Trophy className="h-4 w-4" />
          <span>Tournaments Control ({tournaments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('registrations')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
            activeTab === 'registrations'
              ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
              : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          <span>Razorpay Ledger ({registrations.length})</span>
        </button>
      </div>

      {/* TAB 1: USERS REGISTRY */}
      {activeTab === 'users' && (
        <div className="flex flex-col gap-3">
          <div className="mb-4">
            <input
              type="text"
              placeholder="🔍 Search by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full md:w-1/3 px-4 py-2 bg-gray-900 border border-gray-700 text-white rounded focus:outline-none focus:border-orange-500 transition-colors"
            />
          </div>
          {filteredUsers.length === 0 ? (
            <div className="p-6 text-center text-neutral-500 bg-neutral-900/40 rounded-xl border border-neutral-800">
              No matching players found.
            </div>
          ) : (
            filteredUsers.map((u, i) => (
              <div
                key={i}
                className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-neutral-900/80 p-4 rounded-xl border border-neutral-800 hover:border-neutral-700 transition-colors print:bg-white print:border-b-neutral-300 print:text-black print:break-inside-avoid print:p-2"
              >
                <div>
                  <Link
                    href={`/boss-admin/player/${encodeURIComponent(u.email)}`}
                    className="text-blue-400 hover:text-blue-300 font-bold block text-sm underline cursor-pointer print:text-black print:no-underline"
                  >
                    {u.name}
                  </Link>
                  <div className="flex items-center gap-3 mt-1 text-xs text-neutral-400 print:text-neutral-700">
                    <span>{u.email}</span>
                    {u.phone && <span>• {u.phone}</span>}
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteUser(u.email)}
                  className="bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer print:hidden"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Erase Player</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: TOURNAMENTS CONTROL */}
      {activeTab === 'tournaments' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tournaments.map((t) => (
              <div
                key={t.id}
                className={`p-5 rounded-xl border flex flex-col justify-between transition-all ${
                  t.is_deleted
                    ? 'border-red-900/40 bg-neutral-950/80 opacity-85'
                    : 'border-neutral-800 bg-neutral-900/70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#ff5500]/15 text-[#ff7722] border border-[#ff5500]/30">
                        {t.game_type}
                      </span>
                      {t.is_deleted || (t.status || '').toUpperCase() === 'ARCHIVED' ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-red-950 text-red-400 border border-red-500/50 flex items-center gap-1 shadow-[0_0_10px_rgba(239,68,68,0.2)]">
                          <Archive className="h-3 w-3" />
                          ARCHIVED
                        </span>
                      ) : (t.status || '').toUpperCase() === 'DRAFT' ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-500/40">
                          DRAFT
                        </span>
                      ) : (t.status || '').toUpperCase() === 'ONGOING' ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                          LIVE
                        </span>
                      ) : (t.status || '').toUpperCase() === 'COMPLETED' ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                          COMPLETED
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-500/40">
                          UPCOMING
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-neutral-800 text-neutral-400 font-mono">
                      ID #{t.id}
                    </span>
                  </div>

                  <h4 className="mt-2 text-base font-bold text-white line-clamp-1">
                    {t.title}
                    {t.is_deleted && (
                      <span className="ml-2 text-xs font-normal text-red-400 italic">
                        (Soft Deleted)
                      </span>
                    )}
                  </h4>

                  <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-neutral-800 text-[11px] text-neutral-400">
                    <div>
                      <span className="text-neutral-500 block">Fee</span>
                      <span className="font-semibold text-white">
                        {t.entry_fee === 0 ? 'FREE' : `₹${t.entry_fee}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Prize Pool</span>
                      <span className="font-semibold text-emerald-400">₹{t.prize_pool}</span>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Enrolled</span>
                      <span className="font-semibold text-cyan-400">{t.registered_players_count || 0}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-neutral-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Status:
                    </label>
                    <select
                      value={(t.status || 'UPCOMING').toUpperCase()}
                      onChange={(e) => handleStatusChange(t.id, e.target.value)}
                      disabled={updatingStatusId === t.id}
                      className={`text-xs font-bold uppercase px-2.5 py-1 rounded-lg border focus:outline-none transition-all cursor-pointer ${
                        (t.status || '').toUpperCase() === 'UPCOMING'
                          ? 'bg-blue-950/80 text-blue-300 border-blue-600/50'
                          : (t.status || '').toUpperCase() === 'ONGOING'
                          ? 'bg-amber-950/80 text-amber-300 border-amber-600/50'
                          : (t.status || '').toUpperCase() === 'COMPLETED'
                          ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600/50'
                          : (t.status || '').toUpperCase() === 'DRAFT'
                          ? 'bg-purple-950/80 text-purple-300 border-purple-600/50'
                          : 'bg-red-950/80 text-red-400 border-red-600/50'
                      }`}
                    >
                      <option value="DRAFT" className="bg-neutral-900 text-neutral-200">DRAFT (Hidden)</option>
                      <option value="UPCOMING" className="bg-neutral-900 text-neutral-200">UPCOMING (Open)</option>
                      <option value="ONGOING" className="bg-neutral-900 text-neutral-200">ONGOING (Live)</option>
                      <option value="COMPLETED" className="bg-neutral-900 text-neutral-200">COMPLETED</option>
                      <option value="ARCHIVED" className="bg-neutral-900 text-neutral-200">ARCHIVED (Audit)</option>
                    </select>
                    {updatingStatusId === t.id && (
                      <RotateCw className="h-3.5 w-3.5 text-orange-400 animate-spin" />
                    )}
                  </div>
                  {t.is_deleted || (t.status || '').toUpperCase() === 'ARCHIVED' ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-950/40 text-red-400 border border-red-900/50 text-xs font-bold">
                      <Archive className="h-3 w-3" />
                      Archived (Audit Preserved)
                    </span>
                  ) : (
                    <button
                      onClick={() => handleOpenDeleteTournamentModal(t)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/80 hover:bg-red-600 text-red-300 hover:text-white border border-red-700/60 text-xs font-bold transition-all shadow-sm cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Archive</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: REGISTRATIONS LEDGER & RAZORPAY IDS */}
      {activeTab === 'registrations' && (
        <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-900/50">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-900 border-b border-neutral-800 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-4 py-3 text-center">#</th>
                <th className="px-4 py-3">Player / Gamer Tag</th>
                <th className="px-4 py-3">Tournament</th>
                <th className="px-4 py-3">Payment Status</th>
                <th className="px-4 py-3">Razorpay Order ID</th>
                <th className="px-4 py-3">Razorpay Payment ID</th>
                <th className="px-4 py-3">Enrolled At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/70">
              {registrations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-neutral-500">
                    No player registrations found in database.
                  </td>
                </tr>
              ) : (
                registrations.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-neutral-900/80 transition-colors print:break-inside-avoid print:text-black print:border-b-neutral-300">
                    <td className="px-4 py-3 text-center font-mono text-neutral-500 print:text-black">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-white print:text-black">{r.player_name}</div>
                      <div className="text-[11px] text-neutral-400 print:text-neutral-700">{r.email}</div>
                      <div className="text-[10px] font-mono text-cyan-400 print:text-neutral-800">{r.game_id}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-neutral-200 line-clamp-1 print:text-black">{r.tournament_title}</div>
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-400 print:border print:border-neutral-300 print:text-black print:bg-white">
                        {r.game_type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider print:border print:border-neutral-300 print:bg-white print:text-black ${
                            r.payment_status.toLowerCase() === 'paid' || r.payment_status.toLowerCase() === 'completed'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                              : r.payment_status.toLowerCase() === 'free'
                              ? 'bg-blue-950 text-blue-400 border border-blue-500/40'
                              : 'bg-amber-950 text-amber-400 border border-amber-500/40'
                          }`}
                        >
                          {r.payment_status}
                        </span>
                        {r.is_deleted && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-red-950/80 text-red-400 border border-red-600/50 print:text-black">
                            Archived
                          </span>
                        )}
                      </div>
                    </td>
                    {/* Razorpay Order ID */}
                    <td className="px-4 py-3 font-mono text-neutral-300 print:text-black">
                      {r.razorpay_order_id && r.razorpay_order_id !== '—' ? (
                        <span className="bg-neutral-800 px-2 py-0.5 rounded text-[11px] text-amber-300 border border-neutral-700 print:border-none print:bg-transparent print:text-black">
                          {r.razorpay_order_id}
                        </span>
                      ) : (
                        <span className="text-neutral-500 print:text-neutral-400">—</span>
                      )}
                    </td>
                    {/* Razorpay Payment ID */}
                    <td className="px-4 py-3 font-mono text-neutral-300 print:text-black">
                      {r.razorpay_payment_id && r.razorpay_payment_id !== '—' ? (
                        <span className="bg-neutral-800 px-2 py-0.5 rounded text-[11px] text-emerald-300 border border-neutral-700 print:border-none print:bg-transparent print:text-black">
                          {r.razorpay_payment_id}
                        </span>
                      ) : (
                        <span className="text-neutral-500 print:text-neutral-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-neutral-400 whitespace-nowrap print:text-black">
                      {r.registration_date ? new Date(r.registration_date).toLocaleDateString() : 'N/A'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* STRICT RED CONFIRMATION MODAL FOR TOURNAMENT DELETION */}
      {tournamentToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-2xl border-2 border-red-600 bg-[#0d090a] p-6 sm:p-8 shadow-[0_0_50px_rgba(239,68,68,0.4)]">
            <div className="flex items-center gap-3 text-red-500 mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-950 border border-red-500/40">
                <AlertTriangle className="h-7 w-7 text-red-500" />
              </div>
              <div>
                <h3 className="text-xl font-black uppercase tracking-tight text-white font-display">
                  SOFT DELETE &amp; ARCHIVE TOURNAMENT
                </h3>
                <span className="text-xs text-red-400 font-semibold uppercase">Financial Audit Trails Preserved</span>
              </div>
            </div>

            <div className="rounded-xl border border-red-800/40 bg-red-950/30 p-4 mb-5 text-xs text-neutral-300 space-y-2">
              <p>
                You are archiving tournament: <strong className="text-white">'{tournamentToDelete.title}'</strong> (ID #{tournamentToDelete.id}).
              </p>
              <p className="text-red-300 font-semibold">
                🛡️ AUDIT PRESERVED: This tournament and associated registrations will be marked as archived (is_deleted = True) and hidden from public player pages. All financial audit trails, player registrations, and Razorpay Order/Payment IDs will remain securely stored in the database for compliance and accounting.
              </p>
            </div>

            <div className="mb-5">
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-300 mb-2">
                Type <span className="text-red-400 font-mono">DELETE</span> or the tournament title to confirm:
              </label>
              <input
                type="text"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder="Type DELETE to confirm"
                className="w-full rounded-lg border border-red-800/60 bg-neutral-900 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500 font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-neutral-800">
              <button
                type="button"
                onClick={() => setTournamentToDelete(null)}
                disabled={isDeletingTourney}
                className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDeleteTournament}
                disabled={
                  isDeletingTourney ||
                  (confirmInput.trim().toUpperCase() !== 'DELETE' &&
                    confirmInput.trim() !== tournamentToDelete.title)
                }
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(239,68,68,0.5)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>{isDeletingTourney ? 'Archiving...' : 'Confirm Soft Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
