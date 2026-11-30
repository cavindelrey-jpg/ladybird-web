export function LessonVideoPlayer({ url }: { url: string }) {
  return (
    <video controls className="aspect-video w-full rounded-2xl bg-black" src={url}>
      Your browser does not support video playback.
    </video>
  );
}
