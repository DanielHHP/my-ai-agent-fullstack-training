import axios from 'axios';
import type { CatalogWarning } from '@pi-trace-visual/shared';

export interface ApiErrorInfo {
  code: string;
  message: string;
  requestId?: string;
}

export interface ApiEnvelope<T> {
  data: T;
  meta?: {
    requestId?: string;
    generatedAt?: string;
    catalogWarnings?: CatalogWarning[];
  };
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId: string;
  };
}

export const apiClient = axios.create({
  baseURL: '/api/v1',
  timeout: 15_000,
  headers: {
    Accept: 'application/json'
  }
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(error)
);

export function toApiError(
  error: unknown,
  fallbackCode = 'REQUEST_FAILED',
  fallbackMessage = '本地轨迹服务请求失败。'
): ApiErrorInfo {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;
    if (
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      payload.error &&
      typeof payload.error.code === 'string' &&
      typeof payload.error.message === 'string'
    ) {
      return {
        code: payload.error.code,
        message: payload.error.message,
        requestId:
          typeof payload.error.requestId === 'string'
            ? payload.error.requestId
            : undefined
      };
    }

    if (!error.response) {
      return {
        code: 'NETWORK_ERROR',
        message: '无法连接本地轨迹服务，请确认服务已启动。'
      };
    }
  }

  return {
    code: fallbackCode,
    message: fallbackMessage
  };
}
