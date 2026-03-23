/**
 * Navratna — Visits API Service
 */
import { api } from './api';
import { useAuthStore } from '../store';
import type { Visit, VisitPhoto } from '../types';

export interface CreateVisitPayload {
  id?: string;
  salonId: string;
  status: 'in_progress' | 'completed';
  gpsCoords: string;
  gpsAccuracy?: number;
  notes?: string;
  startTime?: string;
  endTime?: string;
  date: string;
}

export interface DailyPlan {
  progress: { date: string; target: number; done: number; left: number };
  pendingSalons: Array<{ salonId: string; salonName: string; address: string; status: string; visitId: string | null }>;
}

export const visitsApi = {
  /** Create or update a visit record */
  createOrUpdate: (payload: CreateVisitPayload): Promise<{ data: Visit }> =>
    api.post('/visits', payload),

  /** Get today's visits */
  getToday: (): Promise<{ data: Visit[] }> =>
    api.get('/visits'),

  /** Get visit history with optional pagination */
  getHistory: (params?: { limit?: number; offset?: number; date?: string }): Promise<{ data: Visit[] }> =>
    api.get('/visits/history', { params }),

  /** Get a single visit by ID */
  getById: (id: string): Promise<{ data: Visit }> =>
    api.get(`/visits/${id}`),

  /** Get today's daily plan and assigned salons */
  getDailyPlan: (): Promise<{ data: DailyPlan }> =>
    api.get('/me/daily-plan'),

  /** Upload a single visit photo (multipart) */
  uploadPhoto: (
    visitId: string,
    photo: VisitPhoto,
    onProgress?: (pct: number) => void
  ): Promise<{ data: { id: string; uri: string } }> => {
    const formData = new FormData();
    formData.append('photo', {
      uri: photo.uri,
      type: 'image/jpeg',
      name: `${photo.photoType}_${Date.now()}.jpg`,
    } as any);
    formData.append('visitId', visitId);
    formData.append('type', photo.photoType);
    formData.append('gpsCoords', `${photo.gpsLat},${photo.gpsLng}`);
    formData.append('geoTagged', 'true');
    formData.append('timestamp', photo.capturedAt);
    formData.append('deviceId', photo.deviceId);
    formData.append('gpsAccuracy', String(photo.gpsAccuracy));
    formData.append('userId', useAuthStore.getState().user?.id ?? '');

    return api.post('/visits/photos/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      },
    });
  },
};
