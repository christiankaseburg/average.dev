#import <Cocoa/Cocoa.h>
#import <CoreGraphics/CoreGraphics.h>
#import <QuartzCore/QuartzCore.h>
#include <stdlib.h>
#include <string.h>
#include "darwin_cgo.h"

@interface PeekBoxDarwinGuideHolder : NSObject
@property (nonatomic, retain) NSPanel *panel;
@property (nonatomic, retain) NSView *contentView;
@end

@implementation PeekBoxDarwinGuideHolder
- (void)dealloc {
    [_panel close];
    [_panel release];
    [_contentView release];
    [super dealloc];
}
@end

static void peekbox_guide_main_sync(void (^block)(void)) {
    if ([NSThread isMainThread]) {
        block();
        return;
    }
    dispatch_sync(dispatch_get_main_queue(), block);
}

void *peekbox_darwin_guide_create(void) {
    __block PeekBoxDarwinGuideHolder *holder = nil;
    peekbox_guide_main_sync(^{
        @autoreleasepool {
            holder = [[PeekBoxDarwinGuideHolder alloc] init];
            NSPanel *panel = [[NSPanel alloc]
                initWithContentRect:NSMakeRect(0, 0, 100, 100)
                          styleMask:(NSWindowStyleMaskBorderless | NSWindowStyleMaskNonactivatingPanel)
                            backing:NSBackingStoreBuffered
                              defer:NO];
            [panel setLevel:(NSFloatingWindowLevel + 1)];
            [panel setOpaque:NO];
            [panel setBackgroundColor:[NSColor clearColor]];
            [panel setHasShadow:NO];
            [panel setIgnoresMouseEvents:YES];
            [panel setHidesOnDeactivate:NO];
            [panel setCollectionBehavior:(NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary | NSWindowCollectionBehaviorTransient)];

            NSView *view = [[NSView alloc] initWithFrame:NSMakeRect(0, 0, 100, 100)];
            [view setWantsLayer:YES];
            view.layer.backgroundColor = [NSColor clearColor].CGColor;
            view.layer.contentsGravity = kCAGravityResize;
            [panel setContentView:view];

            holder.panel = panel;
            holder.contentView = view;
            [view release];
            [panel release];
        }
    });
    return (void *)holder;
}

void peekbox_darwin_guide_destroy(void *guideRef) {
    if (!guideRef) {
        return;
    }
    peekbox_guide_main_sync(^{
        @autoreleasepool {
            PeekBoxDarwinGuideHolder *holder = (PeekBoxDarwinGuideHolder *)guideRef;
            [holder release];
        }
    });
}

void peekbox_darwin_guide_show(void *guideRef, double x, double y, double w, double h, const uint8_t *rgbaPixels, int pxWidth, int pxHeight) {
    if (!guideRef || !rgbaPixels || pxWidth <= 0 || pxHeight <= 0) {
        return;
    }
    size_t byteLen = (size_t)pxWidth * (size_t)pxHeight * 4;
    uint8_t *copyBuf = (uint8_t *)malloc(byteLen);
    if (!copyBuf) {
        return;
    }
    memcpy(copyBuf, rgbaPixels, byteLen);

    peekbox_guide_main_sync(^{
        @autoreleasepool {
            PeekBoxDarwinGuideHolder *holder = (PeekBoxDarwinGuideHolder *)guideRef;
            [holder.panel setFrame:NSMakeRect(x, y, w, h) display:YES];

            CGDataProviderRef provider = CGDataProviderCreateWithData(NULL, copyBuf, byteLen, NULL);
            CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
            CGImageRef img = CGImageCreate(
                (size_t)pxWidth,
                (size_t)pxHeight,
                8,
                32,
                (size_t)pxWidth * 4,
                colorSpace,
                kCGBitmapByteOrderDefault | kCGImageAlphaPremultipliedLast,
                provider,
                NULL,
                false,
                kCGRenderingIntentDefault
            );
            if (img) {
                holder.contentView.layer.contents = (__bridge id)img;
                CGImageRelease(img);
            }
            CGColorSpaceRelease(colorSpace);
            CGDataProviderRelease(provider);
            free(copyBuf);

            [holder.panel orderFrontRegardless];
        }
    });
}

void peekbox_darwin_guide_hide(void *guideRef) {
    if (!guideRef) {
        return;
    }
    peekbox_guide_main_sync(^{
        @autoreleasepool {
            PeekBoxDarwinGuideHolder *holder = (PeekBoxDarwinGuideHolder *)guideRef;
            [holder.panel orderOut:nil];
        }
    });
}
