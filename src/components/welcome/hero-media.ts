import welcomeKyalamiVideo from "../../../welcomemedia/office_co_kyalami_timelapse_loop_v2.mp4";

export type WelcomeSlide = { src: string; alt: string };

export const WELCOME_HERO_VIDEO_PLAYBACK_RATE = 0.8;
export const WELCOME_HERO_CAPTION_INTERVAL_MS = 8500;

export function setWelcomeVideoPlaybackSpeed(video: HTMLVideoElement) {
  video.defaultPlaybackRate = WELCOME_HERO_VIDEO_PLAYBACK_RATE;
  video.playbackRate = WELCOME_HERO_VIDEO_PLAYBACK_RATE;
}

export const welcomeSlides: WelcomeSlide[] = [
  { src: welcomeKyalamiVideo, alt: "Office & Co Kyalami workspace video" },
];

export const heroCaptions = [
  "A considered place for your team to work.",
  "We make room for people who make room for others",
  "Spaces that Inspire",
] as const;
