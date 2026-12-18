import { Button } from "@infinite-canvas/plugin-sdk/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@infinite-canvas/plugin-sdk/ui/select";
import { useEffect, useState } from "react";
import { getSessionKeys } from "@workbench/tokenhub/session";
import type { Sub2ApiKey } from "@workbench/tokenhub/sub2api";
import { useUserStore } from "@workbench/tokenhub/use-user-store";
import { useTokenhubSyncState } from "@workbench/tokenhub/channel-sync";
import styles from "./app-config-modal.module.css";

export function TokenhubKeySelect({ id, groupId, apiKey, onSelect }: { groupId?: string; id: string; apiKey?: string; onSelect: (key: string) => void }) {
    const session = useUserStore((state) => state.session);
    const [keys, setKeys] = useState<Sub2ApiKey[]>([]);
    const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
    const syncRevision = useTokenhubSyncState((state) => state.revision);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        if (!session) return;
        const controller = new AbortController();
        setStatus("loading");
        setKeys([]);
        getSessionKeys(session, controller.signal).then((items) => {
            if (controller.signal.aborted) return;
            setKeys(groupId ? items.filter((item) => item.groupId === groupId) : items);
            setStatus("ready");
        }).catch(() => {
            if (!controller.signal.aborted) setStatus("error");
        });
        return () => controller.abort();
    }, [session, groupId, revision, syncRevision]);

    const selectedId = keys.find((item) => item.key === apiKey)?.id ?? "";
    let placeholder = apiKey ? "已保存的密钥不在列表中" : "选择账户 API Key";
    if (status === "loading") placeholder = "正在读取账户密钥…";
    else if (status === "error") placeholder = "读取账户密钥失败";
    else if (!keys.length) placeholder = "账户暂无可用密钥";
    return <div className="flex min-w-0 items-center gap-2">
        <Select value={selectedId} disabled={status !== "ready" || !keys.length} onValueChange={(value) => {
            const key = keys.find((item) => item.id === value);
            if (key) onSelect(key.key);
        }}>
            <SelectTrigger id={id} className={styles.channelSelect}><SelectValue placeholder={placeholder} /></SelectTrigger>
            <SelectContent>{keys.map((item) => <SelectItem key={item.id} value={item.id}>{item.name || "未命名密钥"}（#{item.id}）</SelectItem>)}</SelectContent>
        </Select>
        {status === "error" && <Button type="button" variant="ghost" size="xs" onClick={() => setRevision((current) => current + 1)}>重试</Button>}
    </div>;
}
