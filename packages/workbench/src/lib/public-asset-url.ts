/** 共享脚本元数据使用站点根路径，只有工作台知道实际部署目录。 */
export function publicAssetUrl(url: string) {
    return url.startsWith("/icons/") || url.startsWith("/sponsors/")
        ? `${import.meta.env.BASE_URL}${url.slice(1)}`
        : url;
}
