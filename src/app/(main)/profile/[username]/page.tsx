"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Clock3, Flame } from "lucide-react";
import { fetchUserStatsbyUsernameAction } from "@/actions/userActions";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import { formatMinutes, getStreakEmoji } from "@/lib/utils";
import type { PublicUserProfile } from "@/types";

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
                const result = await fetchUserStatsbyUsernameAction(username);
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
            </section>
        </div>
    );
}