"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, BookOpen, CalendarDays, ChevronLeft, ChevronRight, Clock3, Flame } from "lucide-react";
import {
    fetchUserSessionHistorybyUsernameAction,
    fetchUserStatsbySessionUsernameAction,
} from "@/actions/userActions";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { PublicStudyActivity } from "@/components/profile/PublicStudyActivity";
import { formatMinutes, getStreakEmoji } from "@/lib/utils";
import type { PublicSessionHistoryItem, PublicUserProfile, ResponsePagination } from "@/types";

export default function PublicProfilePage() {
    const { username } = useParams<{ username: string }>();
    const [profile, setProfile] = useState<PublicUserProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let isCurrentRequest = true;

        const loadProfile = async () => {
            setLoading(true);
            setProfile(null);
            setError(null);

            try {
                const result = await fetchUserStatsbySessionUsernameAction(username);
                if (!isCurrentRequest) return;

                if (!result.success) {
                    setError(result.error);
                } else if (!result.user) {
                    setError("This profile could not be found.");
                } else {
                    setProfile(result.user);
                }
            } catch (err) {
                if (!isCurrentRequest) return;
                setError(err instanceof Error ? err.message : "Failed to load profile.");
            } finally {
                if (isCurrentRequest) setLoading(false);
            }
        };

        void loadProfile();
        return () => {
            isCurrentRequest = false;
        };
    }, [username]);

    if (loading) {
        return (
            <div className="mx-auto max-w-3xl space-y-6" aria-busy="true">
                <div className="h-5 w-36 animate-pulse rounded bg-[var(--border)]" />
                <Card className="space-y-5 p-6">
                    <div className="flex items-center gap-4">
                        <div className="h-20 w-20 animate-pulse rounded-full bg-[var(--border)]" />
                        <div className="space-y-3">
                            <div className="h-5 w-40 animate-pulse rounded bg-[var(--border)]" />
                            <div className="h-4 w-28 animate-pulse rounded bg-[var(--border)]" />
                        </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="h-28 animate-pulse rounded-xl bg-[var(--border)]" />
                        <div className="h-28 animate-pulse rounded-xl bg-[var(--border)]" />
                    </div>
                </Card>
            </div>
        );
    }

    if (error || !profile) {
        return (
            <div className="mx-auto max-w-3xl space-y-6">
                <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-2 text-sm text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
                >
                    <ArrowLeft size={16} />
                    Back to dashboard
                </Link>
                <Card className="py-12 text-center">
                    <h1 className="text-xl font-semibold text-[var(--text)]">Profile unavailable</h1>
                    <p className="mt-2 text-sm text-[var(--text-muted)]">
                        {error || "This profile could not be found."}
                    </p>
                </Card>
            </div>
        );
    }

    const displayName =
        [profile.fullName?.firstName, profile.fullName?.lastName].filter(Boolean).join(" ") ||
        profile.username;
    const streak = profile.streak ?? 0;
    const studyMinutes = profile.totalStudyMinutes ?? 0;

    return (
        <div className="mx-auto max-w-3xl space-y-6">
            <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 text-sm text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
            >
                <ArrowLeft size={16} />
                Back to dashboard
            </Link>

            <Card className="overflow-hidden p-0">
                <div className="h-28 bg-gradient-to-r from-[var(--accent)]/20 via-[var(--accent)]/10 to-transparent" />
                <div className="-mt-10 flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end">
                    <Avatar
                        src={profile.avatar}
                        firstName={profile.fullName?.firstName || profile.username}
                        lastName={profile.fullName?.lastName || ""}
                        size="xl"
                        className="rounded-full ring-4 ring-[var(--bg-surface)]"
                    />
                    <div className="min-w-0 pb-1">
                        <h1 className="truncate text-2xl font-display font-bold text-[var(--text)]">
                            {displayName}
                        </h1>
                        <p className="mt-1 text-sm text-[var(--text-muted)]">@{profile.username}</p>
                    </div>
                </div>
            </Card>

            <section aria-label="Study statistics" className="grid gap-4 sm:grid-cols-2">
                <Card className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                        <Clock3 size={22} />
                    </div>
                    <div>
                        <p className="text-sm text-[var(--text-muted)]">Total study time</p>
                        <p className="mt-1 text-xl font-bold text-[var(--text)]">
                            {formatMinutes(studyMinutes)}
                        </p>
                    </div>
                </Card>
                <Card className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                        <Clock3 size={22} />
                    </div>
                    <div>
                        <p className="text-sm text-[var(--text-muted)]">Studied today</p>
                        <p className="mt-1 text-xl font-bold text-[var(--text)]">
                            {formatMinutes(profile.todayMinutes ?? 0)}
                        </p>
                    </div>
                </Card>
                <Card className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500">
                        <Flame size={22} />
                    </div>
                    <div>
                        <p className="text-sm text-[var(--text-muted)]">Current streak</p>
                        <p className="mt-1 text-xl font-bold text-[var(--text)]">
                            {getStreakEmoji(streak)} {streak} {streak === 1 ? "day" : "days"}
                        </p>
                    </div>
                </Card>
                <Card className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500">
                        <Flame size={22} />
                    </div>
                    <div>
                        <p className="text-sm text-[var(--text-muted)]">Longest streak</p>
                        <p className="mt-1 text-xl font-bold text-[var(--text)]">
                            {profile.longestStreak ?? 0} {(profile.longestStreak ?? 0) === 1 ? "day" : "days"}
                        </p>
                    </div>
                </Card>
            </section>

            <PublicStudyActivity key={username} username={username} />
            <PublicSessionHistory key={username} username={username} />
        </div>
    );
}

function PublicSessionHistory({ username }: { username: string }) {
    const [page, setPage] = useState(1);
    const [sessions, setSessions] = useState<PublicSessionHistoryItem[]>([]);
    const [pagination, setPagination] = useState<ResponsePagination | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let isCurrentRequest = true;

        const loadHistory = async () => {
            setLoading(true);
            setError(null);

            try {
                const result = await fetchUserSessionHistorybyUsernameAction(username, page);
                if (!isCurrentRequest) return;

                if (!result.success) {
                    setError(result.error);
                } else {
                    setSessions(result.history);
                    setPagination(result.pagination);
                }
            } catch (err) {
                if (!isCurrentRequest) return;
                setError(err instanceof Error ? err.message : "Failed to load session history.");
            } finally {
                if (isCurrentRequest) setLoading(false);
            }
        };

        void loadHistory();
        return () => {
            isCurrentRequest = false;
        };
    }, [username, page]);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Study session history</CardTitle>
                <span className="text-xs text-[var(--text-muted)]">
                    {pagination ? `${pagination.total} sessions` : "Recent sessions"}
                </span>
            </CardHeader>

            {loading ? (
                <p className="py-8 text-center text-sm text-[var(--text-muted)]" role="status">
                    Loading session history…
                </p>
            ) : error ? (
                <p className="py-8 text-center text-sm text-[var(--red)]" role="alert">{error}</p>
            ) : sessions.length === 0 ? (
                <div className="py-8 text-center text-sm text-[var(--text-muted)]">
                    <BookOpen size={22} className="mx-auto mb-2 opacity-50" />
                    No study sessions recorded yet.
                </div>
            ) : (
                <>
                    <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)]">
                        <table className="w-full border-collapse text-left text-sm">
                            <thead>
                                <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider">Date</th>
                                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider">Subject</th>
                                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider">Duration</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border)]">
                                {sessions.map((session) => (
                                    <tr key={session._id} className="text-[var(--text)]">
                                        <td className="whitespace-nowrap px-4 py-3">
                                            <span className="inline-flex items-center gap-2">
                                                <CalendarDays size={14} className="text-[var(--text-muted)]" />
                                                {format(new Date(session.joinedAt), "MMM d, yyyy")}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">{session.subject || "Study session"}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-right">
                                            <span className="inline-flex items-center justify-end gap-1.5">
                                                <Clock3 size={14} className="text-[var(--text-muted)]" />
                                                {formatMinutes(session.durationMinutes)}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {pagination && pagination.pages > 1 && (
                        <div className="mt-4 flex items-center justify-end gap-2">
                            <Button
                                size="sm"
                                variant="secondary"
                                aria-label="Previous page"
                                disabled={page <= 1 || loading}
                                onClick={() => setPage((currentPage) => currentPage - 1)}
                                className="h-8 w-8 p-0"
                            >
                                <ChevronLeft size={16} />
                            </Button>
                            <span className="min-w-[5ch] text-center text-xs text-[var(--text-muted)]">
                                {page} / {pagination.pages}
                            </span>
                            <Button
                                size="sm"
                                variant="secondary"
                                aria-label="Next page"
                                disabled={page >= pagination.pages || loading}
                                onClick={() => setPage((currentPage) => currentPage + 1)}
                                className="h-8 w-8 p-0"
                            >
                                <ChevronRight size={16} />
                            </Button>
                        </div>
                    )}
                </>
            )}
        </Card>
    );
}