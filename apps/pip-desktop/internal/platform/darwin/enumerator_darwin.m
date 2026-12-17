#import <Cocoa/Cocoa.h>
#import <CoreGraphics/CoreGraphics.h>
#include <stdlib.h>
#include <string.h>
#include "darwin_cgo.h"

static char *peekbox_strdup_nsstring(NSString *str) {
    if (!str) {
        return strdup("");
    }
    const char *utf8 = [str UTF8String];
    return utf8 ? strdup(utf8) : strdup("");
}

static void peekbox_run_on_main_sync(void (^block)(void)) {
    if ([NSThread isMainThread]) {
        block();
        return;
    }
    dispatch_sync(dispatch_get_main_queue(), block);
}

static NSString *peekbox_encode_app_icon_data_url(NSRunningApplication *app) {
    if (!app || !app.icon) {
        return @"";
    }
    NSImage *icon = app.icon;
    NSSize targetSize = NSMakeSize(32, 32);
    NSBitmapImageRep *rep = [[NSBitmapImageRep alloc]
        initWithBitmapDataPlanes:NULL
                      pixelsWide:(NSInteger)targetSize.width
                      pixelsHigh:(NSInteger)targetSize.height
                   bitsPerSample:8
                 samplesPerPixel:4
                        hasAlpha:YES
                        isPlanar:NO
                  colorSpaceName:NSCalibratedRGBColorSpace
                     bytesPerRow:0
                    bitsPerPixel:0];
    if (!rep) {
        return @"";
    }

    [NSGraphicsContext saveGraphicsState];
    NSGraphicsContext *ctx = [NSGraphicsContext graphicsContextWithBitmapImageRep:rep];
    [NSGraphicsContext setCurrentContext:ctx];
    [icon drawInRect:NSMakeRect(0, 0, targetSize.width, targetSize.height)
            fromRect:NSZeroRect
           operation:NSCompositingOperationCopy
            fraction:1.0];
    [ctx flushGraphics];
    [NSGraphicsContext restoreGraphicsState];

    NSData *pngData = [rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
    [rep release];
    if (!pngData || pngData.length == 0) {
        return @"";
    }
    NSString *b64 = [pngData base64EncodedStringWithOptions:0];
    return [NSString stringWithFormat:@"data:image/png;base64,%@", b64];
}

int peekbox_darwin_list_windows(uint32_t selfPid, PeekBoxDarwinWindowInfo **outWindows, int *outCount) {
    @autoreleasepool {
        if (!outWindows || !outCount) {
            return -1;
        }
        *outWindows = NULL;
        *outCount = 0;

        CFArrayRef rawList = CGWindowListCopyWindowInfo(
            kCGWindowListOptionAll | kCGWindowListExcludeDesktopElements,
            kCGNullWindowID
        );
        if (!rawList) {
            return -1;
        }

        NSArray *windows = (__bridge NSArray *)rawList;
        NSMutableDictionary<NSNumber *, NSRunningApplication *> *appCache = [NSMutableDictionary dictionary];
        NSMutableDictionary<NSNumber *, NSString *> *iconCache = [NSMutableDictionary dictionary];

        NSUInteger capacity = windows.count;
        PeekBoxDarwinWindowInfo *items = (PeekBoxDarwinWindowInfo *)calloc(capacity > 0 ? capacity : 1, sizeof(PeekBoxDarwinWindowInfo));
        if (!items) {
            CFRelease(rawList);
            return -1;
        }

        int count = 0;
        for (NSDictionary *entry in windows) {
            NSNumber *layerNum = entry[(id)kCGWindowLayer];
            if (!layerNum || [layerNum intValue] != 0) {
                continue;
            }

            NSNumber *pidNum = entry[(id)kCGWindowOwnerPID];
            uint32_t pid = pidNum ? [pidNum unsignedIntValue] : 0;
            if (pid == 0 || pid == selfPid) {
                continue;
            }

            NSNumber *winIDNum = entry[(id)kCGWindowNumber];
            uint64_t windowId = winIDNum ? [winIDNum unsignedLongLongValue] : 0;
            if (windowId == 0) {
                continue;
            }

            NSDictionary *boundsDict = entry[(id)kCGWindowBounds];
            CGRect rect = CGRectZero;
            if (!boundsDict || !CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)boundsDict, &rect)) {
                continue;
            }
            if (rect.size.width < 40 || rect.size.height < 40) {
                continue;
            }

            NSRunningApplication *app = appCache[pidNum];
            if (!app) {
                app = [NSRunningApplication runningApplicationWithProcessIdentifier:(pid_t)pid];
                if (app) {
                    appCache[pidNum] = app;
                }
            }
            if (app && app.activationPolicy != NSApplicationActivationPolicyRegular) {
                continue;
            }

            NSString *ownerName = entry[(id)kCGWindowOwnerName] ?: @"";
            NSString *windowName = entry[(id)kCGWindowName] ?: @"";
            NSNumber *onScreenNum = entry[(id)kCGWindowIsOnscreen];
            bool isOnScreen = onScreenNum ? [onScreenNum boolValue] : false;

            NSString *title = windowName;
            if (title.length == 0) {
                if (!isOnScreen) {
                    continue;
                }
                title = ownerName;
            }
            if (title.length == 0) {
                continue;
            }

            NSString *procName = app.localizedName ?: ownerName;
            NSString *execPath = app.executableURL.path ?: (app.bundleURL.path ?: @"");
            NSString *iconURL = iconCache[pidNum];
            if (!iconURL) {
                iconURL = peekbox_encode_app_icon_data_url(app);
                iconCache[pidNum] = iconURL;
            }

            PeekBoxDarwinWindowInfo *dst = &items[count++];
            dst->windowId = windowId;
            dst->pid = pid;
            dst->x = rect.origin.x;
            dst->y = rect.origin.y;
            dst->width = rect.size.width;
            dst->height = rect.size.height;
            dst->isOnScreen = isOnScreen;
            dst->title = peekbox_strdup_nsstring(title);
            dst->processName = peekbox_strdup_nsstring(procName);
            dst->executablePath = peekbox_strdup_nsstring(execPath);
            dst->iconBase64 = peekbox_strdup_nsstring(iconURL);
        }

        CFRelease(rawList);
        *outWindows = items;
        *outCount = count;
        return 0;
    }
}

void peekbox_darwin_free_windows(PeekBoxDarwinWindowInfo *windows, int count) {
    if (!windows) {
        return;
    }
    for (int i = 0; i < count; i++) {
        free(windows[i].title);
        free(windows[i].processName);
        free(windows[i].executablePath);
        free(windows[i].iconBase64);
    }
    free(windows);
}

int peekbox_darwin_list_monitors(PeekBoxDarwinMonitorInfo **outMonitors, int *outCount, double *outPrimaryHeight) {
    if (!outMonitors || !outCount || !outPrimaryHeight) {
        return -1;
    }
    __block PeekBoxDarwinMonitorInfo *items = NULL;
    __block int count = 0;
    __block double primaryH = 1080.0;

    peekbox_run_on_main_sync(^{
        @autoreleasepool {
            NSArray<NSScreen *> *screens = [NSScreen screens];
            if (screens.count == 0) {
                return;
            }
            primaryH = screens.firstObject.frame.size.height;
            items = (PeekBoxDarwinMonitorInfo *)calloc(screens.count, sizeof(PeekBoxDarwinMonitorInfo));
            if (!items) {
                return;
            }
            for (NSUInteger i = 0; i < screens.count; i++) {
                NSScreen *screen = screens[i];
                NSRect frame = screen.frame;
                NSRect visible = screen.visibleFrame;
                NSString *name = screen.localizedName ?: [NSString stringWithFormat:@"Display %lu", (unsigned long)(i + 1)];

                PeekBoxDarwinMonitorInfo *dst = &items[count++];
                dst->deviceName = peekbox_strdup_nsstring(name);
                dst->x = frame.origin.x;
                dst->y = frame.origin.y;
                dst->width = frame.size.width;
                dst->height = frame.size.height;
                dst->workX = visible.origin.x;
                dst->workY = visible.origin.y;
                dst->workWidth = visible.size.width;
                dst->workHeight = visible.size.height;
                dst->isPrimary = (i == 0);
            }
        }
    });

    *outMonitors = items;
    *outCount = count;
    *outPrimaryHeight = primaryH;
    return items != NULL ? 0 : -1;
}

void peekbox_darwin_free_monitors(PeekBoxDarwinMonitorInfo *monitors, int count) {
    if (!monitors) {
        return;
    }
    for (int i = 0; i < count; i++) {
        free(monitors[i].deviceName);
    }
    free(monitors);
}

bool peekbox_darwin_is_window_alive(uint64_t windowId) {
    @autoreleasepool {
        if (windowId == 0) {
            return false;
        }
        CFArrayRef list = CGWindowListCopyWindowInfo(kCGWindowListOptionIncludingWindow, (CGWindowID)windowId);
        if (!list) {
            return false;
        }
        bool alive = CFArrayGetCount(list) > 0;
        CFRelease(list);
        return alive;
    }
}
