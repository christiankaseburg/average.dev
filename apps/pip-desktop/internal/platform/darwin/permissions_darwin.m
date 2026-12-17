#import <Cocoa/Cocoa.h>
#import <CoreGraphics/CoreGraphics.h>
#include "darwin_cgo.h"

PeekBoxOSVersion peekbox_darwin_os_version(void) {
    @autoreleasepool {
        NSOperatingSystemVersion v = [[NSProcessInfo processInfo] operatingSystemVersion];
        PeekBoxOSVersion out;
        out.major = (int32_t)v.majorVersion;
        out.minor = (int32_t)v.minorVersion;
        out.patch = (int32_t)v.patchVersion;
        return out;
    }
}

bool peekbox_darwin_has_screen_capture_permission(void) {
    @autoreleasepool {
        return CGPreflightScreenCaptureAccess();
    }
}

bool peekbox_darwin_request_screen_capture_permission(void) {
    @autoreleasepool {
        return CGRequestScreenCaptureAccess();
    }
}

bool peekbox_darwin_open_screen_capture_settings(void) {
    @autoreleasepool {
        NSURL *url = [NSURL URLWithString:@"x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"];
        if (!url) {
            return false;
        }
        return [[NSWorkspace sharedWorkspace] openURL:url];
    }
}
