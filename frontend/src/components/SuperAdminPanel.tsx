"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  deletePlatformUser,
  getAllPlatformUsers,
  deleteTournamentAdmin,
  permanentDeleteTournamentAdmin,
  purgeArchivedTournamentsAdmin,
  getBossRegistrations,
  getBossTournaments,
  updateTournamentStatusAdmin,
  tournamentApi,
  getStaffOverview,
  updateUserRoleAdmin,
} from '../lib/apiClient';
import {
  Trash2,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  CreditCard,
  Trophy,
  Users,
  X,
  RotateCw,
  CheckCircle2,
  Layers,
  Archive,
  Crown,
  UserCheck,
  UserPlus,
  UserX,
  Filter,
  Search,
  Shield,
  Award,
} from 'lucide-react';
import { Tournament, StaffMember, StaffOverviewResponse } from '@/types';
import AdminPaymentQrManager from '@/components/AdminPaymentQrManager';
import PaymentScreenshotReviewModal from '@/components/PaymentScreenshotReviewModal';

interface BossRegistration {
  id: number;
  user_id: number;
  tournament_id: number;
  tournament_title: string;
  game_type: string;
  entry_fee?: number;
  player_name: string;
  email: string;
  phone: string;
  game_id: string;
  game_name: string;
  payment_status: string;
  payment_reference?: string | null;
  has_payment_screenshot?: boolean;
  payment_screenshot_url?: string | null;
  payment_admin_note?: string | null;
  is_confirmed: boolean;
  is_deleted?: boolean;
  registration_date: string | null;
}

export default function SuperAdminPanel({ currentUser }: { currentUser: any }) {
  const [activeTab, setActiveTab] = useState<'staff' | 'users' | 'tournaments' | 'registrations'>('staff');
  const [reviewingReg, setReviewingReg] = useState<BossRegistration | null>(null);
  const [staffData, setStaffData] = useState<StaffOverviewResponse>({
    admins: [],
    executives: [],
    total_admins: 0,
    total_executives: 0,
  });
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [users, setUsers] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registrations, setRegistrations] = useState<BossRegistration[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState<'all' | 'boss' | 'admin' | 'executive' | 'player'>('all');
  const [roleChangingUserId, setRoleChangingUserId] = useState<number | null>(null);
  const [loadErrors, setLoadErrors] = useState<{
    staff?: string | null;
    users?: string | null;
    tournaments?: string | null;
    registrations?: string | null;
  }>({});

  // Quick staff promotion/assignment state
  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const [selectedCandidate, setSelectedCandidate] = useState<any | null>(null);
  const [selectedTargetRole, setSelectedTargetRole] = useState<'admin' | 'executive'>('executive');
  const [isPromoting, setIsPromoting] = useState(false);

  const filteredUsers = users.filter((person) => {
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch =
      person.name?.toLowerCase().includes(searchLower) ||
      person.email?.toLowerCase().includes(searchLower) ||
      person.username?.toLowerCase().includes(searchLower) ||
      person.game_id?.toLowerCase().includes(searchLower);

    if (!matchesSearch) return false;

    const role = (person.role || 'player').toLowerCase();
    const isBoss = person.email === 'aniruddhap626@gmail.com' || person.is_boss;

    if (roleFilter === 'boss') return isBoss;
    if (roleFilter === 'admin') return role === 'admin' && !isBoss;
    if (roleFilter === 'executive') return role === 'executive';
    if (roleFilter === 'player') return role === 'player' && !isBoss;

    return true;
  });

  const candidateResults = staffSearchQuery.trim().length >= 1
    ? users.filter((u) => {
        const q = staffSearchQuery.toLowerCase();
        const name = (u.name || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        const username = (u.username || '').toLowerCase();
        const gameId = (u.game_id || '').toLowerCase();
        return name.includes(q) || email.includes(q) || username.includes(q) || gameId.includes(q);
      }).slice(0, 6)
    : [];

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
    await Promise.all([loadStaff(), loadUsers(), loadTournaments(), loadRegistrations()]);
    setLoading(false);
  };

  const loadStaff = async () => {
    setLoadingStaff(true);
    setLoadErrors((prev) => ({ ...prev, staff: null }));
    try {
      const data = await getStaffOverview();
      setStaffData(data);
    } catch (err: any) {
      console.error("Failed to load staff overview", err);
      setLoadErrors((prev) => ({
        ...prev,
        staff: err?.message || "Failed to load Admins & Executives. Backend returned an error.",
      }));
    } finally {
      setLoadingStaff(false);
    }
  };

  const loadUsers = async () => {
    setLoadErrors((prev) => ({ ...prev, users: null }));
    try {
      const data = await getAllPlatformUsers();
      setUsers(data);
    } catch (err: any) {
      console.error("Failed to load users", err);
      setLoadErrors((prev) => ({
        ...prev,
        users: err?.message || "Failed to load platform users.",
      }));
    }
  };

  const loadTournaments = async () => {
    setLoadErrors((prev) => ({ ...prev, tournaments: null }));
    try {
      const data = await getBossTournaments();
      setTournaments(data);
    } catch (err: any) {
      console.warn("Failed to load boss tournaments, falling back to public endpoint:", err);
      try {
        const data = await tournamentApi.getAll();
        setTournaments(data);
      } catch (fallbackErr: any) {
        console.error("Failed to load tournaments", fallbackErr);
        setLoadErrors((prev) => ({
          ...prev,
          tournaments: fallbackErr?.message || err?.message || "Failed to load tournaments from server.",
        }));
      }
    }
  };

  const loadRegistrations = async () => {
    setLoadErrors((prev) => ({ ...prev, registrations: null }));
    try {
      const data = await getBossRegistrations();
      setRegistrations(data);
    } catch (err: any) {
      console.error("Failed to load registrations", err);
      setLoadErrors((prev) => ({
        ...prev,
        registrations: err?.message || "Failed to load Razorpay ledger registrations.",
      }));
    }
  };

  // Role Update Handler
  const handleUpdateRole = async (
    userId: number,
    newRole: 'admin' | 'executive' | 'player',
    nameOrEmail?: string
  ) => {
    const roleLabels: Record<string, string> = {
      admin: 'Administrator',
      executive: 'Executive / Captain',
      player: 'Player',
    };
    const targetLabel = roleLabels[newRole] || newRole;
    if (!confirm(`Are you sure you want to update ${nameOrEmail || 'this user'} to "${targetLabel}"?`)) {
      return;
    }

    setRoleChangingUserId(userId);
    try {
      const res = await updateUserRoleAdmin(userId, newRole);
      setActionNotice(res.message || `Role updated to ${targetLabel} successfully.`);
      await Promise.all([loadStaff(), loadUsers()]);
      if (selectedCandidate && selectedCandidate.id === userId) {
        setSelectedCandidate(null);
        setStaffSearchQuery('');
      }
    } catch (err: any) {
      alert(`Error updating role: ${err.message || 'Operation failed'}`);
    } finally {
      setRoleChangingUserId(null);
    }
  };

  const handleQuickPromote = async () => {
    if (!selectedCandidate) return;
    setIsPromoting(true);
    try {
      await handleUpdateRole(
        selectedCandidate.id,
        selectedTargetRole,
        selectedCandidate.name || selectedCandidate.email
      );
    } finally {
      setIsPromoting(false);
    }
  };

  if (currentUser?.email !== 'aniruddhap626@gmail.com') return null;

  // Erase Platform User
  const handleDeleteUser = async (targetEmail: string) => {
    if (targetEmail === 'aniruddhap626@gmail.com') {
      alert("Boss Admin account cannot be erased.");
      return;
    }
    if (!confirm(`WIPE ALL DATA FOR ${targetEmail}? This action is irreversible.`)) return;
    try {
      await deletePlatformUser(targetEmail);
      setActionNotice(`User ${targetEmail} wiped from database successfully.`);
      await Promise.all([loadUsers(), loadStaff()]);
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

  const handlePermanentDeleteTournament = async (t: Tournament) => {
    if (
      !window.confirm(
        `PERMANENTLY DELETE "${t.title}" (ID #${t.id})?\n\nThis will erase the tournament and its beta-test registrations/fixtures forever. This cannot be undone.`
      )
    ) {
      return;
    }
    setUpdatingStatusId(t.id);
    try {
      const res = await permanentDeleteTournamentAdmin(t.id);
      setActionNotice(res.message || `Permanently deleted "${t.title}".`);
      await Promise.all([loadTournaments(), loadRegistrations()]);
    } catch (err: any) {
      alert(err?.response?.data?.detail || err?.message || "Failed to permanently delete tournament.");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handlePurgeArchivedTournaments = async () => {
    const archivedCount = tournaments.filter(
      (t) => t.is_deleted || (t.status || "").toUpperCase() === "ARCHIVED"
    ).length;
    if (archivedCount === 0) return;
    if (
      !window.confirm(
        `PERMANENTLY DELETE ALL ${archivedCount} ARCHIVED TOURNAMENTS?\n\nAll archived beta-test tournaments and their registrations/fixtures will be wiped from PostgreSQL forever. Active/Upcoming tournaments will NOT be touched.`
      )
    ) {
      return;
    }
    setIsDeletingTourney(true);
    try {
      const res = await purgeArchivedTournamentsAdmin();
      setActionNotice(res.message || `Permanently deleted ${archivedCount} archived tournament(s).`);
      await Promise.all([loadTournaments(), loadRegistrations()]);
    } catch (err: any) {
      alert(err?.response?.data?.detail || err?.message || "Failed to purge archived tournaments.");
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
            Super Administrator Command Hub • Full Database Control &amp; QR Payment Verification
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
      <div className="flex items-center gap-2 mb-6 border-b border-neutral-800 pb-3 print:hidden overflow-x-auto">
        <button
          onClick={() => setActiveTab('staff')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
            activeTab === 'staff'
              ? 'bg-amber-600 text-white shadow-lg shadow-amber-600/30'
              : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Admins &amp; Executives ({staffData.admins.length + staffData.executives.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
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
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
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
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
            activeTab === 'registrations'
              ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
              : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          <span>Payment Verification ({registrations.length})</span>
        </button>
      </div>

      {/* Dynamic API Error Banner (Surfaced visibly instead of swallowing 500 errors) */}
      {loadErrors[activeTab] && (
        <div className="mb-6 rounded-xl border border-red-500/50 bg-red-950/80 p-4 text-red-200 flex items-center justify-between shadow-xl">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
            <div>
              <p className="font-bold text-sm">Failed to load {activeTab} data from server</p>
              <p className="text-xs text-red-300">{loadErrors[activeTab]}</p>
            </div>
          </div>
          <button
            onClick={loadInitialData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-all shrink-0 shadow cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Retry Query</span>
          </button>
        </div>
      )}

      {/* TAB 0: ADMINS & EXECUTIVES */}
      {activeTab === 'staff' && (
        <div className="space-y-6">
          {/* Quick Staff Promotion & Assignment Control */}
          <div className="p-5 rounded-xl border border-neutral-800 bg-neutral-900/70 shadow-lg">
            <div className="flex items-center justify-between gap-4 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-orange-950/60 border border-orange-500/40 text-orange-400">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-white font-bold text-sm tracking-wide font-display">
                    Quick Staff Promotion &amp; Role Assignment
                  </h4>
                  <p className="text-xs text-neutral-400">
                    Search any registered player by name, email, or gamer tag to grant Admin or Executive privileges.
                  </p>
                </div>
              </div>
              {selectedCandidate && (
                <button
                  onClick={() => {
                    setSelectedCandidate(null);
                    setStaffSearchQuery('');
                  }}
                  className="text-xs text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {/* Search Input */}
            <div className="relative">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Type player name, email, or gamer tag to find candidates..."
                  value={staffSearchQuery}
                  onChange={(e) => {
                    setStaffSearchQuery(e.target.value);
                    if (selectedCandidate) setSelectedCandidate(null);
                  }}
                  className="w-full pl-10 pr-4 py-2.5 bg-neutral-950 border border-neutral-800 text-white rounded-lg text-sm focus:outline-none focus:border-orange-500 transition-colors"
                />
              </div>

              {/* Autocomplete Candidate Dropdown */}
              {!selectedCandidate && candidateResults.length > 0 && (
                <div className="absolute z-20 left-0 right-0 mt-1 bg-neutral-950 border border-neutral-800 rounded-lg shadow-xl overflow-hidden divide-y divide-neutral-900">
                  {candidateResults.map((c) => {
                    const isCandidateBoss = c.email === 'aniruddhap626@gmail.com' || c.is_boss;
                    return (
                      <div
                        key={c.id || c.email}
                        onClick={() => {
                          if (isCandidateBoss) {
                            alert("Boss Admin authority is already maximal and cannot be altered.");
                            return;
                          }
                          setSelectedCandidate(c);
                        }}
                        className={`p-3 flex items-center justify-between gap-3 transition-colors ${
                          isCandidateBoss
                            ? 'opacity-60 cursor-not-allowed bg-neutral-900/30'
                            : 'hover:bg-neutral-900 cursor-pointer'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">{c.name || 'Unknown'}</span>
                            {c.username && (
                              <span className="text-xs text-neutral-400">@{c.username}</span>
                            )}
                            {isCandidateBoss && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-950 text-red-300 border border-red-700">
                                BOSS
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-neutral-400 flex items-center gap-2 mt-0.5">
                            <span>{c.email}</span>
                            {c.game_id && <span>• {c.game_id}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                              c.role === 'admin'
                                ? 'bg-orange-950 text-orange-300 border-orange-700/60'
                                : c.role === 'executive'
                                ? 'bg-cyan-950 text-cyan-300 border-cyan-700/60'
                                : 'bg-neutral-900 text-neutral-400 border-neutral-800'
                            }`}
                          >
                            {c.role || 'Player'}
                          </span>
                          {!isCandidateBoss && (
                            <span className="text-xs text-orange-400 font-bold hover:underline">
                              Select &rarr;
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected Candidate Promotion Card */}
            {selectedCandidate && (
              <div className="mt-4 p-4 rounded-lg bg-neutral-950 border border-orange-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-orange-950/80 border border-orange-500/50 text-orange-400 shrink-0">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">{selectedCandidate.name}</span>
                      {selectedCandidate.username && (
                        <span className="text-xs text-neutral-400">@{selectedCandidate.username}</span>
                      )}
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300">
                        Current: {selectedCandidate.role || 'Player'}
                      </span>
                    </div>
                    <div className="text-xs text-neutral-400 mt-1">
                      {selectedCandidate.email} {selectedCandidate.game_id ? `• ${selectedCandidate.game_id}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 bg-neutral-900 p-1 rounded-lg border border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setSelectedTargetRole('executive')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        selectedTargetRole === 'executive'
                          ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/60 shadow-sm'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Crown className="h-3.5 w-3.5" />
                      <span>Executive / Captain</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTargetRole('admin')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        selectedTargetRole === 'admin'
                          ? 'bg-orange-950 text-orange-300 border border-orange-500/60 shadow-sm'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Shield className="h-3.5 w-3.5" />
                      <span>Administrator</span>
                    </button>
                  </div>

                  <button
                    onClick={handleQuickPromote}
                    disabled={isPromoting || roleChangingUserId === selectedCandidate.id}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isPromoting ? (
                      <RotateCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Assign Role</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Two Side-By-Side Columns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* COLUMN 1: PLATFORM ADMINISTRATORS */}
            <div className="p-5 rounded-xl border border-neutral-800 bg-neutral-900/60 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-amber-900/50 pb-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-amber-950/60 border border-amber-600/40 text-amber-400">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-white font-bold text-base tracking-wide font-display">
                        Platform Administrators
                      </h4>
                      <p className="text-xs text-neutral-400">
                        Full administrative &amp; tournament management privileges
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-950 text-amber-300 border border-amber-700/60">
                    {staffData.admins.length} Admins
                  </span>
                </div>

                <div className="space-y-3">
                  {staffData.admins.map((admin) => {
                    const isBoss = admin.is_boss || admin.email === 'aniruddhap626@gmail.com';
                    return (
                      <div
                        key={admin.id || admin.email}
                        className={`p-4 rounded-xl border transition-all ${
                          isBoss
                            ? 'border-amber-500/60 bg-gradient-to-r from-red-950/40 via-neutral-900 to-amber-950/20 shadow-lg shadow-red-950/20'
                            : 'border-amber-900/40 bg-neutral-900/80 hover:border-amber-700/60'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link
                                href={`/boss-admin/player/${encodeURIComponent(admin.email)}`}
                                className="font-bold text-sm text-white hover:text-amber-400 transition-colors"
                              >
                                {admin.name || admin.username || 'Admin User'}
                              </Link>
                              {admin.username && (
                                <span className="text-xs text-neutral-400">@{admin.username}</span>
                              )}
                              {isBoss ? (
                                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-gradient-to-r from-red-600 to-amber-600 text-white border border-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.3)] flex items-center gap-1">
                                  <Crown className="h-3 w-3" />
                                  BOSS ADMIN
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-600/60">
                                  ADMIN
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 mt-1.5 text-xs text-neutral-400 flex-wrap">
                              <span>{admin.email}</span>
                              {admin.game_id && <span>• {admin.game_id}</span>}
                            </div>
                            {admin.franchise_name && (
                              <div className="mt-2 text-xs text-amber-300/90 flex items-center gap-1.5">
                                <Trophy className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                <span>
                                  Franchise: <strong>{admin.franchise_name}</strong>
                                  {admin.tournament_title ? ` (${admin.tournament_title})` : ''}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Quick Demote Actions for Non-Boss Admins */}
                          <div className="flex items-center gap-2 shrink-0">
                            {isBoss ? (
                              <span className="text-[11px] text-amber-400/80 font-semibold italic bg-amber-950/40 px-2.5 py-1 rounded border border-amber-800/40">
                                Immune to Demotion
                              </span>
                            ) : (
                              <div className="flex items-center gap-2 flex-wrap">
                                <button
                                  onClick={() =>
                                    handleUpdateRole(admin.id, 'executive', admin.name || admin.email)
                                  }
                                  disabled={roleChangingUserId === admin.id}
                                  className="text-xs font-semibold px-2.5 py-1 rounded bg-cyan-950/60 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-800 transition-colors cursor-pointer"
                                  title="Change role to Executive"
                                >
                                  Demote to Executive
                                </button>
                                <button
                                  onClick={() =>
                                    handleUpdateRole(admin.id, 'player', admin.name || admin.email)
                                  }
                                  disabled={roleChangingUserId === admin.id}
                                  className="text-xs font-semibold px-2.5 py-1 rounded bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-800 transition-colors cursor-pointer"
                                  title="Revoke Admin status and set to Player"
                                >
                                  Revoke
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* COLUMN 2: FRANCHISE EXECUTIVES & CAPTAINS */}
            <div className="p-5 rounded-xl border border-neutral-800 bg-neutral-900/60 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-cyan-900/50 pb-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-cyan-950/60 border border-cyan-500/40 text-cyan-400">
                      <Crown className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-white font-bold text-base tracking-wide font-display">
                        Franchise Executives &amp; Captains
                      </h4>
                      <p className="text-xs text-neutral-400">
                        Authorized live bidding room operators &amp; squad controllers
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-950 text-cyan-300 border border-cyan-600/60">
                    {staffData.executives.length} Executives
                  </span>
                </div>

                <div className="space-y-3">
                  {staffData.executives.length === 0 ? (
                    <div className="p-6 text-center text-neutral-500 bg-neutral-950/50 rounded-xl border border-neutral-800">
                      <p className="text-sm">No franchise executives currently assigned.</p>
                      <p className="text-xs text-neutral-600 mt-1">
                        Use the Quick Staff Promotion bar above to assign registered users to Executive status.
                      </p>
                    </div>
                  ) : (
                    staffData.executives.map((exec) => (
                      <div
                        key={exec.id || exec.email}
                        className="p-4 rounded-xl border border-cyan-900/40 bg-neutral-900/80 hover:border-cyan-700/60 transition-all"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link
                                href={`/boss-admin/player/${encodeURIComponent(exec.email)}`}
                                className="font-bold text-sm text-white hover:text-cyan-400 transition-colors"
                              >
                                {exec.name || exec.username || 'Executive User'}
                              </Link>
                              {exec.username && (
                                <span className="text-xs text-neutral-400">@{exec.username}</span>
                              )}
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/50">
                                EXECUTIVE
                              </span>
                            </div>
                            <div className="flex items-center gap-3 mt-1.5 text-xs text-neutral-400 flex-wrap">
                              <span>{exec.email}</span>
                              {exec.game_id && <span>• {exec.game_id}</span>}
                            </div>

                            {/* Franchise Status */}
                            {exec.franchise_name ? (
                              <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-950/50 px-2.5 py-1 rounded border border-emerald-500/30">
                                <Trophy className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                <span>
                                  Franchise: <strong>{exec.franchise_name}</strong>
                                  {exec.tournament_title ? ` • ${exec.tournament_title}` : ''}
                                </span>
                              </div>
                            ) : (
                              <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-neutral-400 bg-neutral-950 px-2.5 py-1 rounded border border-neutral-800">
                                <AlertTriangle className="h-3 w-3 text-amber-500/80 shrink-0" />
                                <span>
                                  Franchise: <em className="text-neutral-500">Unassigned</em>
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Quick Role Actions */}
                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            <button
                              onClick={() =>
                                handleUpdateRole(exec.id, 'admin', exec.name || exec.email)
                              }
                              disabled={roleChangingUserId === exec.id}
                              className="text-xs font-semibold px-2.5 py-1 rounded bg-orange-950/60 hover:bg-orange-900/80 text-orange-300 border border-orange-800 transition-colors cursor-pointer"
                              title="Promote to Administrator"
                            >
                              Promote to Admin
                            </button>
                            <button
                              onClick={() =>
                                handleUpdateRole(exec.id, 'player', exec.name || exec.email)
                              }
                              disabled={roleChangingUserId === exec.id}
                              className="text-xs font-semibold px-2.5 py-1 rounded bg-red-950/60 hover:bg-red-900/80 text-red-300 border border-red-800 transition-colors cursor-pointer"
                              title="Revoke Executive status and set to Player"
                            >
                              Revoke
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: USERS REGISTRY */}
      {activeTab === 'users' && (
        <div className="flex flex-col gap-4">
          {/* Search & Role Filter Header */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search players by name, email, or gamer tag..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-neutral-900 border border-neutral-700 text-white rounded-lg text-sm focus:outline-none focus:border-orange-500 transition-colors"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Filter className="h-4 w-4 text-neutral-400" />
              <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">Role:</span>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="bg-neutral-900 border border-neutral-700 text-white text-xs font-bold rounded-lg px-3 py-2 focus:outline-none focus:border-orange-500 cursor-pointer"
              >
                <option value="all">All Roles ({users.length})</option>
                <option value="boss">Boss Admin ({users.filter((u) => u.is_boss || u.email === 'aniruddhap626@gmail.com').length})</option>
                <option value="admin">Administrators ({users.filter((u) => u.role === 'admin' && !u.is_boss && u.email !== 'aniruddhap626@gmail.com').length})</option>
                <option value="executive">Executives ({users.filter((u) => u.role === 'executive').length})</option>
                <option value="player">Players ({users.filter((u) => (u.role === 'player' || !u.role) && !u.is_boss && u.email !== 'aniruddhap626@gmail.com').length})</option>
              </select>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="p-6 text-center text-neutral-500 bg-neutral-900/40 rounded-xl border border-neutral-800">
              No matching players found for &quot;{searchTerm}&quot;.
            </div>
          ) : (
            filteredUsers.map((u, i) => {
              const isBoss = u.is_boss || u.email === 'aniruddhap626@gmail.com';
              const userRole = (u.role || 'player').toLowerCase();
              return (
                <div
                  key={u.id || i}
                  className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-neutral-900/80 p-4 rounded-xl border border-neutral-800 hover:border-neutral-700 transition-colors print:bg-white print:border-b-neutral-300 print:text-black print:break-inside-avoid print:p-2"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <Link
                        href={`/boss-admin/player/${encodeURIComponent(u.email)}`}
                        className="text-blue-400 hover:text-blue-300 font-bold text-sm underline cursor-pointer print:text-black print:no-underline"
                      >
                        {u.name || 'Unknown Player'}
                      </Link>
                      {u.username && (
                        <span className="text-xs text-neutral-400">@{u.username}</span>
                      )}

                      {/* Color-Coded Role Badge */}
                      {isBoss ? (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-gradient-to-r from-red-600 to-amber-600 text-white border border-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.3)] flex items-center gap-1">
                          <Crown className="h-3 w-3" />
                          Boss Admin
                        </span>
                      ) : userRole === 'admin' ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-600/60 flex items-center gap-1">
                          <Shield className="h-3 w-3" />
                          Admin
                        </span>
                      ) : userRole === 'executive' ? (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/50 flex items-center gap-1">
                          <Award className="h-3 w-3" />
                          Executive
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded bg-neutral-800 text-neutral-400 border border-neutral-700">
                          Player
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 mt-1.5 text-xs text-neutral-400 print:text-neutral-700 flex-wrap">
                      <span>{u.email}</span>
                      {u.phone && <span>• {u.phone}</span>}
                      {u.game_id && <span>• IGN: {u.game_id}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0 print:hidden">
                    {/* Inline Role Modifier for non-Boss users */}
                    {!isBoss && u.id && (
                      <select
                        value={userRole}
                        disabled={roleChangingUserId === u.id}
                        onChange={(e) =>
                          handleUpdateRole(u.id, e.target.value as any, u.name || u.email)
                        }
                        className="bg-neutral-950 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-bold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-orange-500 cursor-pointer transition-colors"
                      >
                        <option value="player">Set as Player</option>
                        <option value="executive">Set as Executive</option>
                        <option value="admin">Set as Admin</option>
                      </select>
                    )}

                    {!isBoss && (
                      <button
                        onClick={() => handleDeleteUser(u.email)}
                        className="bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Erase</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: TOURNAMENTS CONTROL */}
      {activeTab === 'tournaments' && (
        <div className="space-y-4">
          {tournaments.some((t) => t.is_deleted || (t.status || '').toUpperCase() === 'ARCHIVED') && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-900/50 bg-red-950/20 px-4 py-3">
              <div className="text-xs text-red-200">
                <strong>
                  {tournaments.filter((t) => t.is_deleted || (t.status || '').toUpperCase() === 'ARCHIVED').length}
                </strong>{' '}
                archived tournament(s) found. You can permanently wipe them from the database.
              </div>
              <button
                type="button"
                disabled={isDeletingTourney}
                onClick={handlePurgeArchivedTournaments}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-extrabold uppercase tracking-wider shadow-lg shadow-red-950/50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {isDeletingTourney
                    ? 'Purging...'
                    : `Purge All Archived (${tournaments.filter((t) => t.is_deleted || (t.status || '').toUpperCase() === 'ARCHIVED').length})`}
                </span>
              </button>
            </div>
          )}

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
                    <button
                      type="button"
                      disabled={updatingStatusId === t.id}
                      onClick={() => handlePermanentDeleteTournament(t)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 disabled:opacity-50 text-white border border-red-500/60 text-xs font-bold transition-all shadow-sm cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete Permanently</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenDeleteTournamentModal(t)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-950/70 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-700/60 text-xs font-bold transition-all shadow-sm cursor-pointer"
                        title="Archive tournament (keep audit history)"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        <span>Archive</span>
                      </button>
                      <button
                        type="button"
                        disabled={updatingStatusId === t.id}
                        onClick={() => handlePermanentDeleteTournament(t)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/80 hover:bg-red-600 disabled:opacity-50 text-red-300 hover:text-white border border-red-700/60 text-xs font-bold transition-all shadow-sm cursor-pointer"
                        title="Permanently delete tournament & all records"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: QR PAYMENT SETTINGS & REGISTRATIONS VERIFICATION LEDGER */}
      {activeTab === 'registrations' && (
        <div className="space-y-6">
          <AdminPaymentQrManager />

          <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-900/50">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-900 border-b border-neutral-800 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-4 py-3 text-center">#</th>
                  <th className="px-4 py-3">Player / Gamer Tag</th>
                  <th className="px-4 py-3">Tournament</th>
                  <th className="px-4 py-3">Payment Status</th>
                  <th className="px-4 py-3">UTR / Reference</th>
                  <th className="px-4 py-3">Screenshot &amp; Verify</th>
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
                                : r.payment_status.toLowerCase() === 'failed'
                                ? 'bg-red-950 text-red-400 border border-red-500/40'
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
                      {/* UTR / Payment Reference */}
                      <td className="px-4 py-3 font-mono text-neutral-300 print:text-black">
                        {r.payment_reference && r.payment_reference !== '—' ? (
                          <span className="bg-neutral-800 px-2 py-0.5 rounded text-[11px] text-cyan-300 border border-neutral-700 print:border-none print:bg-transparent print:text-black">
                            {r.payment_reference}
                          </span>
                        ) : (
                          <span className="text-neutral-500 print:text-neutral-400">—</span>
                        )}
                      </td>
                      {/* Screenshot & Verify */}
                      <td className="px-4 py-3">
                        {r.payment_status.toLowerCase() === 'free' ? (
                          <span className="text-neutral-500 text-[11px]">Free Entry</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReviewingReg(r)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                              r.payment_status.toLowerCase() === 'pending'
                                ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
                                : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                            }`}
                          >
                            {r.has_payment_screenshot ? 'Review Proof' : 'Verify / Action'}
                          </button>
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

          <PaymentScreenshotReviewModal
            registrationId={reviewingReg?.id || null}
            playerName={reviewingReg?.player_name}
            tournamentTitle={reviewingReg?.tournament_title}
            paymentReference={reviewingReg?.payment_reference}
            paymentStatus={reviewingReg?.payment_status}
            onClose={() => setReviewingReg(null)}
            onVerified={() => {
              setActionNotice('Payment verification updated successfully!');
              loadInitialData();
            }}
          />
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
