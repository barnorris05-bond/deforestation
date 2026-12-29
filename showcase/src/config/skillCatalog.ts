export interface SkillEntry { id: string; slug: string; category: string }

const GROUPS: ReadonlyArray<readonly [category: string, firstId: number, slugs: string]> = [
  ["Core Kernel", 0, "pipeline-outbound-core"],
  ["Foundation", 1, "icp-from-won-deals full-tam-map lookalike-sub-verticals pain-qualified-segments local-tam-google-maps org-chart-qualifier ad-spend-qualifier"],
  ["Send & Convert", 8, "full-tam-cold-email tam-rotation cold-calling-five-lists reply-routing abm-at-scale film-it-for-you reply-triggered-live-demo"],
  ["3rd-Party Signal", 15, "new-funding new-leader-in-seat open-roles stack-switch competitor-complaints public-record-flags pre-show-warmup closed-lost-revival champion-moves"],
  ["Social Signal", 24, "competitor-post-engagers content-engagement brand-and-keyword-mentions competitor-page-followers"],
  ["1st-Party Signal", 28, "website-visitors newsletter-readers founder-connections lead-magnet-campaigns"],
];

export const SKILLS: readonly SkillEntry[] = GROUPS.flatMap(([category, firstId, slugs]) =>
  slugs.split(" ").map((slug, i) => ({ id: String(firstId + i).padStart(2, "0"), slug, category })),
);
