import {normalizeApiAssetReference, resolveApiAssetUrl} from "@ielts/api-client";
import {supabase} from "./supabase";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8081/api/v1";
const MEDIA_FALLBACK_API_URL = import.meta.env.VITE_MEDIA_FALLBACK_API_URL?.replace(/\/$/, "");

async function send(path: string, options: RequestInit, accessToken?: string) {
  return fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? {Authorization: `Bearer ${accessToken}`} : {}),
      ...options.headers,
    },
  });
}

async function sendMultipart(path: string, options: RequestInit, accessToken?: string) {
  return fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(accessToken ? {Authorization: `Bearer ${accessToken}`} : {}),
      ...options.headers,
    },
  });
}

function responseError(response: Response, body: unknown) {
  const detail = typeof body === "object" && body !== null
    ? (body as {message?: string; detail?: string; error?: string}).message
      || (body as {detail?: string}).detail
      || (body as {error?: string}).error
    : undefined;
  const fallback = response.status === 401
    ? "Phiên đăng nhập không hợp lệ. Vui lòng đăng xuất và đăng nhập lại."
    : `Yêu cầu thất bại (HTTP ${response.status})`;
  return new Error(detail || fallback);
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const {data} = await supabase.auth.getSession();
  let response = await send(path, options, data.session?.access_token);

  // A token can become invalid after rotating the Supabase JWT signing key.
  // Refresh once and retry transparently before asking the user to sign in again.
  if (response.status === 401 && data.session) {
    const {data: refreshed, error} = await supabase.auth.refreshSession();
    if (!error && refreshed.session) {
      response = await send(path, options, refreshed.session.access_token);
    }
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw responseError(response, body);
  }

  return response.status === 204 ? undefined as T : response.json();
}

export async function apiUpload<T>(path: string, body: FormData, method = "POST"): Promise<T> {
  const {data} = await supabase.auth.getSession();
  let response = await sendMultipart(path, {method, body}, data.session?.access_token);
  if (response.status === 401 && data.session) {
    const {data: refreshed, error} = await supabase.auth.refreshSession();
    if (!error && refreshed.session) response = await sendMultipart(path, {method, body}, refreshed.session.access_token);
  }
  if (!response.ok) throw responseError(response, await response.json().catch(() => null));
  return response.status === 204 ? undefined as T : response.json();
}

export type ApiUploadTask<T> = { promise: Promise<T>; cancel: () => void };

/** Multipart upload with real progress and cancellation for direct canvas file drops. */
export function apiUploadWithProgress<T>(path: string, body: FormData, onProgress: (percent: number) => void, method = "POST"): ApiUploadTask<T> {
  const controller = new AbortController();
  const promise = (async () => {
    const {data} = await supabase.auth.getSession();
    if (controller.signal.aborted) throw new DOMException("Đã hủy tải ảnh.", "AbortError");
    return new Promise<T>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open(method, `${API_URL}${path}`);
      if (data.session?.access_token) request.setRequestHeader("Authorization", `Bearer ${data.session.access_token}`);
      request.upload.addEventListener("progress", event => {
        if (event.lengthComputable) onProgress(Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100))));
      });
      request.addEventListener("load", () => {
        const payload = request.responseText ? (() => { try { return JSON.parse(request.responseText); } catch { return request.responseText; } })() : undefined;
        if (request.status >= 200 && request.status < 300) { onProgress(100); resolve(payload as T); return; }
        reject(responseError(new Response(null, {status: request.status}), payload));
      });
      request.addEventListener("error", () => reject(new Error("Không thể kết nối máy chủ tải ảnh.")));
      request.addEventListener("abort", () => reject(new DOMException("Đã hủy tải ảnh.", "AbortError")));
      controller.signal.addEventListener("abort", () => request.abort(), {once: true});
      request.send(body);
    });
  })();
  return { promise, cancel: () => controller.abort() };
}

export async function apiBlob(path: string): Promise<Blob> {
  const {data} = await supabase.auth.getSession();
  let response = await sendMultipart(path, {method: "GET"}, data.session?.access_token);
  if (response.status === 401 && data.session) {
    const {data: refreshed, error} = await supabase.auth.refreshSession();
    if (!error && refreshed.session) response = await sendMultipart(path, {method: "GET"}, refreshed.session.access_token);
  }
  if (!response.ok) throw responseError(response, await response.json().catch(() => null));
  return response.blob();
}

export async function apiMediaUrl(path: string): Promise<string> {
  const reference = normalizeApiAssetReference(path, API_URL);
  if (/^https?:\/\//i.test(reference)) return reference;
  const signedPath = reference.replace(/\/content(?:\?.*)?$/, "/signed-url");
  if (signedPath !== reference) {
    try {
      const result = await apiFetch<{url: string}>(signedPath);
      if (result.url) return result.url;
    } catch {
      // Local storage and older backends still use the authenticated content endpoint.
    }
  }
  return URL.createObjectURL(await apiBlob(reference));
}

/** Fetch images as authenticated bytes when an R2 signed URL cannot be displayed. */
export async function apiImageUrl(path: string): Promise<string> {
  const reference = normalizeApiAssetReference(path, API_URL);
  if (/^https?:\/\//i.test(reference)) return reference;
  try {
    return URL.createObjectURL(await apiBlob(reference));
  } catch (primaryError) {
    if (!MEDIA_FALLBACK_API_URL
      || !/^\/admin\/library\/files\/[0-9a-f-]{36}\/content$/i.test(reference)) {
      throw primaryError;
    }
    const { data } = await supabase.auth.getSession();
    let response = await fetch(`${MEDIA_FALLBACK_API_URL}${reference}`, {
      headers: data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {},
    });
    if (response.status === 401 && data.session) {
      const { data: refreshed, error } = await supabase.auth.refreshSession();
      if (!error && refreshed.session) {
        response = await fetch(`${MEDIA_FALLBACK_API_URL}${reference}`, {
          headers: { Authorization: `Bearer ${refreshed.session.access_token}` },
        });
      }
    }
    if (!response.ok) throw primaryError;
    return URL.createObjectURL(await response.blob());
  }
}

export function apiAssetUrl(path: string) {
  return resolveApiAssetUrl(path, API_URL);
}

export function revokeMediaUrl(url: string) {
  if (url.startsWith("blob:")) URL.revokeObjectURL(url);
}
