export const SUB2API_BASE_URL = "https://tokenhub.junly.top";
export const TOKENHUB_LOGIN_URL = "/login";
export const TOKENHUB_ACCOUNT_URL = "/dashboard";
/** 本地开发经 Vite 代理访问 Tokenhub，避免跨域。 */
export const SUB2API_DEV_PROXY = "/sub2api-proxy";

export type Sub2ApiUser = {
    id: number;
    username: string;
    email: string;
    avatar_url?: string | null;
    status?: string | null;
};

export type Sub2ApiKey = {
    id: string;
    name: string;
    key: string;
    groupId?: string;
    groupName?: string;
    platform?: string;
};

export class Sub2ApiAuthError extends Error {
    readonly status: number;

    constructor(status: number, message = status === 401 ? "登录已失效，请重新登录 TokenHub。" : `TokenHub 请求失败（HTTP ${status}）。`) {
        super(message);
        this.name = "Sub2ApiAuthError";
        this.status = status;
    }
}

export function isTokenhubUrl(url: string) {
    return url.trim().replace(/\/+$/, "").toLowerCase() === SUB2API_BASE_URL.toLowerCase();
}

export async function getSub2ApiUser(token: string, signal: AbortSignal): Promise<Sub2ApiUser> {
    const data = await request("/api/v1/user/profile", token, signal);
    if (!data || typeof data !== "object") throw new Error("Sub2API returned an invalid user");
    const user = data as Record<string, unknown>;
    const id = typeof user.id === "string" && /^\d+$/.test(user.id) ? Number(user.id) : user.id;
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) throw new Sub2ApiAuthError(401, "用户接口未返回有效身份。");
    return {
        id,
        username: typeof user.username === "string" ? user.username.trim() : "",
        email: typeof user.email === "string" ? user.email.trim() : "",
        avatar_url: typeof user.avatar_url === "string" ? user.avatar_url.trim() : "",
        status: typeof user.status === "string" ? user.status : "",
    };
}

export async function getSub2ApiKeys(token: string, userId: number, signal: AbortSignal): Promise<Sub2ApiKey[]> {
    const keys: Sub2ApiKey[] = [];
    for (let page = 1; ; page++) {
        const data = await request(`/api/v1/keys?page=${page}`, token, signal);
        const pagination = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : undefined;
        const items = Array.isArray(data) ? data : pagination?.items;
        if (!Array.isArray(items)) throw new Error("密钥列表格式不正确");
        for (const item of items) {
            if (item?.user_id != null && String(item.user_id) !== String(userId)) continue;
            if (item && (typeof item.id === "number" || typeof item.id === "string") && typeof item.key === "string" && item.key.trim() && (!item.status || item.status === "active")) {
                const groupId = item.group_id ?? item.group?.id;
                keys.push({
                    id: String(item.id), name: typeof item.name === "string" ? item.name.trim() : "", key: item.key.trim(),
                    groupId: groupId == null ? undefined : String(groupId),
                    groupName: item.group?.name,
                    platform: item.group?.platform,
                });
            }
        }
        if (!pagination || !items.length || page !== Number(pagination.page)) return keys;
        const pages = Number(pagination.pages) || Math.ceil(Number(pagination.total) / Number(pagination.page_size || items.length));
        if (!(page < pages)) return keys;
    }
}

async function request(path: string, token: string, signal: AbortSignal) {
    const response = await fetch(`${import.meta.env.DEV ? SUB2API_DEV_PROXY : ""}${path}`, {
        headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            "Cache-Control": "no-store",
        },
        signal,
        cache: "no-store",
        credentials: "same-origin",
        redirect: "error",
        referrerPolicy: "no-referrer",
    });
    signal.throwIfAborted();
    if (!response.ok) throw new Sub2ApiAuthError(response.status);
    let payload: unknown;
    try {
        payload = await response.json();
    } catch {
        throw new Error("Sub2API returned an invalid response");
    }
    if (!payload || typeof payload !== "object") return payload;
    const value = payload as Record<string, unknown>;
    if ("code" in value && value.code !== 0) throw new Sub2ApiAuthError(value.code === 401 ? 401 : 200, "TokenHub 拒绝了请求，请检查登录状态。");
    return "data" in value ? value.data : payload;
}
