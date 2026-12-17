#import <Cocoa/Cocoa.h>
#import <CoreGraphics/CoreGraphics.h>
#import <CoreMedia/CoreMedia.h>
#import <CoreVideo/CoreVideo.h>
#import <IOSurface/IOSurface.h>
#import <QuartzCore/QuartzCore.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "darwin_cgo.h"

// Exported Go callbacks implemented in overlay_darwin.go
extern int goDarwinOverlayHitTest(uint64_t mgrToken, char *pinId, double screenX, double screenY);
extern void goDarwinOverlayDragBegin(uint64_t mgrToken, char *pinId, int hitRegion);
extern void goDarwinOverlayDragStep(
    uint64_t mgrToken,
    char *pinId,
    int hitRegion,
    double inX,
    double inY,
    double inW,
    double inH,
    double *outX,
    double *outY,
    double *outW,
    double *outH
);
extern void goDarwinOverlayDragEnd(
    uint64_t mgrToken,
    char *pinId,
    double inX,
    double inY,
    double inW,
    double inH,
    double *outX,
    double *outY,
    double *outW,
    double *outH
);

static void peekbox_card_main_sync(void (^block)(void)) {
    if ([NSThread isMainThread]) {
        block();
        return;
    }
    dispatch_sync(dispatch_get_main_queue(), block);
}

@class PeekBoxOverlayCardHolder;

@interface PeekBoxOverlayView : NSView
@property (nonatomic, assign) PeekBoxOverlayCardHolder *owner;
@property (nonatomic, retain) CALayer *videoLayer;
@property (nonatomic, assign) int activeHitRegion;
@property (nonatomic, assign) NSPoint dragStartMouse;
@property (nonatomic, assign) NSRect dragStartFrame;
@property (nonatomic, assign) BOOL isDragging;
@end

@interface PeekBoxOverlayCardHolder : NSObject <SCStreamOutput, SCStreamDelegate>
@property (nonatomic, assign) uint64_t mgrToken;
@property (nonatomic, copy) NSString *pinId;
@property (nonatomic, assign) uint64_t targetWindowId;
@property (nonatomic, retain) NSPanel *panel;
@property (nonatomic, retain) PeekBoxOverlayView *overlayView;
@property (nonatomic, retain) SCStream *stream;
@property (nonatomic, retain) SCContentFilter *filter;
@property (nonatomic, assign) dispatch_queue_t captureQueue;
@property (nonatomic, assign) double sourceWidth;
@property (nonatomic, assign) double sourceHeight;
@property (nonatomic, assign) double sourceAspect;
@property (nonatomic, assign) BOOL stopped;
@end

@implementation PeekBoxOverlayView

- (instancetype)initWithFrame:(NSRect)frameRect owner:(PeekBoxOverlayCardHolder *)owner {
    self = [super initWithFrame:frameRect];
    if (self) {
        _owner = owner;
        [self setWantsLayer:YES];
        self.layer.cornerRadius = 10.0;
        self.layer.masksToBounds = YES;
        self.layer.backgroundColor = [NSColor colorWithRed:0.05 green:0.06 blue:0.08 alpha:1.0].CGColor;
        self.layer.borderWidth = 2.0;
        self.layer.borderColor = [NSColor colorWithRed:0.22 green:0.74 blue:0.97 alpha:1.0].CGColor;

        _videoLayer = [[CALayer alloc] init];
        _videoLayer.frame = self.bounds;
        _videoLayer.autoresizingMask = kCALayerWidthSizable | kCALayerHeightSizable;
        _videoLayer.contentsGravity = kCAGravityResize;
        [self.layer addSublayer:_videoLayer];
    }
    return self;
}

- (void)dealloc {
    [_videoLayer release];
    [super dealloc];
}

- (BOOL)acceptsFirstMouse:(NSEvent *)event {
    (void)event;
    return YES;
}

- (void)layout {
    [super layout];
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    _videoLayer.frame = self.bounds;
    [CATransaction commit];
}

- (void)mouseDown:(NSEvent *)event {
    if (!self.owner || !self.window) {
        return;
    }
    NSPoint screenPt = [NSEvent mouseLocation];
    const char *pinUTF8 = [self.owner.pinId UTF8String];
    int hit = goDarwinOverlayHitTest(self.owner.mgrToken, (char *)(pinUTF8 ?: ""), screenPt.x, screenPt.y);
    if (hit == 0) {
        return;
    }
    self.activeHitRegion = hit;
    self.dragStartMouse = screenPt;
    self.dragStartFrame = self.window.frame;
    self.isDragging = YES;
    goDarwinOverlayDragBegin(self.owner.mgrToken, (char *)(pinUTF8 ?: ""), hit);
}

- (void)mouseDragged:(NSEvent *)event {
    (void)event;
    if (!self.isDragging || !self.owner || !self.window) {
        return;
    }
    NSPoint screenPt = [NSEvent mouseLocation];
    double dx = screenPt.x - self.dragStartMouse.x;
    double dy = screenPt.y - self.dragStartMouse.y;

    NSRect proposed = self.dragStartFrame;
    // HitRegion values match internal/overlay/rect.go:
    // 1=Move, 2=Left, 3=Right, 4=Top, 5=TopLeft, 6=TopRight, 7=Bottom, 8=BottomLeft, 9=BottomRight
    switch (self.activeHitRegion) {
        case 1: // HitMove
            proposed.origin.x += dx;
            proposed.origin.y += dy;
            break;
        case 2: // HitLeft
            proposed.origin.x += dx;
            proposed.size.width -= dx;
            break;
        case 3: // HitRight
            proposed.size.width += dx;
            break;
        case 4: // HitTop (AppKit +Y is up)
            proposed.size.height += dy;
            break;
        case 5: // HitTopLeft
            proposed.origin.x += dx;
            proposed.size.width -= dx;
            proposed.size.height += dy;
            break;
        case 6: // HitTopRight
            proposed.size.width += dx;
            proposed.size.height += dy;
            break;
        case 7: // HitBottom (AppKit -Y is down)
            proposed.origin.y += dy;
            proposed.size.height -= dy;
            break;
        case 8: // HitBottomLeft
            proposed.origin.x += dx;
            proposed.size.width -= dx;
            proposed.origin.y += dy;
            proposed.size.height -= dy;
            break;
        case 9: // HitBottomRight
            proposed.size.width += dx;
            proposed.origin.y += dy;
            proposed.size.height -= dy;
            break;
        default:
            break;
    }

    double outX = proposed.origin.x;
    double outY = proposed.origin.y;
    double outW = proposed.size.width;
    double outH = proposed.size.height;
    const char *pinUTF8 = [self.owner.pinId UTF8String];
    goDarwinOverlayDragStep(
        self.owner.mgrToken,
        (char *)(pinUTF8 ?: ""),
        self.activeHitRegion,
        proposed.origin.x,
        proposed.origin.y,
        proposed.size.width,
        proposed.size.height,
        &outX,
        &outY,
        &outW,
        &outH
    );

    [self.window setFrame:NSMakeRect(outX, outY, outW, outH) display:YES];
}

- (void)mouseUp:(NSEvent *)event {
    (void)event;
    if (!self.isDragging || !self.owner || !self.window) {
        return;
    }
    self.isDragging = NO;
    NSRect cur = self.window.frame;
    double outX = cur.origin.x;
    double outY = cur.origin.y;
    double outW = cur.size.width;
    double outH = cur.size.height;
    const char *pinUTF8 = [self.owner.pinId UTF8String];
    goDarwinOverlayDragEnd(
        self.owner.mgrToken,
        (char *)(pinUTF8 ?: ""),
        cur.origin.x,
        cur.origin.y,
        cur.size.width,
        cur.size.height,
        &outX,
        &outY,
        &outW,
        &outH
    );
    [self.window setFrame:NSMakeRect(outX, outY, outW, outH) display:YES];
}

@end

@implementation PeekBoxOverlayCardHolder

- (void)dealloc {
    _stopped = YES;
    if (_captureQueue) {
        dispatch_release(_captureQueue);
        _captureQueue = NULL;
    }
    [_stream release];
    [_filter release];
    [_overlayView release];
    [_panel close];
    [_panel release];
    [_pinId release];
    [super dealloc];
}

- (void)stream:(SCStream *)stream didOutputSampleBuffer:(CMSampleBufferRef)sampleBuffer ofType:(SCStreamOutputType)type {
    (void)stream;
    if (self.stopped || type != SCStreamOutputTypeScreen || !sampleBuffer) {
        return;
    }
    CVImageBufferRef pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer);
    if (!pixelBuffer) {
        return;
    }
    IOSurfaceRef surface = CVPixelBufferGetIOSurface(pixelBuffer);
    if (!surface) {
        return;
    }
    CFRetain(surface);
    PeekBoxOverlayView *view = self.overlayView;
    if (!view) {
        CFRelease(surface);
        return;
    }
    [view retain];
    dispatch_async(dispatch_get_main_queue(), ^{
        if (!self.stopped && view.videoLayer) {
            [CATransaction begin];
            [CATransaction setDisableActions:YES];
            view.videoLayer.contents = (__bridge id)surface;
            [CATransaction commit];
        }
        [view release];
        CFRelease(surface);
    });
}

- (void)stream:(SCStream *)stream didStopWithError:(NSError *)error {
    (void)stream;
    (void)error;
}

@end

static SCStreamConfiguration *peekbox_build_stream_config(
    double winW,
    double winH,
    double normX,
    double normY,
    double normW,
    double normH,
    bool fullCrop
) {
    SCStreamConfiguration *cfg = [[SCStreamConfiguration alloc] init];
    cfg.pixelFormat = kCVPixelFormatType_32BGRA;
    cfg.minimumFrameInterval = CMTimeMake(1, 30);
    cfg.queueDepth = 3;
    cfg.showsCursor = NO;
    cfg.scalesToFit = YES;

    double srcW = MAX(1.0, winW);
    double srcH = MAX(1.0, winH);
    if (!fullCrop) {
        CGRect cropRect = CGRectMake(
            normX * srcW,
            normY * srcH,
            MAX(1.0, normW * srcW),
            MAX(1.0, normH * srcH)
        );
        cfg.sourceRect = cropRect;
        srcW = cropRect.size.width;
        srcH = cropRect.size.height;
    }

    double scale = 2.0;
    double maxDim = MAX(srcW, srcH) * scale;
    if (maxDim > 1920.0) {
        scale *= (1920.0 / maxDim);
    }
    cfg.width = (size_t)MAX(64, llround(srcW * scale));
    cfg.height = (size_t)MAX(64, llround(srcH * scale));
    return cfg;
}

void *peekbox_darwin_card_create(
    uint64_t mgrToken,
    const char *pinId,
    uint64_t targetWindowId,
    double x,
    double y,
    double w,
    double h,
    char **outError
) {
    @autoreleasepool {
        if (!CGPreflightScreenCaptureAccess()) {
            if (outError) {
                *outError = strdup("Screen Recording permission is required on macOS");
            }
            return NULL;
        }

        __block SCWindow *targetWin = nil;
        __block char *errMsg = NULL;
        dispatch_semaphore_t shareSem = dispatch_semaphore_create(0);
        [SCShareableContent getShareableContentExcludingDesktopWindows:YES
                                                  onScreenWindowsOnly:NO
                                                    completionHandler:^(SCShareableContent *content, NSError *err) {
            if (err || !content) {
                const char *msg = err ? [err.localizedDescription UTF8String] : "ScreenCaptureKit shareable content error";
                errMsg = strdup(msg ?: "ScreenCaptureKit shareable content error");
                dispatch_semaphore_signal(shareSem);
                return;
            }
            for (SCWindow *win in content.windows) {
                if ((uint64_t)win.windowID == targetWindowId) {
                    targetWin = [win retain];
                    break;
                }
            }
            if (!targetWin) {
                errMsg = strdup("target window is no longer available");
            }
            dispatch_semaphore_signal(shareSem);
        }];
        dispatch_semaphore_wait(shareSem, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(4 * NSEC_PER_SEC)));

        if (!targetWin) {
            if (outError) {
                *outError = errMsg ? errMsg : strdup("timed out discovering target window");
            } else if (errMsg) {
                free(errMsg);
            }
            return NULL;
        }

        double winW = MAX(1.0, targetWin.frame.size.width);
        double winH = MAX(1.0, targetWin.frame.size.height);

        PeekBoxOverlayCardHolder *holder = [[PeekBoxOverlayCardHolder alloc] init];
        holder.mgrToken = mgrToken;
        holder.pinId = [NSString stringWithUTF8String:(pinId ?: "")];
        holder.targetWindowId = targetWindowId;
        holder.sourceWidth = winW;
        holder.sourceHeight = winH;
        holder.sourceAspect = winW / winH;
        holder.captureQueue = dispatch_queue_create("dev.average.peekbox.sck", DISPATCH_QUEUE_SERIAL);

        SCContentFilter *filter = [[SCContentFilter alloc] initWithDesktopIndependentWindow:targetWin];
        holder.filter = filter;
        [filter release];
        [targetWin release];

        SCStreamConfiguration *cfg = peekbox_build_stream_config(winW, winH, 0, 0, 1, 1, true);
        SCStream *stream = [[SCStream alloc] initWithFilter:holder.filter configuration:cfg delegate:holder];
        [cfg release];

        NSError *outputErr = nil;
        if (![stream addStreamOutput:holder type:SCStreamOutputTypeScreen sampleHandlerQueue:holder.captureQueue error:&outputErr]) {
            if (outError) {
                const char *msg = outputErr ? [outputErr.localizedDescription UTF8String] : "failed to attach SCStream output";
                *outError = strdup(msg ?: "failed to attach SCStream output");
            }
            [stream release];
            [holder release];
            return NULL;
        }

        peekbox_card_main_sync(^{
            @autoreleasepool {
                NSPanel *panel = [[NSPanel alloc]
                    initWithContentRect:NSMakeRect(x, y, MAX(160.0, w), MAX(90.0, h))
                              styleMask:(NSWindowStyleMaskBorderless | NSWindowStyleMaskNonactivatingPanel)
                                backing:NSBackingStoreBuffered
                                  defer:NO];
                [panel setLevel:NSFloatingWindowLevel];
                [panel setOpaque:NO];
                [panel setBackgroundColor:[NSColor clearColor]];
                [panel setHasShadow:YES];
                [panel setHidesOnDeactivate:NO];
                [panel setFloatingPanel:YES];
                [panel setBecomesKeyOnlyIfNeeded:YES];
                [panel setCollectionBehavior:(NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary)];

                PeekBoxOverlayView *view = [[PeekBoxOverlayView alloc] initWithFrame:NSMakeRect(0, 0, MAX(160.0, w), MAX(90.0, h)) owner:holder];
                [panel setContentView:view];

                holder.panel = panel;
                holder.overlayView = view;
                [view release];
                [panel release];
            }
        });

        __block char *startErrMsg = NULL;
        dispatch_semaphore_t startSem = dispatch_semaphore_create(0);
        [stream startCaptureWithCompletionHandler:^(NSError *startErr) {
            if (startErr) {
                const char *msg = [startErr.localizedDescription UTF8String];
                startErrMsg = strdup(msg ?: "failed to start ScreenCaptureKit stream");
            }
            dispatch_semaphore_signal(startSem);
        }];
        dispatch_semaphore_wait(startSem, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(4 * NSEC_PER_SEC)));

        if (startErrMsg) {
            if (outError) {
                *outError = startErrMsg;
            } else {
                free(startErrMsg);
            }
            [stream release];
            peekbox_card_main_sync(^{
                [holder release];
            });
            return NULL;
        }

        holder.stream = stream;
        [stream release];
        return (void *)holder;
    }
}

void peekbox_darwin_card_destroy(void *cardRef) {
    if (!cardRef) {
        return;
    }
    PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
    holder.stopped = YES;
    if (holder.stream) {
        dispatch_semaphore_t stopSem = dispatch_semaphore_create(0);
        [holder.stream stopCaptureWithCompletionHandler:^(NSError *err) {
            (void)err;
            dispatch_semaphore_signal(stopSem);
        }];
        dispatch_semaphore_wait(stopSem, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1 * NSEC_PER_SEC)));
    }
    peekbox_card_main_sync(^{
        @autoreleasepool {
            holder.overlayView.owner = nil;
            [holder release];
        }
    });
}

void peekbox_darwin_card_set_frame(void *cardRef, double x, double y, double w, double h) {
    if (!cardRef) {
        return;
    }
    peekbox_card_main_sync(^{
        @autoreleasepool {
            PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
            [holder.panel setFrame:NSMakeRect(x, y, MAX(1.0, w), MAX(1.0, h)) display:YES];
        }
    });
}

void peekbox_darwin_card_get_frame(void *cardRef, double *x, double *y, double *w, double *h) {
    if (!cardRef) {
        return;
    }
    peekbox_card_main_sync(^{
        @autoreleasepool {
            PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
            NSRect f = holder.panel.frame;
            if (x) *x = f.origin.x;
            if (y) *y = f.origin.y;
            if (w) *w = f.size.width;
            if (h) *h = f.size.height;
        }
    });
}

void peekbox_darwin_card_set_visible(void *cardRef, bool visible) {
    if (!cardRef) {
        return;
    }
    peekbox_card_main_sync(^{
        @autoreleasepool {
            PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
            if (visible) {
                [holder.panel orderFrontRegardless];
            } else {
                [holder.panel orderOut:nil];
            }
        }
    });
}

void peekbox_darwin_card_set_opacity(void *cardRef, double opacity) {
    if (!cardRef) {
        return;
    }
    double clamped = MIN(1.0, MAX(0.15, opacity));
    peekbox_card_main_sync(^{
        @autoreleasepool {
            PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
            [holder.panel setAlphaValue:clamped];
        }
    });
}

void peekbox_darwin_card_set_click_through(void *cardRef, bool clickThrough) {
    if (!cardRef) {
        return;
    }
    peekbox_card_main_sync(^{
        @autoreleasepool {
            PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
            [holder.panel setIgnoresMouseEvents:clickThrough];
        }
    });
}

void peekbox_darwin_card_set_border(void *cardRef, bool highlighted, bool clickThrough) {
    if (!cardRef) {
        return;
    }
    peekbox_card_main_sync(^{
        @autoreleasepool {
            PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
            CALayer *layer = holder.overlayView.layer;
            if (!layer) {
                return;
            }
            if (highlighted) {
                layer.borderWidth = 2.0;
                layer.borderColor = [NSColor colorWithRed:0.94 green:0.27 blue:0.27 alpha:1.0].CGColor;
            } else if (clickThrough) {
                layer.borderWidth = 0.0;
                layer.borderColor = [NSColor clearColor].CGColor;
            } else {
                layer.borderWidth = 2.0;
                layer.borderColor = [NSColor colorWithRed:0.22 green:0.74 blue:0.97 alpha:1.0].CGColor;
            }
        }
    });
}

bool peekbox_darwin_card_set_crop(void *cardRef, double normX, double normY, double normW, double normH, bool fullCrop, double *outSourceAspect) {
    if (!cardRef) {
        return false;
    }
    @autoreleasepool {
        PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
        SCStreamConfiguration *cfg = peekbox_build_stream_config(
            holder.sourceWidth,
            holder.sourceHeight,
            normX,
            normY,
            normW,
            normH,
            fullCrop
        );

        double aspect = holder.sourceWidth / MAX(1.0, holder.sourceHeight);
        if (!fullCrop && normH > 0.0) {
            double cw = MAX(1.0, normW * holder.sourceWidth);
            double ch = MAX(1.0, normH * holder.sourceHeight);
            aspect = cw / ch;
        }
        holder.sourceAspect = aspect;
        if (outSourceAspect) {
            *outSourceAspect = aspect;
        }

        if (holder.stream) {
            [holder.stream updateConfiguration:cfg completionHandler:nil];
        }
        [cfg release];
        return true;
    }
}

double peekbox_darwin_card_get_source_aspect(void *cardRef) {
    if (!cardRef) {
        return 0.0;
    }
    PeekBoxOverlayCardHolder *holder = (PeekBoxOverlayCardHolder *)cardRef;
    return holder.sourceAspect;
}
