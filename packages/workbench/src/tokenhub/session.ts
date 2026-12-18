import { setStorageScope } from "@workbench/utils/storage-scope";
import { getSub2ApiKeys, getSub2ApiUser, Sub2ApiAuthError } from "./sub2api";
import { useUserStore, type UserSession } from "./use-user-store";

export const AUTH_INVALIDATED = "infinite-canvas:auth-invalidated";
type HostLogin = { token: string; userId?: number };
let storageUserId: number | undefined;

export function discardLegacyLogin() {
    const url = new URL(location.href);
    if (url.searchParams.has("token") || url.searchParams.has("user_id")) {
        url.searchParams.delete("token");
        url.searchParams.delete("user_id");
        history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }
    try {
        sessionStorage.removeItem("infinite-canvas:sub2api-session");
    } catch {
        // 当前登录只需要主站的 localStorage。
    }
}

export function readHostLogin(): HostLogin {
    let token: string | null;
    let raw: string | null;
    try {
        token = localStorage.getItem("auth_token");
        raw = localStorage.getItem("auth_user");
    } catch {
        throw new Sub2ApiAuthError(401, "请允许浏览器存储，并在 TokenHub 同源窗口中打开画布。");
    }
    if (!token?.trim()) throw new Sub2ApiAuthError(401, "请先登录 TokenHub，再打开无限画布。");

    let userId: number | undefined;
    try {
        const id = JSON.parse(raw || "null")?.id;
        if (id != null) userId = Number(id);
    } catch {
        // 主站用户缓存可缺省，最终身份由用户资料接口确认。
    }
    return { token, userId };
}

export function matchesHost(login: HostLogin) {
    try {
        const current = readHostLogin();
        return current.token === login.token && (current.userId === undefined || current.userId === login.userId);
    } catch {
        return false;
    }
}

export async function bootstrapSub2ApiSession(host: HostLogin, signal: AbortSignal) {
    const user = await getSub2ApiUser(host.token, signal);
    signal.throwIfAborted();
    const session: UserSession = { token: host.token, userId: user.id, signal };
    if ((host.userId !== undefined && host.userId !== user.id) || !matchesHost(session)) {
        throw new Sub2ApiAuthError(401, "登录身份不匹配，请返回 TokenHub 确认账号。");
    }
    if (["disabled", "banned", "deleted", "inactive"].includes((user.status || "").toLowerCase())) {
        throw new Sub2ApiAuthError(403, "当前账号已停用，请联系管理员。");
    }

    // 工作台在模块初始化时绑定数据库。换号时由入口先保存原账号的数据，再重新加载页面。
    if (storageUserId !== undefined && storageUserId !== user.id) return null;
    storageUserId = user.id;
    setStorageScope(`u${user.id}`);
    useUserStore.getState().setSession(session, user);
    return session;
}

export async function getSessionKeys(session: UserSession, signal?: AbortSignal) {
    const requestSignal = signal ? AbortSignal.any([signal, session.signal]) : session.signal;
    requestSignal.throwIfAborted();
    try {
        if (!matchesHost(session)) throw new Sub2ApiAuthError(401);
        const keys = await getSub2ApiKeys(session.token, session.userId, requestSignal);
        requestSignal.throwIfAborted();
        if (!matchesHost(session)) throw new Sub2ApiAuthError(401);
        return keys;
    } catch (error) {
        if (!requestSignal.aborted && error instanceof Sub2ApiAuthError && error.status === 401) {
            window.dispatchEvent(new Event(AUTH_INVALIDATED));
        }
        throw error;
    }
}
