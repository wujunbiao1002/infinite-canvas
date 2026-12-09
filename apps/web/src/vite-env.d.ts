/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Tokenhub（Sub2API）服务地址，用于登录校验、拉取密钥和默认渠道。 */
    /** 没有有效登录时跳转的 Tokenhub 登录页。 */
    readonly VITE_ANALYTICS_GA4_ID?: string;
    readonly VITE_ANALYTICS_BAIDU_ID?: string;
}
