import type { ModelChannel, ModelGroup } from "@infinite-canvas/shared/channels";
import { create } from "zustand";
import { toast } from "sonner";
import { detectChannelModel } from "@workbench/lib/model-utils";
import { channels } from "@workbench/services/channels/runtime";
import { createModelGroup, defaultConfig, updateChannels, useConfigStore } from "@workbench/stores/use-config-store";
import { isTokenhubUrl, type Sub2ApiKey } from "./sub2api";
import { getSessionKeys, matchesHost } from "./session";
import { useUserStore, type UserSession } from "./use-user-store";

function findGroup(channel: ModelChannel, groupId: string, keys: Sub2ApiKey[]) {
    return channel.groups.find((group) => group.tokenhubGroupId === groupId)
        ?? channel.groups.find((group) => !group.tokenhubGroupId && keys.some((key) => key.key === group.apiKey));
}

async function synchronize(session: UserSession) {
    const keys = await getSessionKeys(session);
    const byGroup = new Map<string, Sub2ApiKey[]>();
    for (const key of keys) {
        if (!key.groupId) continue;
        const groupKeys = byGroup.get(key.groupId) ?? [];
        groupKeys.push(key);
        byGroup.set(key.groupId, groupKeys);
    }
    const currentChannels = () => useConfigStore.getState().config.channels;
    const initial = currentChannels().find((item) => isTokenhubUrl(item.baseUrl));
    const target = initial ?? defaultConfig.channels[0];
    const updates = new Map<string, { group: ModelGroup; models?: string[]; previousKey?: string }>();
    let failed = 0;
    for (const [groupId, candidates] of byGroup) {
        if (session.signal.aborted || !matchesHost(session)) return;
        const previous = findGroup(target, groupId, candidates);
        const key = candidates.find((item) => item.key === previous?.apiKey) ?? candidates[0];
        const group = createModelGroup({
            ...previous,
            id: previous?.id ?? `tokenhub-group-${groupId}`,
            tokenhubGroupId: groupId,
            name: key.groupName || `分组 ${groupId}`,
            apiKey: key.key,
            hasApiKey: true,
        });
        let models: string[] | undefined;
        try {
            models = await channels.listModels(target, group, key.platform === "gemini" ? "gemini" : "openai", session.signal);
        } catch {
            failed++;
        }
        updates.set(group.id, { group, models, previousKey: previous?.apiKey });
    }
    if (session.signal.aborted || !matchesHost(session)) return;
    const latest = currentChannels();
    const channel = latest.find((item) => item.id === target.id);
    if (initial && !channel) return;
    const groups: ModelGroup[] = [];
    for (const existing of channel?.groups ?? []) {
        if (updates.has(existing.id) || !existing.tokenhubGroupId) groups.push(existing);
    }
    for (const [id, { group, models, previousKey }] of updates) {
        const index = groups.findIndex((item) => item.id === id);
        const existing = groups[index];
        if (previousKey !== undefined && (!existing || existing.apiKey !== previousKey)) continue;
        const priorModels = existing?.models ?? group.models;
        const configured = new Map(priorModels.map((model) => [model.name, model]));
        group.models = models?.map((name) => configured.get(name) ?? detectChannelModel(name)) ?? priorModels;
        if (existing) groups[index] = group;
        else groups.push(group);
    }
    if (JSON.stringify(channel?.groups) !== JSON.stringify(groups)) {
        const next = { ...(channel ?? target), groups };
        await updateChannels(channel ? latest.map((item) => item.id === channel.id ? next : item) : [...latest, next]);
    }
    return { failed, groupCount: updates.size };
}

export const useTokenhubSyncState = create(() => ({ running: false, revision: 0 }));
let syncingSession: UserSession | undefined;

export async function refreshTokenhubChannels(manual = false) {
    const { session } = useUserStore.getState();
    if (!session || syncingSession === session) return;
    syncingSession = session;
    useTokenhubSyncState.setState({ running: true });
    try {
        const result = await synchronize(session);
        if (!result || session.signal.aborted) return;
        useTokenhubSyncState.setState((state) => ({ revision: state.revision + 1 }));
        if (result.failed) toast.warning(`${result.failed} 个分组暂时无法获取模型，已保留上次的模型配置。`);
        else if (manual) toast.success(`同步完成，当前账户有 ${result.groupCount} 个密钥分组。`);
    } catch {
        if (!session.signal.aborted) toast.warning("Tokenhub 渠道同步失败，请稍后点击「同步密钥」重试。");
    } finally {
        if (syncingSession === session) {
            syncingSession = undefined;
            useTokenhubSyncState.setState({ running: false });
        }
    }
}
