import { useEffect, useEffectEvent, useRef, useState } from "react";
import { named } from "../../../usage/events";
import { PauseVideoIcon, PlayVideoIcon } from "../../ui/icons";
import drawingMp4 from "./drawing.mp4";
import drawing from "./drawing.webp";

async function fetchVideo(signal: AbortSignal): Promise<string> {
  const response = await fetch(drawingMp4, { signal });
  // A file that is gone after a deploy is answered with the page and a 200, as every unknown
  // address is.
  const isVideo = response.headers.get("Content-Type")?.startsWith("video/") === true;
  if (!response.ok || !isVideo) throw new Error(`the video answered ${response.status}`);
  return URL.createObjectURL(await response.blob());
}

// A play being drawn in Edit, over the picture of that play drawn. The picture is what the page
// loads, and all a visitor sees who asked for less motion, until they press Play. The video plays
// while it is in view, from the start of a loop the visitor can stop.
export function DrawingVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  // The file, once something asked for it. It is fetched whole and played from memory: Safari
  // asks a server for a video in ranges of bytes and plays nothing when it is answered with the
  // whole file, which is how the Worker's static assets answer through the relay ("The public
  // address" in docs/design.md).
  const fileRef = useRef<Promise<string> | null>(null);
  // Ends the request for it when the page is left for another.
  const leavingRef = useRef<AbortController | null>(null);
  // Whether the video is meant to play now. The file can arrive after the page was scrolled on.
  const isWantedRef = useRef(false);
  const isStoppedByVisitorRef = useRef(false);

  const play = async () => {
    isWantedRef.current = true;
    const video = videoRef.current;
    const leaving = leavingRef.current;
    if (video === null || leaving === null) return;
    try {
      if (fileRef.current === null) {
        const asked = fetchVideo(leaving.signal);
        fileRef.current = asked;
        // Not kept when it fails, so that Play asks for it again.
        void asked.catch(() => {
          if (fileRef.current === asked) fileRef.current = null;
        });
      }
      const file = await fileRef.current;
      if (!isWantedRef.current) return;
      if (video.src === "") video.src = file;
      await video.play();
    } catch {
      // The picture stays, which shows what the video ends on: in a browser built without H.264,
      // and in one that keeps a video from starting by itself, where Play is left to the visitor.
    }
  };

  const pause = () => {
    isWantedRef.current = false;
    videoRef.current?.pause();
  };

  const onViewChange = useEffectEvent((isInView: boolean) => {
    if (!isInView) {
      pause();
      return;
    }
    const asksForLessMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!asksForLessMotion && !isStoppedByVisitorRef.current) void play();
  });

  useEffect(() => {
    const video = videoRef.current;
    if (video === null) return;
    const leaving = new AbortController();
    leavingRef.current = leaving;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (entry !== undefined) onViewChange(entry.isIntersecting);
      },
      { threshold: 0.5 },
    );
    observer.observe(video);
    return () => {
      observer.disconnect();
      isWantedRef.current = false;
      leaving.abort();
      void fileRef.current?.then(
        (file) => URL.revokeObjectURL(file),
        () => {},
      );
      fileRef.current = null;
    };
  }, []);

  const toggle = () => {
    isStoppedByVisitorRef.current = isPlaying;
    if (isPlaying) pause();
    else void play();
  };

  return (
    <div className="landing-picture landing-video">
      <img
        src={drawing}
        alt="A pass play on the field in Edit: a dig at 12 yards over a hook at 5, the blocks, and the defense across from them"
        width={924}
        height={520}
        loading="lazy"
      />
      {/* The picture's text speaks for both, and the video has no sound to caption. It has no
          controls of its own, so it is not a stop of the keyboard. */}
      <video
        ref={videoRef}
        aria-hidden="true"
        tabIndex={-1}
        muted
        loop
        playsInline
        preload="none"
        // "play" comes when playing is asked for, before a frame of the file is known to show.
        onPlaying={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />
      <button
        type="button"
        className="button button-small landing-video-toggle"
        aria-label={isPlaying ? "Pause the video" : "Play the video"}
        onClick={toggle}
        {...named(isPlaying ? "landing_video_pause" : "landing_video_play")}
      >
        {isPlaying ? <PauseVideoIcon /> : <PlayVideoIcon />}
      </button>
    </div>
  );
}
