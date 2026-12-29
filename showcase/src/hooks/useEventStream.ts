"use client";
import { useEffect, useRef, useState } from "react";

export interface StreamEvent { id: string; type: string; payload: Record<string, unknown>; ts: string }

export function useEventStream(channel: string | null, onEvent: (event: StreamEvent) => void) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!channel) return;
    const source = new EventSource(`/api/stream?channel=${encodeURIComponent(channel)}`);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (message) => {
      try {
        const parsed = JSON.parse(message.data) as { type?: unknown; payload?: unknown; ts?: unknown };
        if (typeof parsed.type !== "string") return;
        handler.current({
          id: message.lastEventId,
          type: parsed.type,
          payload: typeof parsed.payload === "object" && parsed.payload !== null ? (parsed.payload as Record<string, unknown>) : {},
          ts: typeof parsed.ts === "string" ? parsed.ts : new Date().toISOString(),
        });
      } catch {
        // Ignore malformed stream frames.
      }
    };
    return () => source.close();
  }, [channel]);

  return connected;
}
