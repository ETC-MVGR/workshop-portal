import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  GitBranch,
  HardDrive,
  Loader2,
  Package,
  RefreshCw,
  Rocket,
  X,
} from "lucide-react";

interface CatalogApp {
  id: string;
  name: string;
  description: string;
  version: string;
  platform: string;
  category: string;
  url?: string | null;
  extract?: boolean;
  builtin?: boolean;
}

interface CatalogRepo {
  id: string;
  name: string;
  description: string;
  url: string;
  branch: string;
}

interface Catalog {
  version: string;
  updatedAt: string;
  apps: CatalogApp[];
  repos: CatalogRepo[];
}

interface WorkspaceFileItem {
  name: string;
  isDir: boolean;
  sizeBytes: number;
  path: string;
}

interface LabStoreModalProps {
  onClose: () => void;
  onLaunchAntigravity: () => void;
}

type TabKey = "catalog" | "github" | "workspace";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function LabStoreModal({
  onClose,
  onLaunchAntigravity,
}: LabStoreModalProps) {
  const [tab, setTab] = useState<TabKey>("catalog");
  const [platform, setPlatform] = useState<string>("windows-x64");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [files, setFiles] = useState<WorkspaceFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [repoUrl, setRepoUrl] = useState("");
  const [repoBranch, setRepoBranch] = useState("main");
  const [customName, setCustomName] = useState("");
  const [extractZip, setExtractZip] = useState(true);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [plat, cat] = await Promise.all([
        invoke<string>("get_platform_id"),
        invoke<Catalog>("fetch_lab_catalog", { url: null }),
      ]);
      setPlatform(plat);
      setCatalog(cat);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFiles = useCallback(async () => {
    try {
      const items = await invoke<WorkspaceFileItem[]>("list_workspace_files");
      setFiles(items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    void loadFiles();
  }, [loadCatalog, loadFiles]);

  const handleDownload = async (
    id: string,
    url: string,
    name?: string,
    branch?: string,
    extract = true
  ) => {
    setDownloadingId(id);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const msg = await invoke<string>("download_github_to_workspace", {
        url,
        name: name?.trim() || null,
        branch: branch?.trim() || "main",
        extract,
      });
      setStatusMsg(msg);
      await loadFiles();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenFolder = async () => {
    try {
      await invoke("open_workspace_folder");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const visibleApps =
    catalog?.apps.filter(
      (a) => a.platform === "all" || a.platform === platform
    ) ?? [];

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-x-0 top-6 bottom-16 z-30 mx-auto flex max-w-3xl flex-col overflow-hidden rounded-[32px] border border-white/80 bg-[#eef3fa]/92 text-[#0f172a] shadow-[0_28px_64px_rgba(30,58,95,0.22),inset_2px_2px_3px_rgba(255,255,255,0.95)] backdrop-blur-2xl"
    >
      {/* Clay Header */}
      <div className="flex items-center justify-between border-b border-white/70 bg-gradient-to-r from-[#f8fbff] to-[#ebf1fa] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6b7cff] to-[#4655e5] text-white shadow-[0_8px_18px_rgba(70,85,229,0.32),inset_1.5px_1.5px_2px_rgba(255,255,255,0.45)]">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-extrabold tracking-tight">
                Lab Store &amp; GitHub Loader
              </h2>
              <span className="rounded-full bg-[#e3ecfa] px-2.5 py-0.5 text-[10px] font-bold text-[#3b4fe4] shadow-[inset_2px_2px_4px_rgba(30,58,95,0.08),inset_-2px_-2px_4px_rgba(255,255,255,0.9)]">
                {platform}
              </span>
            </div>
            <p className="text-[11px] font-medium text-[#64748b]">
              Downloads stay inside your isolated session workspace and wipe on lock.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Lab Store"
          className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#f4f7fc] text-[#475569] shadow-[4px_5px_10px_rgba(30,58,95,0.1),-3px_-3px_8px_rgba(255,255,255,0.95)] transition active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Segmented Clay Tabs */}
      <div className="flex items-center justify-between gap-2 px-6 pt-4">
        <div className="flex items-center gap-1.5 rounded-2xl bg-[#dfe7f3] p-1.5 shadow-[inset_3px_3px_7px_rgba(30,58,95,0.12),inset_-3px_-3px_7px_rgba(255,255,255,0.9)]">
          {(
            [
              { id: "catalog", label: "Catalog Apps", icon: Package },
              { id: "github", label: "GitHub Download", icon: GitBranch },
              {
                id: "workspace",
                label: `Workspace (${files.length})`,
                icon: HardDrive,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === "workspace") void loadFiles();
                }}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-[#fafcff] text-[#3b4fe4] shadow-[4px_5px_10px_rgba(30,58,95,0.12),-2px_-2px_6px_rgba(255,255,255,0.95)]"
                    : "text-[#5b6980] hover:text-[#0f172a]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            void loadCatalog();
            void loadFiles();
          }}
          className="flex h-9 items-center gap-1.5 rounded-xl bg-[#f4f7fc] px-3 text-xs font-bold text-[#475569] shadow-[4px_5px_10px_rgba(30,58,95,0.09),-3px_-3px_8px_rgba(255,255,255,0.95)] transition active:scale-95"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Status / Error Banner */}
      {(statusMsg || errorMsg) && (
        <div className="px-6 pt-3">
          <div
            className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold shadow-[inset_2px_2px_5px_rgba(30,58,95,0.08),inset_-2px_-2px_5px_rgba(255,255,255,0.9)] ${
              errorMsg
                ? "bg-[#fef2f2] text-[#b91c1c]"
                : "bg-[#ecfdf5] text-[#047857]"
            }`}
          >
            {errorMsg ? (
              <span>{errorMsg}</span>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{statusMsg}</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {tab === "catalog" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {visibleApps.map((app) => (
              <div
                key={app.id}
                className="flex flex-col justify-between rounded-[24px] border border-white/85 bg-gradient-to-br from-[#fbfdff] to-[#e9eff8] p-4 shadow-[8px_10px_22px_rgba(30,58,95,0.1),-6px_-6px_16px_rgba(255,255,255,0.95),inset_1.5px_1.5px_2px_rgba(255,255,255,0.9)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c8cff] to-[#4f5be8] text-white shadow-[0_6px_14px_rgba(79,91,232,0.28)]">
                      {app.builtin ? (
                        <Rocket className="h-5 w-5" />
                      ) : (
                        <GitBranch className="h-5 w-5" />
                      )}
                    </div>
                    <span className="rounded-full bg-[#e3eaf5] px-2.5 py-0.5 text-[10px] font-bold text-[#475569]">
                      {app.category || "Tool"}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-extrabold text-[#0f172a]">
                    {app.name}
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed font-medium text-[#64748b]">
                    {app.description}
                  </p>
                </div>

                <div className="mt-4">
                  {app.builtin ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onLaunchAntigravity();
                      }}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#4f5be8] to-[#3b4fe4] text-xs font-bold text-white shadow-[0_8px_18px_rgba(59,79,228,0.28)] transition active:scale-95"
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      <span>Launch Now</span>
                    </button>
                  ) : app.url ? (
                    <button
                      type="button"
                      disabled={downloadingId !== null}
                      onClick={() =>
                        void handleDownload(
                          app.id,
                          app.url!,
                          undefined,
                          "main",
                          app.extract ?? true
                        )
                      }
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-2xl bg-[#f4f7fc] text-xs font-bold text-[#3b4fe4] shadow-[4px_6px_12px_rgba(30,58,95,0.1),-3px_-3px_8px_rgba(255,255,255,0.95)] transition active:scale-95 disabled:opacity-50"
                    >
                      {downloadingId === app.id ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Downloading...</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          <span>Pull from GitHub</span>
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "github" && (
          <div className="flex flex-col gap-4">
            <div className="rounded-[26px] border border-white/85 bg-gradient-to-br from-[#fbfdff] to-[#e9eff8] p-5 shadow-[8px_10px_22px_rgba(30,58,95,0.1),-6px_-6px_16px_rgba(255,255,255,0.95)]">
              <h3 className="text-sm font-extrabold text-[#0f172a]">
                Download Directly from GitHub
              </h3>
              <p className="mt-1 text-[11px] font-medium text-[#64748b]">
                Paste any public GitHub repo URL (e.g.{" "}
                <code className="rounded bg-white/80 px-1 py-0.5 text-[#3b4fe4]">
                  https://github.com/owner/repo
                </code>
                ) or a direct HTTPS `.zip` / file URL.
              </p>

              <div className="mt-4 flex flex-col gap-3">
                <input
                  type="url"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/ETC-MVGR/starter-repo"
                  className="h-11 w-full rounded-2xl bg-[#dfe7f3] px-4 text-xs font-medium text-[#0f172a] shadow-[inset_3px_3px_7px_rgba(30,58,95,0.12),inset_-3px_-3px_7px_rgba(255,255,255,0.9)] outline-none"
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={repoBranch}
                    onChange={(e) => setRepoBranch(e.target.value)}
                    placeholder="Branch (default: main)"
                    className="h-10 w-full rounded-2xl bg-[#dfe7f3] px-3.5 text-xs font-medium text-[#0f172a] shadow-[inset_3px_3px_7px_rgba(30,58,95,0.12),inset_-3px_-3px_7px_rgba(255,255,255,0.9)] outline-none"
                  />
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Optional folder/file name"
                    className="h-10 w-full rounded-2xl bg-[#dfe7f3] px-3.5 text-xs font-medium text-[#0f172a] shadow-[inset_3px_3px_7px_rgba(30,58,95,0.12),inset_-3px_-3px_7px_rgba(255,255,255,0.9)] outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#475569]">
                  <input
                    type="checkbox"
                    checked={extractZip}
                    onChange={(e) => setExtractZip(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#3b4fe4]"
                  />
                  <span>Automatically extract .zip archives into workspace</span>
                </label>

                <button
                  type="button"
                  disabled={!repoUrl.trim() || downloadingId !== null}
                  onClick={() =>
                    void handleDownload(
                      "custom-github",
                      repoUrl,
                      customName,
                      repoBranch,
                      extractZip
                    )
                  }
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#4f5be8] to-[#3b4fe4] text-xs font-bold text-white shadow-[0_8px_18px_rgba(59,79,228,0.28)] transition active:scale-95 disabled:opacity-45"
                >
                  {downloadingId === "custom-github" ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Downloading from GitHub...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      <span>Download into Workspace</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {catalog && catalog.repos.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748b]">
                  Quick Workshop Repos
                </span>
                {catalog.repos.map((repo) => (
                  <div
                    key={repo.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/80 bg-[#f6f9fe] px-4 py-3 shadow-[5px_6px_14px_rgba(30,58,95,0.08),-4px_-4px_10px_rgba(255,255,255,0.95)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-[#0f172a]">
                        {repo.name}
                      </div>
                      <div className="truncate text-[11px] text-[#64748b]">
                        {repo.url}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingId !== null}
                      onClick={() =>
                        void handleDownload(
                          repo.id,
                          repo.url,
                          undefined,
                          repo.branch,
                          true
                        )
                      }
                      className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#e7eef9] px-3 py-2 text-[11px] font-bold text-[#3b4fe4] transition active:scale-95 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Pull</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "workspace" && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748b]">
                Isolated Session Workspace Files
              </span>
              <button
                type="button"
                onClick={() => void handleOpenFolder()}
                className="flex items-center gap-1.5 rounded-xl bg-[#f4f7fc] px-3 py-1.5 text-[11px] font-bold text-[#3b4fe4] shadow-[4px_5px_10px_rgba(30,58,95,0.09),-3px_-3px_8px_rgba(255,255,255,0.95)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open Folder</span>
              </button>
            </div>

            {files.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[26px] bg-[#dfe7f3]/70 py-12 text-center shadow-[inset_3px_3px_8px_rgba(30,58,95,0.1),inset_-3px_-3px_8px_rgba(255,255,255,0.85)]">
                <FolderOpen className="mb-2 h-8 w-8 text-[#64748b]" />
                <p className="text-xs font-bold text-[#475569]">
                  No downloaded files yet
                </p>
                <p className="mt-1 text-[11px] text-[#64748b]">
                  Use the GitHub Download tab to pull starter repos right here.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {files.map((item) => (
                  <div
                    key={item.path}
                    className="flex items-center justify-between rounded-2xl border border-white/80 bg-[#f6f9fe] px-4 py-2.5 shadow-[4px_5px_12px_rgba(30,58,95,0.08),-3px_-3px_8px_rgba(255,255,255,0.95)]"
                  >
                    <div className="flex items-center gap-2.5">
                      <FolderOpen
                        className={`h-4 w-4 ${
                          item.isDir ? "text-[#d97706]" : "text-[#3b4fe4]"
                        }`}
                      />
                      <span className="text-xs font-bold text-[#0f172a]">
                        {item.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-[#64748b]">
                      {item.isDir ? "Folder" : formatBytes(item.sizeBytes)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
