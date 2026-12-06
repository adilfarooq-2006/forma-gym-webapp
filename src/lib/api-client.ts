import type { ApiResponse, DbEngine } from "@/types/gym";

export interface ApiClientOptions extends RequestInit {
  skipAuthRedirect?: boolean;
}

async function requestJson<T>(
  url: string,
  engine: DbEngine,
  options: ApiClientOptions = {}
): Promise<ApiResponse<T>> {
  const { skipAuthRedirect, headers, ...init } = options;

  try {
    const response = await fetch(url, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
    });

    const contentType = response.headers.get("content-type") ?? "";
    const parsed = contentType.includes("application/json")
      ? ((await response.json()) as ApiResponse<T>)
      : null;

    if (
      response.status === 401 &&
      !skipAuthRedirect &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new Event("gym-auth-unauthorized"));
    }

    if (parsed && typeof parsed.success === "boolean") {
      return parsed;
    }

    return {
      success: response.ok,
      engine,
      error: response.ok
        ? undefined
        : {
            code: `HTTP_${response.status}`,
            message: response.statusText || "Unexpected server response.",
          },
    };
  } catch (error) {
    return {
      success: false,
      engine,
      error: {
        code: "NETWORK_ERROR",
        message:
          error instanceof Error
            ? error.message
            : "Unable to reach the server.",
      },
    };
  }
}

export async function apiClient<T>(
  engine: DbEngine,
  path: string,
  options: ApiClientOptions = {}
): Promise<ApiResponse<T>> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return requestJson<T>(`/api/${engine}${normalizedPath}`, engine, options);
}

export async function authApi<T>(
  path: string,
  engine: DbEngine = "sql",
  options: ApiClientOptions = {}
): Promise<ApiResponse<T>> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return requestJson<T>(`/api/auth${normalizedPath}`, engine, options);
}
