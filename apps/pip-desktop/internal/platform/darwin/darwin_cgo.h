#ifndef PEEKBOX_DARWIN_CGO_H
#define PEEKBOX_DARWIN_CGO_H

#include <stdbool.h>
#include <stdint.h>

typedef struct {
    int32_t major;
    int32_t minor;
    int32_t patch;
} PeekBoxOSVersion;

typedef struct {
    uint64_t windowId;
    uint32_t pid;
    double x;
    double y;
    double width;
    double height;
    bool isOnScreen;
    char *title;
    char *processName;
    char *executablePath;
    char *iconBase64;
} PeekBoxDarwinWindowInfo;

typedef struct {
    char *deviceName;
    double x;
    double y;
    double width;
    double height;
    double workX;
    double workY;
    double workWidth;
    double workHeight;
    bool isPrimary;
} PeekBoxDarwinMonitorInfo;

typedef struct {
    int width;
    int height;
    uint8_t *rgbaBytes;
    int byteLen;
    char *errorMessage;
} PeekBoxDarwinImageResult;

// Permissions & OS version
PeekBoxOSVersion peekbox_darwin_os_version(void);
bool peekbox_darwin_has_screen_capture_permission(void);
bool peekbox_darwin_request_screen_capture_permission(void);
bool peekbox_darwin_open_screen_capture_settings(void);

// Window & monitor enumeration
int peekbox_darwin_list_windows(uint32_t selfPid, PeekBoxDarwinWindowInfo **outWindows, int *outCount);
void peekbox_darwin_free_windows(PeekBoxDarwinWindowInfo *windows, int count);
int peekbox_darwin_list_monitors(PeekBoxDarwinMonitorInfo **outMonitors, int *outCount, double *outPrimaryHeight);
void peekbox_darwin_free_monitors(PeekBoxDarwinMonitorInfo *monitors, int count);
bool peekbox_darwin_is_window_alive(uint64_t windowId);

// Screenshot preview capture (macOS 14+ SCScreenshotManager)
PeekBoxDarwinImageResult peekbox_darwin_capture_preview(uint64_t windowId);
void peekbox_darwin_free_image_result(PeekBoxDarwinImageResult result);

// Padding guide overlay
void *peekbox_darwin_guide_create(void);
void peekbox_darwin_guide_destroy(void *guideRef);
void peekbox_darwin_guide_show(void *guideRef, double x, double y, double w, double h, const uint8_t *rgbaPixels, int pxWidth, int pxHeight);
void peekbox_darwin_guide_hide(void *guideRef);

// Live overlay cards (NSPanel + ScreenCaptureKit SCStream)
void *peekbox_darwin_card_create(uint64_t mgrToken, const char *pinId, uint64_t targetWindowId, double x, double y, double w, double h, char **outError);
void peekbox_darwin_card_destroy(void *cardRef);
void peekbox_darwin_card_set_frame(void *cardRef, double x, double y, double w, double h);
void peekbox_darwin_card_get_frame(void *cardRef, double *x, double *y, double *w, double *h);
void peekbox_darwin_card_set_visible(void *cardRef, bool visible);
void peekbox_darwin_card_set_opacity(void *cardRef, double opacity);
void peekbox_darwin_card_set_click_through(void *cardRef, bool clickThrough);
void peekbox_darwin_card_set_border(void *cardRef, bool highlighted, bool clickThrough);
bool peekbox_darwin_card_set_crop(void *cardRef, double normX, double normY, double normW, double normH, bool fullCrop, double *outSourceAspect);
double peekbox_darwin_card_get_source_aspect(void *cardRef);

#endif
