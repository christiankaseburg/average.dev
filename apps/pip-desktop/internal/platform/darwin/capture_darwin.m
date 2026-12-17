#import <Cocoa/Cocoa.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#include <stdlib.h>
#include <string.h>
#include "darwin_cgo.h"

PeekBoxDarwinImageResult peekbox_darwin_capture_preview(uint64_t windowId) {
    __block PeekBoxDarwinImageResult result;
    memset(&result, 0, sizeof(result));

    @autoreleasepool {
        if (!CGPreflightScreenCaptureAccess()) {
            result.errorMessage = strdup("Screen Recording permission is required to capture window previews");
            return result;
        }

        dispatch_semaphore_t sem = dispatch_semaphore_create(0);
        [SCShareableContent getShareableContentExcludingDesktopWindows:YES
                                                  onScreenWindowsOnly:NO
                                                    completionHandler:^(SCShareableContent *content, NSError *err) {
            if (err || !content) {
                const char *msg = err ? [err.localizedDescription UTF8String] : "ScreenCaptureKit unavailable";
                result.errorMessage = strdup(msg ?: "ScreenCaptureKit unavailable");
                dispatch_semaphore_signal(sem);
                return;
            }

            SCWindow *targetWin = nil;
            for (SCWindow *win in content.windows) {
                if ((uint64_t)win.windowID == windowId) {
                    targetWin = win;
                    break;
                }
            }
            if (!targetWin) {
                result.errorMessage = strdup("target window is no longer available");
                dispatch_semaphore_signal(sem);
                return;
            }

            SCContentFilter *filter = [[SCContentFilter alloc] initWithDesktopIndependentWindow:targetWin];
            SCStreamConfiguration *cfg = [[SCStreamConfiguration alloc] init];
            CGFloat w = MAX(1.0, targetWin.frame.size.width);
            CGFloat h = MAX(1.0, targetWin.frame.size.height);
            CGFloat maxDim = MAX(w, h);
            CGFloat scale = maxDim > 1600.0 ? (1600.0 / maxDim) : 1.0;
            cfg.width = (size_t)MAX(1, llround(w * scale));
            cfg.height = (size_t)MAX(1, llround(h * scale));
            cfg.showsCursor = NO;
            cfg.scalesToFit = YES;

            [SCScreenshotManager captureImageWithFilter:filter
                                          configuration:cfg
                                      completionHandler:^(CGImageRef image, NSError *shotErr) {
                if (shotErr || !image) {
                    const char *msg = shotErr ? [shotErr.localizedDescription UTF8String] : "SCScreenshotManager capture failed";
                    result.errorMessage = strdup(msg ?: "SCScreenshotManager capture failed");
                    [cfg release];
                    [filter release];
                    dispatch_semaphore_signal(sem);
                    return;
                }

                size_t imgW = CGImageGetWidth(image);
                size_t imgH = CGImageGetHeight(image);
                if (imgW == 0 || imgH == 0) {
                    result.errorMessage = strdup("captured preview has empty dimensions");
                    [cfg release];
                    [filter release];
                    dispatch_semaphore_signal(sem);
                    return;
                }

                size_t byteLen = imgW * imgH * 4;
                uint8_t *rgba = (uint8_t *)calloc(1, byteLen);
                if (!rgba) {
                    result.errorMessage = strdup("out of memory allocating preview buffer");
                    [cfg release];
                    [filter release];
                    dispatch_semaphore_signal(sem);
                    return;
                }

                CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
                CGContextRef ctx = CGBitmapContextCreate(
                    rgba,
                    imgW,
                    imgH,
                    8,
                    imgW * 4,
                    colorSpace,
                    kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big
                );
                if (!ctx) {
                    free(rgba);
                    CGColorSpaceRelease(colorSpace);
                    result.errorMessage = strdup("failed to create CGContext for preview");
                    [cfg release];
                    [filter release];
                    dispatch_semaphore_signal(sem);
                    return;
                }

                CGContextDrawImage(ctx, CGRectMake(0, 0, (CGFloat)imgW, (CGFloat)imgH), image);
                CGContextRelease(ctx);
                CGColorSpaceRelease(colorSpace);

                result.width = (int)imgW;
                result.height = (int)imgH;
                result.rgbaBytes = rgba;
                result.byteLen = (int)byteLen;

                [cfg release];
                [filter release];
                dispatch_semaphore_signal(sem);
            }];
        }];

        dispatch_semaphore_wait(sem, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(4 * NSEC_PER_SEC)));
        if (result.rgbaBytes == NULL && result.errorMessage == NULL) {
            result.errorMessage = strdup("timed out capturing window preview");
        }
        return result;
    }
}

void peekbox_darwin_free_image_result(PeekBoxDarwinImageResult result) {
    if (result.rgbaBytes) {
        free(result.rgbaBytes);
    }
    if (result.errorMessage) {
        free(result.errorMessage);
    }
}
