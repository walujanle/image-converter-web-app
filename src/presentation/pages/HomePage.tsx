import { useEffect, useMemo, useState } from "react";
import { BatchActions } from "@/presentation/components/BatchActions";
import { ControlsPanel } from "@/presentation/components/ControlsPanel";
import { EngineInstallToast } from "@/presentation/components/EngineInstallToast";
import { ImageQueue } from "@/presentation/components/ImageQueue";
import { PresetManager } from "@/presentation/components/PresetManager";
import { SettingsModal } from "@/presentation/components/SettingsModal";
import { SimpleMode } from "@/presentation/components/SimpleMode";
import { ThemeToggle } from "@/presentation/components/ThemeToggle";
import {
  BookmarkIcon,
  SettingsIcon,
  SlidersIcon,
} from "@/presentation/components/ui/Icon";
import { Modal } from "@/presentation/components/ui/Modal";
import { useConverter } from "@/presentation/hooks/useConverter";
import { useEngineInstall } from "@/presentation/hooks/useEngineInstall";
import { usePresets } from "@/presentation/hooks/usePresets";
import { useConverterStore } from "@/presentation/store/converterStore";
export function HomePage() {
  const mode = useConverterStore((s) => s.mode);
  const simpleSettings = useConverterStore((s) => s.simpleSettings);
  const advancedSettings = useConverterStore((s) => s.advancedSettings);
  const simpleItems = useConverterStore((s) => s.simpleItems);
  const advancedItems = useConverterStore((s) => s.advancedItems);
  const simpleReferenceAspectRatio = useConverterStore(
    (s) => s.simpleReferenceAspectRatio,
  );
  const advancedReferenceAspectRatio = useConverterStore(
    (s) => s.advancedReferenceAspectRatio,
  );
  const isRunning = useConverterStore((s) => s.isRunning);
  const setMode = useConverterStore((s) => s.setMode);
  const setSettings = useConverterStore((s) => s.setSettings);
  const setCrop = useConverterStore((s) => s.setCrop);
  const resetSettings = useConverterStore((s) => s.resetSettings);
  const addItems = useConverterStore((s) => s.addItems);
  const removeItem = useConverterStore((s) => s.removeItem);
  const resetItem = useConverterStore((s) => s.resetItem);
  const resetFinishedItems = useConverterStore((s) => s.resetFinishedItems);
  const clearItems = useConverterStore((s) => s.clearItems);
  const refreshReferenceAspectRatio = useConverterStore(
    (s) => s.refreshReferenceAspectRatio,
  );
  const refreshOriginalDimensions = useConverterStore(
    (s) => s.refreshOriginalDimensions,
  );
  const selectedAdvancedItemId = useConverterStore(
    (s) => s.selectedAdvancedItemId,
  );
  const selectAdvancedItem = useConverterStore((s) => s.selectAdvancedItem);

  const settings = mode === "simple" ? simpleSettings : advancedSettings;
  const items = mode === "simple" ? simpleItems : advancedItems;
  const referenceAspectRatio =
    mode === "simple"
      ? simpleReferenceAspectRatio
      : advancedReferenceAspectRatio;
  const selectedItem =
    mode === "advanced"
      ? (advancedItems.find((i) => i.source.id === selectedAdvancedItemId) ??
        null)
      : null;

  const { runBatch, cancelBatch, warmupEngine } = useConverter();
  const engineInstallState = useEngineInstall(warmupEngine);
  const { presets, saveCurrent, apply, remove, exportAll, importFrom } =
    usePresets();

  const [isAppSettingsOpen, setIsAppSettingsOpen] = useState(false);
  const [isControlsModalOpen, setIsControlsModalOpen] = useState(false);
  const [isPresetsModalOpen, setIsPresetsModalOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const completedCount = useMemo(
    () => items.filter((i) => i.status === "done").length,
    [items],
  );

  useEffect(() => {
    if (items.length > 0) {
      refreshReferenceAspectRatio();
      refreshOriginalDimensions();
    }
  }, [items.length, refreshReferenceAspectRatio, refreshOriginalDimensions]);

  useEffect(() => {
    if (mode === "advanced" && selectedAdvancedItemId && items.length > 0) {
      refreshReferenceAspectRatio();
    }
  }, [mode, selectedAdvancedItemId, items.length, refreshReferenceAspectRatio]);

  useEffect(() => {
    if (
      completedCount > 0 &&
      completedCount === items.length &&
      items.length > 0
    ) {
      setStatusMessage(`All ${completedCount} images converted successfully`);
    } else if (completedCount > 0) {
      setStatusMessage(`${completedCount} of ${items.length} images converted`);
    } else {
      setStatusMessage("");
    }
  }, [completedCount, items.length]);

  return (
    <main className="mx-auto flex min-h-svh max-w-450 flex-col gap-6 p-3 sm:gap-8 sm:p-6 lg:p-8 xl:px-12">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>
      <EngineInstallToast state={engineInstallState} />

      <header className="rounded-3xl border border-white/80 bg-white/90 p-3 shadow-sm shadow-neutral-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-black/80 sm:p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-neutral-950 dark:text-neutral-50 sm:text-xl">
              Image Converter Web App
            </h1>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400 sm:text-sm">
              Client-side batch conversion. Your files are never uploaded.
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 lg:justify-end">
            <div className="grid min-w-40 grid-cols-2 rounded-2xl border border-border bg-neutral-100 p-1 dark:border-border-dark dark:bg-neutral-950">
              <button
                type="button"
                onClick={() => setMode("simple")}
                aria-pressed={mode === "simple"}
                className={`min-h-10 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  mode === "simple"
                    ? "bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-neutral-50"
                    : "text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100"
                }`}
              >
                Simple
              </button>
              <button
                type="button"
                onClick={() => setMode("advanced")}
                aria-pressed={mode === "advanced"}
                className={`min-h-10 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  mode === "advanced"
                    ? "bg-white text-neutral-950 shadow-sm dark:bg-neutral-800 dark:text-neutral-50"
                    : "text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100"
                }`}
              >
                Advanced
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAppSettingsOpen(true)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-neutral-100"
                aria-label="App Settings"
                title="App Settings"
              >
                <SettingsIcon />
              </button>
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      {mode === "advanced" && (
        <div className="flex flex-col gap-4 md:hidden">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setIsControlsModalOpen(true)}
              className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border border-white/80 bg-white/90 p-3 shadow-sm dark:border-white/10 dark:bg-neutral-950"
            >
              <SlidersIcon className="text-accent" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                Settings
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIsPresetsModalOpen(true)}
              className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border border-white/80 bg-white/90 p-3 shadow-sm dark:border-white/10 dark:bg-neutral-950"
            >
              <BookmarkIcon className="text-accent" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                Presets
              </span>
            </button>
          </div>
          <ImageQueue
            items={items}
            selectedId={selectedAdvancedItemId}
            showSelect={mode === "advanced"}
            onSelect={selectAdvancedItem}
            onRemoveItem={removeItem}
            onResetItem={resetItem}
            onAddItems={addItems}
            onClear={clearItems}
          />
          <BatchActions
            items={items}
            settings={settings}
            isRunning={isRunning}
            onStart={runBatch}
            onCancel={cancelBatch}
            onResetFinished={resetFinishedItems}
          />
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {statusMessage}
        </div>
      )}

      <section
        id="main-content"
        tabIndex={-1}
        aria-label="Workspace"
        className={`grid grid-cols-1 gap-5 sm:gap-6 ${mode === "simple" ? "xl:grid-cols-3" : "hidden md:grid md:grid-cols-2 lg:grid-cols-[minmax(300px,0.9fr)_minmax(360px,1.25fr)_minmax(300px,0.9fr)]"}`}
      >
        {mode === "simple" ? (
          <div className="w-full xl:col-span-3">
            <SimpleMode
              settings={settings}
              items={items}
              isRunning={isRunning}
              onSettingsChange={setSettings}
              onConvert={runBatch}
              onCancel={cancelBatch}
              onRemoveItem={removeItem}
              onResetItem={resetItem}
              onResetFinished={resetFinishedItems}
              onAddItems={addItems}
            />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4 md:order-2 lg:order-1">
              <div className="flex flex-col gap-4 lg:hidden">
                <ImageQueue
                  items={items}
                  selectedId={selectedAdvancedItemId}
                  showSelect={mode === "advanced"}
                  onSelect={selectAdvancedItem}
                  onRemoveItem={removeItem}
                  onResetItem={resetItem}
                  onAddItems={addItems}
                  onClear={clearItems}
                />
                <BatchActions
                  items={items}
                  settings={settings}
                  isRunning={isRunning}
                  onStart={runBatch}
                  onCancel={cancelBatch}
                  onResetFinished={resetFinishedItems}
                />
              </div>
              <div className="hidden lg:flex flex-col gap-4">
                <ControlsPanel
                  settings={settings}
                  onChange={setSettings}
                  onChangeCrop={setCrop}
                  onReset={resetSettings}
                  referenceAspectRatio={referenceAspectRatio}
                  selectedItem={selectedItem}
                />
              </div>
            </div>

            <div className="order-2 hidden flex-col gap-4 lg:flex">
              <ImageQueue
                items={items}
                selectedId={selectedAdvancedItemId}
                showSelect={mode === "advanced"}
                onSelect={selectAdvancedItem}
                onRemoveItem={removeItem}
                onResetItem={resetItem}
                onAddItems={addItems}
                onClear={clearItems}
              />
              <BatchActions
                items={items}
                settings={settings}
                isRunning={isRunning}
                onStart={runBatch}
                onCancel={cancelBatch}
                onResetFinished={resetFinishedItems}
              />
            </div>

            <div className="flex flex-col gap-4 md:order-1 lg:order-3">
              <div className="hidden flex-col gap-4 md:flex lg:hidden">
                <ControlsPanel
                  settings={settings}
                  onChange={setSettings}
                  onChangeCrop={setCrop}
                  onReset={resetSettings}
                  referenceAspectRatio={referenceAspectRatio}
                  selectedItem={selectedItem}
                />
                <PresetManager
                  presets={presets}
                  onSave={saveCurrent}
                  onApply={apply}
                  onRemove={remove}
                  onExport={exportAll}
                  onImport={importFrom}
                />
              </div>
              <div className="hidden flex-col gap-4 lg:flex">
                <PresetManager
                  presets={presets}
                  onSave={saveCurrent}
                  onApply={apply}
                  onRemove={remove}
                  onExport={exportAll}
                  onImport={importFrom}
                />
              </div>
            </div>
          </>
        )}
      </section>

      <footer className="pb-4 text-center text-xs text-neutral-500 dark:text-neutral-500">
        All image processing happens locally in your browser. Your files are
        never uploaded.
      </footer>

      <SettingsModal
        isOpen={isAppSettingsOpen}
        onClose={() => setIsAppSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
      />

      <Modal
        isOpen={isControlsModalOpen}
        onClose={() => setIsControlsModalOpen(false)}
        title="Conversion Settings"
      >
        <ControlsPanel
          settings={settings}
          onChange={setSettings}
          onChangeCrop={setCrop}
          onReset={resetSettings}
          referenceAspectRatio={referenceAspectRatio}
          selectedItem={selectedItem}
          isEmbedded={true}
        />
      </Modal>

      <Modal
        isOpen={isPresetsModalOpen}
        onClose={() => setIsPresetsModalOpen(false)}
        title="Manage Presets"
      >
        <PresetManager
          presets={presets}
          onSave={saveCurrent}
          onApply={apply}
          onRemove={remove}
          onExport={exportAll}
          onImport={importFrom}
          isEmbedded={true}
        />
      </Modal>
    </main>
  );
}
