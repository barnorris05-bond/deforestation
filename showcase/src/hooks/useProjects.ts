"use client";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { api, type Envelope } from "@/lib/apiClient";
import { keys } from "@/lib/queryKeys";

export interface ProjectDto {
  id: string;
  name: string;
  status: "discovery" | "build" | "verify" | "shipped";
  mode: number;
  theme: string;
  version: number;
  updatedAt: string;
}

type Pages = InfiniteData<Envelope<ProjectDto[]>, string>;

export function useProjects(q: string) {
  return useInfiniteQuery({
    queryKey: keys.projects(q),
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (pageParam) params.set("cursor", pageParam);
      return api<ProjectDto[]>(`projects?${params}`, { signal });
    },
    getNextPageParam: (last) => last.meta?.nextCursor ?? undefined,
  });
}

export function useMoveProject(q: string) {
  const client = useQueryClient();
  const key = keys.projects(q);
  return useMutation({
    mutationFn: ({ project, status }: { project: ProjectDto; status: ProjectDto["status"] }) =>
      api<ProjectDto>(`projects/${project.id}`, { method: "PATCH", json: { status, version: project.version } }),
    onMutate: async ({ project, status }) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<Pages>(key);
      client.setQueryData<Pages>(key, (old) =>
        old && {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            data: page.data.map((p) => (p.id === project.id ? { ...p, status } : p)),
          })),
        },
      );
      return { previous };
    },
    onError: (_error, _vars, context) => client.setQueryData(key, context?.previous),
    onSettled: () => client.invalidateQueries({ queryKey: keys.allProjects }),
  });
}
