"use client";

import { useEffect, useRef } from "react";

/** Upload хийсэн mp4-д зориулсан ImageKit adaptive stream: https://imagekit.io/docs/adaptive-bitrate-streaming */
const hlsUrl = (src: string) => `${src}/ik-master.m3u8?tr=sr-240_360_480_720_1080`;

/** Media Source байвал hls.js-ээр, үгүй бол native-ээр (хуучин iOS) тоглуулж, алдаа гарвал анхны mp4 руу шилжинэ. */
export function HlsVideo({ src, ...props }: { src: string } & React.ComponentProps<"video">) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current!;
    const fallback = () => {
      video.src = src;
    };

    let hls: import("hls.js").default | undefined;
    let cancelled = false;
    // Native HLS байсан ч hls.js-ийг эхэлж хэрэглэнэ: native тоглуулагч хамгийн доод чанараас эхэлдэг,
    // 5 секундийн клип нэг segment тул дээшлэхгүй үлддэг.
    import("hls.js").then(({ default: Hls }) => {
      if (cancelled) return;
      if (!Hls.isSupported()) {
        video.addEventListener("error", fallback, { once: true });
        video.src = video.canPlayType("application/vnd.apple.mpegurl") ? hlsUrl(src) : src;
        return;
      }
      hls = new Hls({ capLevelToPlayerSize: true });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        hls?.destroy();
        fallback();
      });
      hls.loadSource(hlsUrl(src));
      hls.attachMedia(video);
    });
    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [src]);

  return <video ref={ref} poster={`${src}/ik-thumbnail.jpg`} {...props} />;
}
