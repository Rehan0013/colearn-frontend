"use server";
import { apiGet } from "./apiClient";
import type { PublicSessionHistoryItem, PublicUserProfile, ResponsePagination } from "@/types";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL;
const SESSION_URL = process.env.NEXT_PUBLIC_SESSION_URL;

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

export async function fetchUserStatsbySessionUsernameAction(username: string) {
  try {
    const res = await apiGet(`${SESSION_URL}/api/sessions/user-profile/${encodeURIComponent(username)}`);
    return { success: true, user: res.user as PublicUserProfile };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to fetch user stats" };
  }
}

export async function fetchUserSessionHistorybyUsernameAction(
  username: string,
  page = 1,
  limit = 20,
): Promise<
  | {
      success: true;
      history: PublicSessionHistoryItem[];
      pagination: ResponsePagination;
    }
  | { success: false; error: string }
> {
  try {
    const res = await apiGet(
      `${SESSION_URL}/api/sessions/user-profile/${encodeURIComponent(username)}/history?page=${page}&limit=${limit}`,
    );
    return {
      success: true,
      history: res.sessions as PublicSessionHistoryItem[],
      pagination: res.pagination as ResponsePagination,
    };
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to fetch user session history" };
  }
}