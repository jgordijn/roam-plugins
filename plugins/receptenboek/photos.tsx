import { useAction } from "@earendil-works/pi-roam/v1/web";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ImageData, PhotoSource } from "./contract.ts";
import type { Kitchen } from "./web.tsx";
import s from "./book.module.css";

// Roam allows data: images, but not third-party image hosts. Keep the network
// payload binary and convert it only in the page.
function dataUrl({ mime, data }: ImageData) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([data.slice()], { type: mime }));
  });
}

type Load = (source: PhotoSource, signal: AbortSignal, refresh?: boolean) => Promise<string | null>;
const Loader = createContext<Load | null>(null);

// Share covers with the gallery while this book is open. No disk cache or
// global photo state: changing accounts unmounts the provider.
export function Photos({ kitchen, children }: { kitchen: Kitchen; children: ReactNode }) {
  const { overlap } = useAction(kitchen);
  const load = useMemo<Load>(() => {
    const images = new Map<string, string>();
    const waiting: Array<() => void> = [];
    let active = 0;
    return async (source, signal, refresh) => {
      const key = "id" in source ? source.id : source.url;
      if (active >= 3) await new Promise<void>((resolve) => waiting.push(resolve));
      else active++;
      try {
        if (signal.aborted) return null;
        const cached = images.get(key);
        if (cached && !refresh) return cached;
        const result = await overlap((ctx) => kitchen.photo(source, ctx));
        if (result.kind !== "done" || !result.value || signal.aborted) return null;
        const src = await dataUrl(result.value);
        images.set(key, src);
        images.set(result.value.url, src);
        while (images.size > 36) images.delete(images.keys().next().value!);
        return src;
      } finally {
        const next = waiting.shift();
        if (next) next();
        else active--;
      }
    };
  }, [kitchen, overlap]);
  return <Loader.Provider value={load}>{children}</Loader.Provider>;
}

// An overview may contain eighteen full-size images. Only load cards as they
// approach the visible part of the list, not on every search or filter change.
export function Cover({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const load = useContext(Loader)!;
  const [src, setSrc] = useState<string | null>();
  useEffect(() => {
    const stop = new AbortController();
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void load({ id }, stop.signal).then(setSrc, () => setSrc(null));
      },
      { rootMargin: "120px" },
    );
    observer.observe(ref.current!);
    return () => {
      stop.abort();
      observer.disconnect();
    };
  }, [id, load]);
  return (
    <span ref={ref} className={s.cover} aria-hidden="true">
      {src ? (
        <img src={src} alt="" decoding="async" onError={() => setSrc(null)} />
      ) : (
        <svg
          viewBox="0 0 120 90"
          stroke="currentColor"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        >
          <circle cx="60" cy="45" r="34" />
          <circle cx="60" cy="45" r="25" />
          <path d="M8 16v14q6 9 12 0V16m-6 0v58m95 0V16q-10 6-9 33h9" />
        </svg>
      )}
    </span>
  );
}

export function Picture({ url, alt }: { url: string; alt: string }) {
  const load = useContext(Loader)!;
  const [src, setSrc] = useState<string | null>();
  const [retry, setRetry] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const stop = new AbortController();
    setSrc(undefined);
    void load({ url }, stop.signal, retry > 0).then(
      (value) => {
        if (!stop.signal.aborted) setSrc(value);
      },
      () => {
        if (!stop.signal.aborted) setSrc(null);
      },
    );
    return () => stop.abort();
  }, [load, url, retry]);
  if (src === undefined) return <small role="status">Foto laden…</small>;
  if (!src) return <button onClick={() => setRetry((n) => n + 1)}>Foto opnieuw laden</button>;
  return (
    <>
      <button
        className={s.enlarge}
        aria-label="Foto vergroten"
        onClick={() => dialog.current?.showModal()}
      >
        <img src={src} alt={alt} onError={() => setSrc(null)} />
      </button>
      <dialog ref={dialog} className={s.zoom} aria-label={alt}>
        <button onClick={() => dialog.current?.close()}>Sluiten</button>
        <img src={src} alt={alt} />
      </dialog>
    </>
  );
}
