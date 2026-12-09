import { normalizeLocalProxyUrl, useConfigStore } from "@workbench/stores/use-config-store";
import type { NetworkAdapter } from "./runtime";
import { SUB2API_BASE_URL, SUB2API_DEV_PROXY } from "@workbench/tokenhub/sub2api";

export function createBrowserNetwork(): NetworkAdapter {
    return {
        kind: "browser",
        url(url, mode) {
            // 开发模式把 Tokenhub 请求转到本地代理，生产环境直接访问。
            if (import.meta.env.DEV && /^https:\/\//i.test(url) && URL.canParse(url)) {
                const target = new URL(url);
                if (target.origin === SUB2API_BASE_URL) return `${SUB2API_DEV_PROXY}${target.pathname}${target.search}`;
            }
            const { proxyEnabled, proxyUrl } = useConfigStore.getState().config;
            if (!proxyEnabled || !/^https?:\/\//i.test(url)) return url;
            const base = normalizeLocalProxyUrl(proxyUrl);
            if (!base || url.startsWith(`${base}/`)) return url;
            return mode === "sync" ? `${base}/_sync/${encodeURIComponent(url)}` : `${base}/${url}`;
        },
    };
}
