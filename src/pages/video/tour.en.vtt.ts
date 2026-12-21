// The video's captions (WebVTT), built from the same cues as the voice-over and the transcript
// (src/data/video.ts). Served same-origin, so the <track> loads wherever the video file is hosted.
import { toVtt } from '../../data/video';

export const GET = () => new Response(toVtt(), { headers: { 'Content-Type': 'text/vtt; charset=utf-8' } });
