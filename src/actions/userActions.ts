"use server";
import { apiGet } from "./apiClient";
import type { PublicUserProfile } from "@/types";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL;

export async function fetchUsertatsbyIdAction(userId: string) {
  try {
    const res = await apiGet(`${AUTH_URL}/api/auth/userid-stats/${userId}`);
    return { success: true, user: res.user };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to fetch user stats" };
  }
}

export async function fetchUserStatsbyUsernameAction(username: string) {
  try {
    const res = await apiGet(`${AUTH_URL}/api/auth/username-stats/${encodeURIComponent(username)}`);
    return { success: true, user: res.user as PublicUserProfile };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to fetch user stats" };
  }
}