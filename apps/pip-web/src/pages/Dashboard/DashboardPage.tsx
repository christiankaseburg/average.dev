import { useMemo, useState } from 'react';
import { getHostOS, type HostOS, type PipClient } from '@average.dev/pip-client';
import {
  Button,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
} from '@fluentui/react-components';
import { DismissRegular } from '@fluentui/react-icons';
import { AppSettingsView } from '../../components/AppSettings/AppSettingsView';
import { CropModal } from '../../components/CropModal/CropModal';
import { MonitorLayoutView } from '../../components/MonitorLayout/MonitorLayoutView';
import { OverlayControls } from '../../components/OverlayControls/OverlayControls';
import { SystemRequirementsView } from '../../components/SystemRequirements/SystemRequirementsView';
import { WindowPicker } from '../../components/WindowPicker/WindowPicker';
import { usePipState } from '../../state/usePipState';
import { DashboardHeader } from './DashboardHeader';
import { DashboardNavRail, type DashboardView } from './DashboardNavRail';
import { useDashboardPageStyles } from './DashboardPage.styles';
import { useCropEditorModal } from './useCropEditorModal';

export interface DashboardPageProps {
  client?: PipClient;
}

function resolveHostOS(platformOS: string | undefined): HostOS {
  if (platformOS === 'windows' || platformOS === 'darwin' || platformOS === 'linux') {
    return platformOS;
  }
  return getHostOS();
}

export function DashboardPage({ client }: DashboardPageProps) {
  const styles = useDashboardPageStyles();
  const [activeView, setActiveView] = useState<DashboardView>('dashboard');
  const {
    state,
    filteredWindows,
    refreshWindows,
    requestScreenCapturePermission,
    openScreenCaptureSettings,
    setSearchQuery,
    createPin,
    deletePin,
    focusPin,
    setHighlightedPin,
    clearSelection,
    setCardVisible,
    setOpacity,
    toggleClickThrough,
    snapToCorner,
    movePin,
    resizePin,
    capturePreview,
    setCropRegion,
    clearCropRegion,
    updateSettings,
    setPaddingGuideVisible,
    clearError,
  } = usePipState(client);

  const cropModal = useCropEditorModal({
    capturePreview,
    setCropRegion,
  });

  const pinnedCards = useMemo(
    () => state.pipState?.pinnedCards ?? [],
    [state.pipState?.pinnedCards],
  );
  const pinCountByWindowId = useMemo(() => {
    const counts = new Map<number, number>();
    for (const card of pinnedCards) {
      const windowId = card.targetWindow.windowId;
      counts.set(windowId, (counts.get(windowId) ?? 0) + 1);
    }
    return counts;
  }, [pinnedCards]);
  const cropTargetCard = useMemo(
    () => pinnedCards.find((card) => card.id === cropModal.targetPinId) ?? null,
    [cropModal.targetPinId, pinnedCards],
  );

  const hostOS = resolveHostOS(state.platformInfo?.os);
  const isClickThrough = state.pipState?.settings.clickThrough ?? false;
  const clickThroughHotkey = state.pipState?.settings.clickThroughHotkey ?? 'Alt+Shift+T';
  const isPlatformBlocked = state.platformInfo !== null && !state.platformInfo.isSupported;
  const needsCaptureConsent = Boolean(
    state.platformInfo &&
      state.platformInfo.isSupported &&
      state.platformInfo.requiresScreenCaptureConsent &&
      !state.platformInfo.hasScreenCaptureConsent,
  );

  if (isPlatformBlocked && state.platformInfo) {
    return (
      <div className={styles.shell}>
        <DashboardHeader
          pinnedCount={0}
          isClickThrough={false}
          clickThroughHotkey={clickThroughHotkey}
          hostOS={hostOS}
        />
        <SystemRequirementsView platformInfo={state.platformInfo} />
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <DashboardHeader
        pinnedCount={pinnedCards.length}
        isClickThrough={isClickThrough}
        clickThroughHotkey={clickThroughHotkey}
        hostOS={hostOS}
      />

      <div className={styles.workspaceRow}>
        <DashboardNavRail activeView={activeView} onViewChange={setActiveView} />

        <div className={styles.contentArea}>
          {needsCaptureConsent && (
            <MessageBar intent="warning" className={styles.permissionBar}>
              <MessageBarBody>
                <MessageBarTitle>Screen Recording permission required</MessageBarTitle>
                Grant Screen Recording access so PeekBox can list window titles and mirror live
                windows.
              </MessageBarBody>
              <MessageBarActions>
                <div className={styles.permissionActions}>
                  <Button
                    appearance="primary"
                    size="small"
                    onClick={() => {
                      void requestScreenCapturePermission();
                    }}
                  >
                    Grant Permission
                  </Button>
                  <Button
                    appearance="secondary"
                    size="small"
                    onClick={() => {
                      void openScreenCaptureSettings();
                    }}
                  >
                    Open System Settings
                  </Button>
                </div>
              </MessageBarActions>
            </MessageBar>
          )}

          {state.error && (
            <MessageBar intent="error" role="alert" className={styles.errorBar}>
              <MessageBarBody>{state.error}</MessageBarBody>
              <MessageBarActions
                containerAction={
                  <Button
                    appearance="transparent"
                    size="small"
                    icon={<DismissRegular />}
                    onClick={clearError}
                    aria-label="Dismiss error"
                  />
                }
              />
            </MessageBar>
          )}

          {activeView === 'dashboard' ? (
            <div className={styles.dashboardBody}>
              <main className={styles.mainFlex}>
                <div className={styles.leftPane}>
                  <WindowPicker
                    windows={filteredWindows}
                    pinCountByWindowId={pinCountByWindowId}
                    searchQuery={state.searchQuery}
                    isLoading={state.isLoading}
                    isRefreshing={state.isRefreshing}
                    onSearchChange={setSearchQuery}
                    onRefresh={() => {
                      void refreshWindows();
                    }}
                    onCreatePin={(windowId) => {
                      void createPin(windowId);
                    }}
                  />
                </div>

                <div className={styles.rightPane}>
                  <OverlayControls
                    pipState={state.pipState}
                    highlightedPinId={state.highlightedPinId}
                    onFocusPin={(pinId) => {
                      void focusPin(pinId);
                    }}
                    onHighlightPin={setHighlightedPin}
                    onSnapToCorner={(pinId, corner) => {
                      void snapToCorner(pinId, corner);
                    }}
                    onResizePin={(pinId, width, height) => resizePin(pinId, width, height)}
                    onSetCardVisible={(pinId, visible) => {
                      void setCardVisible(pinId, visible);
                    }}
                    onEditCrop={cropModal.openModal}
                    onClearCrop={(pinId) => {
                      void clearCropRegion(pinId);
                    }}
                    onDeletePin={(pinId) => {
                      void deletePin(pinId);
                    }}
                    onClearSelection={() => {
                      void clearSelection();
                    }}
                  />
                </div>
              </main>

              <MonitorLayoutView
                monitors={state.monitors}
                pinnedCards={pinnedCards}
                settings={state.pipState?.settings ?? null}
                hostOS={hostOS}
                supportsTitlebarExclusion={state.platformInfo?.supportsTitlebarExclusion ?? true}
                snapMarginPx={state.pipState?.settings.snapMarginPx ?? 16}
                snapEnabled={state.pipState?.settings.snapEnabled ?? true}
                focusedPinId={state.pipState?.focusedPinId ?? ''}
                highlightedPinId={state.highlightedPinId}
                onFocusPin={(pinId) => {
                  void focusPin(pinId);
                }}
                onHighlightPin={setHighlightedPin}
                onMovePin={(pinId, x, y, snap) => movePin(pinId, x, y, snap)}
                onSetOpacity={(opacity) => {
                  void setOpacity(opacity);
                }}
                onToggleClickThrough={() => {
                  void toggleClickThrough();
                }}
                onUpdateSettings={(patch) => {
                  void updateSettings(patch);
                }}
                onPaddingGuideVisibleChange={(visible) => {
                  void setPaddingGuideVisible(visible);
                }}
              />
            </div>
          ) : (
            <AppSettingsView
              settings={state.pipState?.settings ?? null}
              onUpdateSettings={(patch) => {
                void updateSettings(patch);
              }}
            />
          )}
        </div>
      </div>

      <CropModal
        isOpen={cropModal.isOpen}
        windowTitle={cropTargetCard?.targetWindow.title ?? ''}
        preview={cropModal.preview}
        initialCrop={cropTargetCard?.cropRegion ?? null}
        isCapturing={cropModal.isCapturing}
        onRefreshPreview={() => {
          void cropModal.refreshPreview();
        }}
        onApplyCrop={(crop) => {
          void cropModal.applyCrop(crop);
        }}
        onResetCrop={() => {
          if (cropModal.targetPinId !== null) {
            void clearCropRegion(cropModal.targetPinId);
          }
        }}
        onClose={cropModal.closeModal}
      />
    </div>
  );
}
