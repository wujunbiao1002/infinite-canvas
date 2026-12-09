import type { CallScript } from "@infinite-canvas/shared/models";
import { createCallScriptSource } from "./template.js";

export const tokenhubGrokVideo: CallScript = {
    id: "tokenhub-grok-video",
    name: "TokenHub Grok协议视频",
    description: "通过 TokenHub 创建文生视频或单图视频任务；完成后使用渠道凭据下载 MP4。",
    capability: "video",
    logo: "/icons/grok.svg",
    invertInDark: true,
    source: createCallScriptSource("video", String.raw`const { taskId, utils } = params;
const generations = '/videos/generations';

// 每次查询只读取一次状态；由画布决定何时再次调用 main。
if (taskId != null) {
    const id = String(taskId).trim();
    if (!id) {
        throw new Error('查询视频任务时缺少有效的任务 ID');
    }

    const encodedId = encodeURIComponent(id);
    const response = await utils.http.get((generations) + "/" + (encodedId), {
        responseType: 'json',
    });
    const task = response?.data ?? response;
    const status = String(task?.status ?? '')
        .trim()
        .toLowerCase();
    const failed = ['failed', 'error', 'expired', 'cancelled', 'canceled'];
    const completed = ['done', 'completed', 'succeeded', 'success'];

    if (task?.error || failed.includes(status)) {
        const reason = task?.error?.message
            || task?.fail_reason
            || task?.error
            || task?.message
            || "视频任务状态：" + (status);
        return {
            status: 'failed',
            error: typeof reason === 'string' ? reason : JSON.stringify(reason),
        };
    }
    if (!status) {
        throw new Error("查询任务 " + (id) + " 时，接口未返回任务状态");
    }
    if (!completed.includes(status)) {
        return { status: 'pending' };
    }

    // 内容端点需要 Bearer 鉴权，不能直接把端点地址当作播放链接。
    const download = await utils.http.get("/videos/" + (encodedId) + "/content", {
        responseType: 'blob',
    });
    const blob = download?.data ?? download;
    if (!(blob instanceof Blob) || blob.size < 12) {
        throw new Error("任务 " + (id) + " 已完成，但未下载到有效的视频文件");
    }
    const signature = await blob.slice(4, 8).text();
    if (signature !== 'ftyp') {
        throw new Error("任务 " + (id) + " 的下载内容不是 MP4");
    }
    const mp4 = blob.type === 'video/mp4'
        ? blob
        : blob.slice(0, blob.size, 'video/mp4');
    const url = await utils.toDataUrl(mp4);
    return {
        status: 'completed',
        result: { url },
    };
}

const {
    model,
    prompt,
    images = [],
    videos = [],
    audios = [],
    options = {},
} = params;
const {
    mode,
    seconds,
    size,
    resolution,
    ratio,
} = options;

const text = String(prompt ?? '').trim();
if (!text) {
    throw new Error('请填写视频描述');
}
if (videos.length || audios.length) {
    throw new Error('Muse Video 不支持参考视频或参考音频，请移除后重试');
}
if (images.length > 1) {
    throw new Error(mode === 'frames'
        ? 'Muse Video 只支持一张输入图，不能同时指定首帧和尾帧'
        : 'Muse Video 只支持一张参考图，请保留一张后重试');
}

const duration = Number(String(seconds ?? '').trim() || 10);
if (!Number.isInteger(duration) || duration < 1 || duration > 60) {
    throw new Error('视频时长必须是 1 至 60 之间的整数秒');
}
const requestedResolution = String(resolution ?? '').trim().toLowerCase();
const outputResolution = !requestedResolution || requestedResolution === 'auto'
    ? '720p'
    : requestedResolution;
if (!['480p', '720p', '1080p'].includes(outputResolution)) {
    throw new Error('Muse Video 的分辨率只支持 480p、720p 或 1080p');
}

// 插件没有生成音频或水印开关，不发送 generateAudio、watermark。
const body = {
    model: model?.trim() || 'muse-video',
    prompt: text,
    duration,
    resolution: outputResolution,
};

const aspect = String(ratio ?? '').trim() || String(size ?? '').trim();
if (aspect && aspect.toLowerCase() !== 'auto') {
    const match = /^(\d+)\s*[:x×]\s*(\d+)$/i.exec(aspect);
    const width = Number(match?.[1]);
    const height = Number(match?.[2]);
    if (
        !Number.isSafeInteger(width) || width < 1 ||
        !Number.isSafeInteger(height) || height < 1
    ) {
        throw new Error('视频比例或尺寸无效，请使用 16:9 或 1280x720 等格式');
    }
    let a = width;
    let b = height;
    while (b !== 0) {
        const remainder = a % b;
        a = b;
        b = remainder;
    }
    body.aspect_ratio = (width / a) + ":" + (height / a);
}

if (images.length === 1) {
    const image = await utils.toDataUrl(images[0]);
    if (!/^data:image\//i.test(image)) {
        throw new Error('参考素材未能转换为图片 data URL');
    }
    body.image = { url: image };
}

const response = await utils.http.post(generations, body, {
    headers: {
        'Content-Type': 'application/json',
    },
    responseType: 'json',
});
const task = response?.data ?? response;
const id = task?.task_id || task?.id;
if (task?.error || !id) {
    const reason = task?.error?.message
        || task?.error
        || task?.message
        || '接口未返回任务 ID';
    throw new Error("创建视频任务失败：" + (typeof reason === 'string' ? reason : JSON.stringify(reason)));
}
return { id: String(id) };`),
};
