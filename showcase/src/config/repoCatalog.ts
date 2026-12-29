export interface RepoEntry { repo: string; category: string; url: string }

const GROUPS: ReadonlyArray<readonly [category: string, repos: string]> = [
  ["Local AI", "ollama/ollama open-webui/open-webui Mintplex-Labs/anything-llm ggml-org/llama.cpp JanHQ/jan gptme/gptme nomic-ai/gpt4all mudler/LocalAI lutzroeder/netron unslothai/unsloth"],
  ["AI Studio", "openai/whisper SYSTRAN/faster-whisper ggml-org/whisper.cpp m-bain/whisperX Comfy-Org/ComfyUI invoke-ai/InvokeAI upscayl/upscayl xinntao/Real-ESRGAN Wan-Video/Wan2.1 Lightricks/LTX-Video"],
  ["Design & 3D", "penpot/penpot excalidraw/excalidraw jgraph/drawio blender/blender KDE/krita darktable-org/darktable KDE/kdenlive mifi/lossless-cut obsproject/obs-studio HandBrake/HandBrake"],
  ["Sites & CMS", "withastro/astro vercel/next.js gohugoio/hugo TryGhost/Ghost strapi/strapi payloadcms/payload medusajs/medusa saleor/saleor WordPress/WordPress vuejs/vitepress"],
  ["Office & Docs", "invoiceninja/invoiceninja akaunting/akaunting kimai/kimai makeplane/plane toeverything/AFFiNE AppFlowy-IO/AppFlowy laurent22/joplin nextcloud/server Stirling-Tools/Stirling-PDF documenso/documenso"],
  ["Sales & Support", "twentyhq/twenty chatwoot/chatwoot calcom/cal.diy formbricks/formbricks heyform/heyform mautic/mautic knadh/listmonk zammad/zammad frappe/erpnext odoo/odoo"],
  ["Automation", "n8n-io/n8n activepieces/activepieces node-red/node-red windmill-labs/windmill huginn/huginn nocodb/nocodb Appsmithorg/appsmith ToolJet/ToolJet Kestra-io/kestra automatisch/automatisch"],
  ["Developer AI", "Aider-AI/aider continuedev/continue cline/cline google-gemini/gemini-cli openai/codex anomalyco/opencode OpenHands/OpenHands langgenius/dify FlowiseAI/Flowise langflow-ai/langflow"],
  ["Analytics & BI", "umami-software/umami plausible/analytics PostHog/posthog matomo-org/matomo metabase/metabase apache/superset grafana/grafana duckdb/duckdb Evidence-dev/evidence getredash/redash"],
  ["Hosting & BaaS", "coollabsio/coolify Dokploy/dokploy louislam/uptime-kuma gethomepage/homepage caddyserver/caddy restic/restic supabase/supabase pocketbase/pocketbase appwrite/appwrite syncthing/syncthing"],
];

export const REPOS: readonly RepoEntry[] = GROUPS.flatMap(([category, repos]) =>
  repos.split(" ").map((repo) => ({ repo, category, url: `https://github.com/${repo}` })),
);
