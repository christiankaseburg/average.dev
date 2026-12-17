import {
  CropRegion,
  MonitorInfo,
  OverlayRect,
  PinnedCard,
  PipSettings,
  PipState,
  PlatformInfo,
  RequirementStatus,
  WindowInfo,
  WindowPreview,
  type CropBox,
  type PipClient,
  type SettingsPatch,
  type SnapCorner,
} from '@average.dev/pip-client';

const DEFAULT_TEST_WINDOWS: WindowInfo[] = [
  new WindowInfo({
    windowId: 1048592,
    title: 'RuneLite - Zezima',
    processName: 'RuneLite.exe',
    executablePath: 'C:\\Games\\RuneLite\\RuneLite.exe',
    iconDataUrl: '',
    width: 1280,
    height: 760,
    isMinimized: false,
  }),
  new WindowInfo({
    windowId: 2097184,
    title: 'Discord - #raid-party',
    processName: 'Discord.exe',
    executablePath: 'C:\\Apps\\Discord\\Discord.exe',
    iconDataUrl: '',
    width: 1120,
    height: 720,
    isMinimized: false,
  }),
  new WindowInfo({
    windowId: 3145792,
    title: 'YouTube - Mozilla Firefox',
    processName: 'firefox.exe',
    executablePath: 'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
    iconDataUrl: '',
    width: 1440,
    height: 900,
    isMinimized: true,
  }),
];

const PLACEMENT_CORNERS: SnapCorner[] = ['top-right', 'bottom-right', 'bottom-left', 'top-left'];

const DEFAULT_TEST_MONITORS: MonitorInfo[] = [
  new MonitorInfo({
    deviceName: 'Display 1',
    bounds: new OverlayRect({ x: 0, y: 0, width: 1920, height: 1080 }),
    workArea: new OverlayRect({ x: 0, y: 0, width: 1920, height: 1040 }),
    isPrimary: true,
  }),
  new MonitorInfo({
    deviceName: 'Display 2',
    bounds: new OverlayRect({ x: -1920, y: 0, width: 1920, height: 1080 }),
    workArea: new OverlayRect({ x: -1920, y: 0, width: 1920, height: 1040 }),
    isPrimary: false,
  }),
];

function buildDefaultPlatformInfo(os: 'windows' | 'darwin' = 'windows'): PlatformInfo {
  if (os === 'darwin') {
    return new PlatformInfo({
      os: 'darwin',
      osVersion: 'macOS 14.6.1',
      isSupported: true,
      supportsTitlebarExclusion: false,
      supportsClickThrough: true,
      supportsGlobalHotkey: true,
      requiresScreenCaptureConsent: true,
      hasScreenCaptureConsent: true,
      requirements: [
        new RequirementStatus({
          id: 'os-version',
          title: 'macOS 14.0 (Sonoma) or later required',
          required: 'macOS 14.0+',
          current: 'macOS 14.6.1',
          satisfied: true,
          blocking: true,
        }),
      ],
    });
  }
  return new PlatformInfo({
    os: 'windows',
    osVersion: 'Windows 11 (Build 22631)',
    isSupported: true,
    supportsTitlebarExclusion: true,
    supportsClickThrough: true,
    supportsGlobalHotkey: true,
    requiresScreenCaptureConsent: false,
    hasScreenCaptureConsent: true,
    requirements: [
      new RequirementStatus({
        id: 'os-version',
        title: 'Windows 10 (1809) or later required',
        required: 'Windows 10 (Build 17763)+',
        current: 'Windows 11 (Build 22631)',
        satisfied: true,
        blocking: true,
      }),
    ],
  });
}

function buildTestPreviewDataUrl(win: WindowInfo): string {
  const safeTitle = win.title.replace(/[<>&"]/g, '');
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${win.width}" height="${win.height}" viewBox="0 0 ${win.width} ${win.height}">`,
    '<rect width="100%" height="100%" fill="#0f172a"/>',
    `<text x="24" y="34" fill="#e2e8f0" font-family="sans-serif" font-size="18">${safeTitle}</text>`,
    '</svg>',
  ].join('');
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function cloneState(state: PipState): PipState {
  return PipState.createFrom({
    pinnedCards: state.pinnedCards.map((card) => ({
      id: card.id,
      targetWindow: { ...card.targetWindow },
      cardVisible: card.cardVisible,
      activeCorner: card.activeCorner,
      cardRect: { ...card.cardRect },
      monitorName: card.monitorName,
      cropRegion: card.cropRegion ? { ...card.cropRegion } : null,
      sourceAspect: card.sourceAspect,
    })),
    focusedPinId: state.focusedPinId,
    settings: { ...state.settings },
  });
}

function clampOpacity(value: number): number {
  return Math.min(1, Math.max(0.15, value));
}

function normalizeCrop(crop: CropBox): CropRegion | null {
  const x = Math.min(0.95, Math.max(0, crop.x));
  const y = Math.min(0.95, Math.max(0, crop.y));
  const width = Math.min(1 - x, Math.max(0.05, crop.width));
  const height = Math.min(1 - y, Math.max(0.05, crop.height));
  if (x <= 0.005 && y <= 0.005 && width >= 0.995 && height >= 0.995) {
    return null;
  }
  return new CropRegion({ x, y, width, height });
}

function computeCornerRect(
  corner: string,
  width: number,
  height: number,
  margin: number,
): OverlayRect {
  const x = corner.includes('right') ? 1920 - width - margin : margin;
  const y = corner.includes('bottom') ? 1040 - height - margin : margin;
  return new OverlayRect({ x, y, width, height });
}

export interface TestPipClientOptions {
  os?: 'windows' | 'darwin';
  platformInfo?: PlatformInfo;
  windows?: WindowInfo[];
  overrides?: Partial<PipClient>;
}

/**
 * Creates a deterministic in-memory PipClient fake strictly for pip-web unit/integration specs.
 */
export function createTestPipClient(options: TestPipClientOptions = {}): PipClient {
  const windows = options.windows ?? DEFAULT_TEST_WINDOWS;
  let currentPlatformInfo = options.platformInfo ?? buildDefaultPlatformInfo(options.os ?? 'windows');
  const listeners = new Set<(state: PipState) => void>();
  let pinSeq = 0;

  let state = new PipState({
    pinnedCards: [],
    focusedPinId: '',
    settings: new PipSettings({
      opacity: 0.75,
      clickThrough: false,
      lockAspectRatio: true,
      excludeTitlebar: true,
      snapEnabled: true,
      snapMarginPx: 16,
      snapThresholdPx: 36,
      defaultWidthPx: 380,
      defaultCorner: 'top-right',
      clickThroughHotkey: 'Alt+Shift+T',
      startAtStartup: false,
    }),
  });

  const emit = (): PipState => {
    const snapshot = cloneState(state);
    listeners.forEach((listener) => listener(snapshot));
    return snapshot;
  };

  const baseClient: PipClient = {
    async getPlatformInfo(): Promise<PlatformInfo> {
      return PlatformInfo.createFrom(currentPlatformInfo);
    },

    async requestScreenCapturePermission(): Promise<PlatformInfo> {
      currentPlatformInfo = new PlatformInfo({
        ...currentPlatformInfo,
        hasScreenCaptureConsent: true,
      });
      return PlatformInfo.createFrom(currentPlatformInfo);
    },

    async openScreenCaptureSettings(): Promise<void> {
      return undefined;
    },

    async listWindows(): Promise<WindowInfo[]> {
      return windows.map((win) => WindowInfo.createFrom(win));
    },

    async listMonitors(): Promise<MonitorInfo[]> {
      return DEFAULT_TEST_MONITORS.map((mon) => MonitorInfo.createFrom(mon));
    },

    async getState(): Promise<PipState> {
      return cloneState(state);
    },

    async createPin(windowId: number): Promise<PipState> {
      const target = windows.find((win) => win.windowId === windowId);
      if (!target) {
        throw new Error(`Window ${windowId} not found`);
      }

      pinSeq += 1;
      const pinId = `pin-${pinSeq}`;
      const width = state.settings.defaultWidthPx;
      const ratio = target.height > 0 ? target.width / target.height : 16 / 9;
      const height = Math.round(width / ratio);
      const usedCorners = new Set(state.pinnedCards.map((card) => card.activeCorner));
      const ordered = [
        state.settings.defaultCorner as SnapCorner,
        ...PLACEMENT_CORNERS.filter((c) => c !== state.settings.defaultCorner),
      ];
      const corner = ordered.find((c) => !usedCorners.has(c)) ?? 'none';
      const rect = computeCornerRect(
        corner === 'none' ? state.settings.defaultCorner : corner,
        width,
        height,
        state.settings.snapMarginPx,
      );

      state = new PipState({
        ...state,
        focusedPinId: pinId,
        pinnedCards: [
          ...state.pinnedCards,
          new PinnedCard({
            id: pinId,
            targetWindow: WindowInfo.createFrom(target),
            cardVisible: true,
            activeCorner: corner,
            cardRect: rect,
            monitorName: 'Display 1',
            cropRegion: null,
            sourceAspect: ratio,
          }),
        ],
      });
      return emit();
    },

    async deletePin(pinId: string): Promise<PipState> {
      const nextCards = state.pinnedCards.filter((card) => card.id !== pinId);
      const nextFocus =
        state.focusedPinId === pinId ? (nextCards[0]?.id ?? '') : state.focusedPinId;
      state = new PipState({
        ...state,
        pinnedCards: nextCards,
        focusedPinId: nextFocus,
      });
      return emit();
    },

    async focusPin(pinId: string): Promise<PipState> {
      if (pinId !== '' && !state.pinnedCards.some((card) => card.id === pinId)) {
        throw new Error('No active window pinned to Picture-in-Picture');
      }
      state = new PipState({
        ...state,
        focusedPinId: pinId,
      });
      return emit();
    },

    async setHighlightedPin(): Promise<void> {
      return undefined;
    },

    async clearSelection(): Promise<PipState> {
      state = new PipState({
        ...state,
        pinnedCards: [],
        focusedPinId: '',
      });
      return emit();
    },

    async setCardVisible(pinId: string, visible: boolean): Promise<PipState> {
      state = new PipState({
        ...state,
        pinnedCards: state.pinnedCards.map((card) =>
          card.id === pinId ? { ...card, cardVisible: visible } : card,
        ),
      });
      return emit();
    },

    async setOpacity(opacity: number): Promise<PipState> {
      state = new PipState({
        ...state,
        settings: new PipSettings({
          ...state.settings,
          opacity: clampOpacity(opacity),
        }),
      });
      return emit();
    },

    async setClickThrough(enabled: boolean): Promise<PipState> {
      state = new PipState({
        ...state,
        settings: new PipSettings({
          ...state.settings,
          clickThrough: enabled,
        }),
      });
      return emit();
    },

    async toggleClickThrough(): Promise<PipState> {
      state = new PipState({
        ...state,
        settings: new PipSettings({
          ...state.settings,
          clickThrough: !state.settings.clickThrough,
        }),
      });
      return emit();
    },

    async snapToCorner(pinId: string, corner: SnapCorner): Promise<PipState> {
      if (corner === 'none') {
        return cloneState(state);
      }
      state = new PipState({
        ...state,
        focusedPinId: pinId,
        pinnedCards: state.pinnedCards.map((card) =>
          card.id === pinId
            ? {
                ...card,
                activeCorner: corner,
                cardRect: computeCornerRect(
                  corner,
                  card.cardRect.width,
                  card.cardRect.height,
                  state.settings.snapMarginPx,
                ),
              }
            : card,
        ),
        settings: new PipSettings({
          ...state.settings,
          defaultCorner: corner,
        }),
      });
      return emit();
    },

    async movePin(pinId: string, x: number, y: number, snap = true): Promise<PipState> {
      state = new PipState({
        ...state,
        pinnedCards: state.pinnedCards.map((card) =>
          card.id === pinId
            ? {
                ...card,
                activeCorner: snap ? 'none' : card.activeCorner,
                cardRect: new OverlayRect({
                  ...card.cardRect,
                  x,
                  y,
                }),
              }
            : card,
        ),
      });
      return emit();
    },

    async resizePin(pinId: string, width: number, height: number): Promise<PipState> {
      state = new PipState({
        ...state,
        pinnedCards: state.pinnedCards.map((card) => {
          if (card.id !== pinId) {
            return card;
          }
          const nextW = Math.max(160, Math.round(width));
          const aspect = card.sourceAspect > 0 ? card.sourceAspect : 16 / 9;
          const nextH = state.settings.lockAspectRatio
            ? Math.max(60, Math.round(nextW / aspect))
            : Math.max(60, Math.round(height));
          return {
            ...card,
            cardRect: new OverlayRect({
              ...card.cardRect,
              width: nextW,
              height: nextH,
            }),
          };
        }),
      });
      return emit();
    },

    async capturePreview(pinId: string): Promise<WindowPreview> {
      const card = state.pinnedCards.find((c) => c.id === pinId);
      if (!card) {
        throw new Error('No active window pinned to Picture-in-Picture');
      }
      return new WindowPreview({
        windowId: card.targetWindow.windowId,
        imageUrl: buildTestPreviewDataUrl(card.targetWindow),
        width: card.targetWindow.width,
        height: card.targetWindow.height,
      });
    },

    async setCropRegion(pinId: string, crop: CropBox): Promise<PipState> {
      state = new PipState({
        ...state,
        pinnedCards: state.pinnedCards.map((card) =>
          card.id === pinId ? { ...card, cropRegion: normalizeCrop(crop) } : card,
        ),
      });
      return emit();
    },

    async clearCropRegion(pinId: string): Promise<PipState> {
      state = new PipState({
        ...state,
        pinnedCards: state.pinnedCards.map((card) =>
          card.id === pinId ? { ...card, cropRegion: null } : card,
        ),
      });
      return emit();
    },

    async updateSettings(patch: Partial<SettingsPatch>): Promise<PipState> {
      const nextMargin = patch.snapMarginPx ?? state.settings.snapMarginPx;
      const nextCards = state.pinnedCards.map((card) => {
        if (card.activeCorner === 'none' || patch.snapMarginPx === undefined) {
          return card;
        }
        return {
          ...card,
          cardRect: computeCornerRect(
            card.activeCorner,
            card.cardRect.width,
            card.cardRect.height,
            nextMargin,
          ),
        };
      });

      state = new PipState({
        ...state,
        pinnedCards: nextCards,
        settings: new PipSettings({
          opacity:
            patch.opacity !== undefined && patch.opacity !== null
              ? clampOpacity(patch.opacity)
              : state.settings.opacity,
          clickThrough: patch.clickThrough ?? state.settings.clickThrough,
          lockAspectRatio: patch.lockAspectRatio ?? state.settings.lockAspectRatio,
          excludeTitlebar: patch.excludeTitlebar ?? state.settings.excludeTitlebar,
          snapEnabled: patch.snapEnabled ?? state.settings.snapEnabled,
          snapMarginPx: nextMargin,
          snapThresholdPx: patch.snapThresholdPx ?? state.settings.snapThresholdPx,
          defaultWidthPx: patch.defaultWidthPx ?? state.settings.defaultWidthPx,
          defaultCorner: patch.defaultCorner ?? state.settings.defaultCorner,
          clickThroughHotkey: patch.clickThroughHotkey ?? state.settings.clickThroughHotkey,
          startAtStartup: patch.startAtStartup ?? state.settings.startAtStartup,
        }),
      });
      return emit();
    },

    async setPaddingGuideVisible(): Promise<void> {
      return undefined;
    },

    onStateChanged(listener: (nextState: PipState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return {
    ...baseClient,
    ...options.overrides,
  };
}
