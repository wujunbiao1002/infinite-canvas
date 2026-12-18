import React from "react";
import { useCanvasStore } from "@workbench/stores/canvas/use-canvas-store";
import { useAgentChatStore } from "@workbench/stores/use-agent-chat-store";
import { channelWrites } from "@workbench/stores/use-config-store";
import { workspaceConfigWrites } from "@workbench/stores/use-workspace-config-store";
import { RouterProvider } from "react-router-dom";

import { AppProviders } from "@infinite-canvas/workbench/components/layout/app-providers";
import { registerTokenhubAccountActions } from "@infinite-canvas/workbench/components/layout/tokenhub-account-actions";

import { initAnalytics } from "@/lib/analytics";
import { router } from "./router";

import { NavigationContext } from "@infinite-canvas/workbench/constant/navigation-tools";
import { navigationTools } from "./navigation";

export { refreshTokenhubChannels } from "@infinite-canvas/workbench/tokenhub/channel-sync";

registerTokenhubAccountActions();
initAnalytics();
document.body.style.fontFamily = '"SF Pro Display","SF Pro Text","PingFang SC","Microsoft YaHei","Helvetica Neue",sans-serif';

export function flushUserData() {
    return Promise.all([
        useCanvasStore.getState().flush(),
        useAgentChatStore.getState().flush(),
        channelWrites.flush(),
        workspaceConfigWrites.flush(),
    ]);
}

export function Workbench() {
    return (
        <React.StrictMode>
            <NavigationContext.Provider value={navigationTools}>
                <AppProviders>
                    <RouterProvider router={router} />
                </AppProviders>
            </NavigationContext.Provider>
        </React.StrictMode>
    );
}
