import { createRoot } from "react-dom/client";
import "@infinite-canvas/workbench/styles/app.css";
import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import { AUTH_INVALIDATED, bootstrapSub2ApiSession, discardLegacyLogin, matchesHost, readHostLogin } from "@infinite-canvas/workbench/tokenhub/session";
import { Sub2ApiAuthError, TOKENHUB_LOGIN_URL } from "@infinite-canvas/workbench/tokenhub/sub2api";
import { useUserStore } from "@infinite-canvas/workbench/tokenhub/use-user-store";

const root = createRoot(document.getElementById("root")!);
let controller: AbortController | undefined;
let login: ReturnType<typeof readHostLogin> | undefined;
let workbench: ReturnType<typeof loadWorkbench> | undefined;

// 存储模块只能在主站验证通过且用户范围已设置后加载。同账号刷新令牌时复用已初始化的工作台。
async function loadWorkbench() {
    const { startBrowser } = await import("@infinite-canvas/workbench/startup/browser");
    await startBrowser();
    return import("./bootstrap");
}

function lock() {
    controller?.abort();
    useUserStore.setState({ session: null, user: null });
}

function showError(message: string, retry: () => void) {
    lock();
    root.render(
        <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
            <h1 className="text-lg font-semibold">无限画布</h1>
            <p role="alert" className="text-sm text-muted-foreground">{message}</p>
            <div className="flex items-center gap-3">
                <Button variant="outline" onClick={retry}>重试</Button>
                <Button asChild><a href={TOKENHUB_LOGIN_URL} target="_top" rel="noreferrer">前往 TokenHub 登录</a></Button>
            </div>
        </main>,
    );
}

async function start() {
    lock();
    controller = new AbortController();
    const { signal } = controller;
    root.render(<div role="status" className="grid min-h-dvh place-items-center bg-background text-sm text-muted-foreground">正在验证登录状态…</div>);
    login = undefined;
    try {
        login = readHostLogin();
        const session = await bootstrapSub2ApiSession(login, signal);
        if (signal.aborted) return;
        if (!session) {
            try {
                const previous = await workbench;
                await previous?.flushUserData();
            } catch {
                if (!signal.aborted) showError("保存原账号的数据失败，请检查浏览器存储空间后重试。", start);
                return;
            }
            if (!signal.aborted) location.reload();
            return;
        }
        login = session;
    } catch (error) {
        if (!signal.aborted) showError(error instanceof Sub2ApiAuthError ? error.message : "无法验证 TokenHub 账号，请检查网络后重试。", start);
        return;
    }

    try {
        workbench ??= loadWorkbench();
        const { Workbench, refreshTokenhubChannels } = await workbench;
        if (signal.aborted) return;
        if (!matchesHost(login)) return void start();
        void refreshTokenhubChannels();
        root.render(<Workbench />);
    } catch {
        if (!signal.aborted) showError("暂时无法打开画布。请确认浏览器允许保存网站数据，然后重试。", () => location.reload());
    }
}

function checkHost() {
    if (!login || !matchesHost(login)) void start();
}

discardLegacyLogin();
window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === "auth_user" || event.key === "auth_token") checkHost();
});
window.addEventListener("focus", checkHost);
window.addEventListener("pageshow", checkHost);
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkHost();
});
window.addEventListener(AUTH_INVALIDATED, () => {
    if (login && matchesHost(login)) showError("登录已失效，请重新登录 TokenHub。", start);
    else void start();
});
void start();
