"use client";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEventStream } from "@/hooks/useEventStream";
import { api } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";
import { useAppStore } from "@/state/appStore";

interface Summary { openAlerts: number; activeRuns: number; tier1Signals: number }

export function LiveBadges() {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: keys.telemetry("7d"),
    queryFn: async ({ signal }) => (await api<Summary>("overview/telemetry?range=7d", { signal })).data,
    refetchInterval: 60_000,
  });

  useEventStream("alerts", () => {
    void client.invalidateQueries({ queryKey: ["overview"] });
    void client.invalidateQueries({ queryKey: ["signals"] });
  });

  useEffect(() => {
    if (!data) return;
    const { setBadge } = useAppStore.getState();
    setBadge("openAlerts", data.openAlerts);
    setBadge("activeRuns", data.activeRuns);
    setBadge("tier1Signals", data.tier1Signals);
  }, [data]);

  return null;
}
