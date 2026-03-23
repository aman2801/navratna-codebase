/**
 * Navratna Admin — Centralized Axios API Client
 * Handles base URL, auth token injection, and 401 refresh with queue.
 */
import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// Inject stored Bearer token on every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('navratna_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─── Response Interceptor: 401 → Refresh Token ─────────────────────────────
let isRefreshing = false;
let refreshQueue: Array<(token: string) => void> = [];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Don't intercept non-401, auth endpoints, or already-retried requests
    const url = originalRequest?.url ?? '';
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/refresh');
    if (error.response?.status !== 401 || isAuthEndpoint || originalRequest._retry) {
      return Promise.reject(error);
    }

    // Queue concurrent 401s while a refresh is in progress
    if (isRefreshing) {
      return new Promise((resolve) => {
        refreshQueue.push((token: string) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          resolve(api(originalRequest));
        });
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshToken = localStorage.getItem('navratna_refresh_token');
      if (!refreshToken) throw new Error('No refresh token');

      // Use raw axios to avoid triggering our own interceptors
      const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refreshToken });

      localStorage.setItem('navratna_token', data.accessToken);
      localStorage.setItem('navratna_refresh_token', data.refreshToken);

      // Resolve queued requests with new token
      refreshQueue.forEach((cb) => cb(data.accessToken));
      refreshQueue = [];

      originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
      return api(originalRequest);
    } catch {
      // Refresh failed — clear everything, redirect to login
      localStorage.removeItem('navratna_token');
      localStorage.removeItem('navratna_refresh_token');
      localStorage.removeItem('navratna_user');
      refreshQueue = [];
      window.location.href = '/login';
      return Promise.reject(error);
    } finally {
      isRefreshing = false;
    }
  }
);
