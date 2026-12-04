"use client";

import { useEffect, useState } from "react";
import { fetchUserStudyActivitybyUsernameAction } from "@/actions/userActions";
import { StreakCalendar } from "@/components/dashboard/StreakCalendar";
import { StudyChart } from "@/components/dashboard/StudyChart";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import type { ChartDataPoint } from "@/types";

interface PublicStudyActivityProps {
    username: string;
}

export function PublicStudyActivity({ username }: PublicStudyActivityProps) {
    const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
    const [chartRange, setChartRange] = useState<"week" | "month">("week");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let isCurrentRequest = true;
        const oldestDay = new Date();
        oldestDay.setDate(oldestDay.getDate() - 83);
        const startDate = oldestDay.toISOString().slice(0, 10);

        const loadActivity = async () => {
            setLoading(true);
            setError(null);

            try {
                const result = await fetchUserStudyActivitybyUsernameAction(username, startDate);
                if (!isCurrentRequest) return;

                if (!result.success) {
                    setError(result.error);
                    return;
                }

                const dailyTotals = new Map<string, ChartDataPoint>();
                for (const session of result.sessions) {
                    const date = new Date(session.joinedAt).toISOString().slice(0, 10);
                    const day = dailyTotals.get(date) ?? { date, minutes: 0, sessions: 0 };
                    day.minutes += session.durationMinutes;
                    day.sessions += 1;
                    dailyTotals.set(date, day);
                }

                const days: ChartDataPoint[] = [];
                for (let i = 83; i >= 0; i -= 1) {
                    const date = new Date();
                    date.setDate(date.getDate() - i);
                    const dateKey = date.toISOString().slice(0, 10);
                    days.push(dailyTotals.get(dateKey) ?? { date: dateKey, minutes: 0, sessions: 0 });
                }
                setChartData(days);
            } catch (err) {
                if (!isCurrentRequest) return;
                setError(err instanceof Error ? err.message : "Failed to load study activity.");
            } finally {
                if (isCurrentRequest) setLoading(false);
            }
        };

        void loadActivity();
        return () => {
            isCurrentRequest = false;
        };
    }, [username]);

    if (loading || error) {
        return (
            <Card>
                <p
                    className={`py-8 text-center text-sm ${error ? "text-[var(--red)]" : "text-[var(--text-muted)]"}`}
                    role={error ? "alert" : "status"}
                >
                    {error || "Loading study activity…"}
                </p>
            </Card>
        );
    }

    const chartDays = chartRange === "week" ? chartData.slice(-7) : chartData.slice(-30);

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>Study Activity</CardTitle>
                    <div className="flex gap-1">
                        {(["week", "month"] as const).map((range) => (
                            <button
                                key={range}
                                type="button"
                                aria-pressed={chartRange === range}
                                onClick={() => setChartRange(range)}
                                className={`rounded-full px-3 py-1 text-xs font-medium transition-all ${
                                    chartRange === range
                                        ? "bg-[var(--accent)] text-white"
                                        : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                                }`}
                            >
                                {range === "week" ? "7 days" : "30 days"}
                            </button>
                        ))}
                    </div>
                </CardHeader>
                <div className="p-4 pt-0">
                    <StudyChart data={chartDays} />
                </div>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Study Calendar</CardTitle>
                    <span className="text-xs text-[var(--text-muted)]">Last 12 weeks</span>
                </CardHeader>
                <div className="p-4 pt-0">
                    <StreakCalendar chartData={chartData} />
                </div>
            </Card>
        </div>
    );
}
