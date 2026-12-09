export const SUB2API_BASE_URL = "https://tokenhub.junly.top";
export const TOKENHUB_LOGIN_URL = `${SUB2API_BASE_URL}/login`;
export const TOKENHUB_ACCOUNT_URL = `${SUB2API_BASE_URL}/dashboard`;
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

    constructor(status: number, message = "Sub2API authentication failed") {
        super(message);
        this.name = "Sub2ApiAuthError";
        this.status = status;
    }
}

export function isTokenhubUrl(url: string) {
    return url.trim().replace(/\/+$/, "").toLowerCase() === SUB2API_BASE_URL.toLowerCase();
}

export async function getSub2ApiUser(token: string): Promise<Sub2ApiUser> {
    const data = await request("/api/v1/user/profile", token);
    if (!data || typeof data !== "object") throw new Error("Sub2API returned an invalid user");
    const user = data as Record<string, unknown>;
    const id = Number(user.id);
    if (!Number.isSafeInteger(id) || (typeof user.username !== "string" && typeof user.email !== "string")) throw new Error("Sub2API returned an invalid user");
    return {
        id,
        username: typeof user.username === "string" ? user.username.trim() : "",
        email: typeof user.email === "string" ? user.email.trim() : "",
        avatar_url: typeof user.avatar_url === "string" ? user.avatar_url.trim() : "",
        status: typeof user.status === "string" ? user.status : "",
    };
}

export async function getSub2ApiKeys(token: string, signal?: AbortSignal): Promise<Sub2ApiKey[]> {
    const keys: Sub2ApiKey[] = [];
    for (let page = 1; ; page++) {
        const data = await request(`/api/v1/keys?page=${page}`, token, signal);
        const pagination = data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : undefined;
        const items = Array.isArray(data) ? data : pagination?.items;
        if (!Array.isArray(items)) throw new Error("密钥列表格式不正确");
        for (const item of items) {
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

async function request(path: string, token: string, signal?: AbortSignal) {
    const response = await fetch(`${import.meta.env.DEV ? SUB2API_DEV_PROXY : SUB2API_BASE_URL}${path}`, {
        headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
            "Cache-Control": "no-store",
        },
        signal,
        cache: "no-store",
        credentials: "omit",
    });
    if (!response.ok) throw new Sub2ApiAuthError(response.status);
    let payload: unknown;
    try {
        payload = await response.json();
    } catch {
        throw new Error("Sub2API returned an invalid response");
    }
    if (!payload || typeof payload !== "object") return payload;
    const value = payload as Record<string, unknown>;
    if ("code" in value && value.code !== 0) throw new Sub2ApiAuthError(200, "Sub2API rejected the session");
    return "data" in value ? value.data : payload;
}
